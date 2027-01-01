<?php
/** Shared exam-score contract. Existing ambiguous results are never adjudicated here. */
require_once __DIR__.'/CampusReadScope.php';
require_once __DIR__.'/ApiResponse.php';
require_once __DIR__.'/DomainEventService.php';
class GradeWriteFailure extends RuntimeException {
    public function __construct(string $message,public int $status=422){parent::__construct($message);}
}
class ExamGradeWriter {
    public function __construct(private PDO $db,private array $actor){}
    public function transaction(callable $operation):array {
        $owns=!$this->db->inTransaction();
        try {
            if($owns)$this->db->beginTransaction();
            $result=$operation();
            if($owns){if(($result['success']??false)===true)$this->db->commit();else $this->db->rollBack();}
            return $result;
        } catch(GradeWriteFailure $error){
            if($owns&&$this->db->inTransaction())$this->db->rollBack();
            return ApiResponse::error($error->getMessage(),$error->status);
        } catch(PDOException $error){
            if($owns&&$this->db->inTransaction())$this->db->rollBack();
            $errno=(int)($error->errorInfo[1]??0);
            if(in_array($errno,[1205,1213],true))return ApiResponse::error('Results are busy; reload before retrying the complete submission',409);
            throw $error;
        } finally {
            if($owns&&$this->db->inTransaction())$this->db->rollBack();
        }
    }
    public function exam($id):array {
        if(!is_scalar($id)||!preg_match('/^[A-Za-z0-9]+$/',(string)$id))throw new GradeWriteFailure('Invalid exam');
        $key=strlen((string)$id)===13?'exam_code':'id';
        $q=$this->db->prepare("SELECT * FROM exams WHERE {$key}=? AND school_id=? FOR UPDATE");
        $q->execute([$id,$this->actor['school_id']]);$exam=$q->fetch(PDO::FETCH_ASSOC);
        if(!$exam)throw new GradeWriteFailure('Access denied',403);
        if(!is_numeric($exam['total_marks'])||(float)$exam['total_marks']<=0)throw new GradeWriteFailure('Exam total marks must be positive');
        $this->classAccess((int)$exam['class_id']);return $exam;
    }
    private function classAccess(int $id):void {
        if($this->actor['role']!=='teacher')return;
        $q=$this->db->prepare('SELECT t.id FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id WHERE t.user_id=? AND tc.class_id=?');
        $q->execute([$this->actor['user_id'],$id]);
        if(!$q->fetch())throw new GradeWriteFailure('Class access denied',403);
    }
    private function subjectAccess(int $classId, int $subjectId): void {
        [$scope,$bindings] = CampusReadScope::teacherMarks($this->actor,'requested');
        $query = $this->db->prepare("SELECT 1 FROM (SELECT ? AS school_id, ? AS class_id, ? AS subject_id) requested
            WHERE $scope");
        $query->execute([$this->actor['school_id'],$classId,$subjectId,...$bindings]);
        if (!$query->fetchColumn()) throw new GradeWriteFailure('Subject access denied',403);
    }

    public function context(array $data,?array $exam=null,bool $subjectPermission=false):void {
        $school=(int)$this->actor['school_id'];
        if(isset($data['school_id'])&&(int)$data['school_id']!==$school)throw new GradeWriteFailure('School access denied',403);
        foreach(['student_id','class_id','subject_id']as$key)if(empty($data[$key])||!ctype_digit((string)$data[$key]))throw new GradeWriteFailure('Invalid '.$key);
        if ($subjectPermission && $this->actor['role']==='teacher') {
            $this->subjectAccess((int)$data['class_id'],(int)$data['subject_id']);
        } else {
            $this->classAccess((int)$data['class_id']);
        }
        $q=$this->db->prepare('SELECT class_id FROM students WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$data['student_id'],$school]);$class=$q->fetchColumn();
        if($class===false||(int)$class!==(int)$data['class_id'])throw new GradeWriteFailure('Student is not enrolled in the exam class');
        foreach(['classes'=>'class_id','subjects'=>'subject_id']as$table=>$key){$q=$this->db->prepare("SELECT id FROM {$table} WHERE id=? AND school_id=?");$q->execute([$data[$key],$school]);if(!$q->fetch())throw new GradeWriteFailure('Invalid '.$key);}
        if($exam){
            foreach(['class_id','subject_id','term','academic_year']as$key)if(isset($data[$key])&&(string)$data[$key]!== (string)$exam[$key])throw new GradeWriteFailure('Grade '.$key.' must match the exam');
        }
    }
    public static function score($value,float $total):array {
        if(!is_scalar($value)||is_bool($value)||!is_numeric($value))throw new GradeWriteFailure('Marks must be numeric');
        $score=(float)$value;
        if(!is_finite($score)||$score<0||$score>$total||$score>9999.99||$score!=round($score,2))throw new GradeWriteFailure('Marks must be between zero and the exam total, with at most two decimal places');
        $percentage=round($score/$total*100,2);
        return [$score,$percentage,self::letter($percentage)];
    }
    public static function letter(float $percentage):string {foreach([80=>'A',70=>'B',60=>'C',50=>'D',40=>'E']as$min=>$letter)if($percentage>=$min)return $letter;return 'F';}
    public function existing(array $exam,int $student):?array {
        $q=$this->db->prepare('SELECT * FROM grades WHERE school_id=? AND exam_id=? AND student_id=? FOR UPDATE');$q->execute([$this->actor['school_id'],$exam['id'],$student]);$rows=$q->fetchAll(PDO::FETCH_ASSOC);
        if(count($rows)>1)throw new GradeWriteFailure('Duplicate saved marks require administrator reconciliation before editing',409);
        return $rows[0]??null;
    }
    /** Required for every edit; null explicitly asserts that a batch slot was empty. */
    public static function expect(array $data,?array $row):void {
        if(!array_key_exists('expected_revision',$data))throw new GradeWriteFailure('Reload results before saving: expected_revision is required',428);
        $revision=$data['expected_revision'];
        if($revision!==null&&(is_bool($revision)||!is_scalar($revision)||!ctype_digit((string)$revision)||(int)$revision<1))throw new GradeWriteFailure('Invalid expected revision');
        if(($row===null&&$revision!==null)||($row!==null&&($revision===null||(string)$revision!==(string)($row['revision']??''))))throw new GradeWriteFailure('Result changed; reload before saving',409);
    }
    public static function examContext(array $exam):string {
        $values=[];foreach(['id','school_id','class_id','subject_id','total_marks','term','academic_year']as$key)$values[]=(string)$exam[$key];
        return hash('sha256',json_encode($values));
    }
    public function persist(array $exam,array $mark,?array $existing):int {
        [$score,$percentage,$letter]=self::score($mark['marks_obtained'],$exam['total_marks']);
        if($existing){
            $values=[$score,$percentage,$letter,$this->actor['user_id']];$remarks='';
            if(array_key_exists('remarks',$mark)){$remarks=', remarks=?';$values[]=$mark['remarks'];}
            $values[]=$existing['id'];$values[]=$this->actor['school_id'];
            $this->db->prepare("UPDATE grades SET pending_review=MD5(UUID()),marks_obtained=?,percentage=?,grade_letter=?,graded_by=?,updated_at=NOW(){$remarks} WHERE id=? AND school_id=?")->execute($values);
            $id=(int)$existing['id'];
            $this->event($id,$exam,(int)$mark['student_id'],'grade.updated',"grade:{$id}:updated:".bin2hex(random_bytes(8)));
            return $id;
        }
        $this->db->prepare('INSERT INTO grades(school_id,student_id,exam_id,subject_id,class_id,marks_obtained,percentage,grade_letter,remarks,term,academic_year,graded_by,grade_code,pending_review) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,MD5(UUID()))')->execute([$this->actor['school_id'],$mark['student_id'],$exam['id'],$exam['subject_id'],$exam['class_id'],$score,$percentage,$letter,$mark['remarks']??null,$exam['term'],$exam['academic_year'],$this->actor['user_id'],substr(bin2hex(random_bytes(7)),0,13)]);
        $id=(int)$this->db->lastInsertId();
        $this->event($id,$exam,(int)$mark['student_id'],'grade.created',"grade:{$id}:created");
        return $id;
    }
    private function event(int $id,array $exam,int $student,string $type,string $key):void {
        (new DomainEventService($this->db))->append(
            (int)$this->actor['school_id'],(int)$this->actor['user_id'],'grade',(string)$id,$type,
            ['grade_id'=>(string)$id,'exam_id'=>(string)$exam['id'],'student_id'=>(string)$student,'class_id'=>(string)$exam['class_id'],'subject_id'=>(string)$exam['subject_id']],$key
        );
    }
    public static function remarks(array $data):void {
        if(array_key_exists('remarks',$data)&&$data['remarks']!==null&&(!is_string($data['remarks'])||strlen($data['remarks'])>65535))throw new GradeWriteFailure('Remarks must be text of at most 65535 bytes');
    }
    public function batch($id,array $data):array {
        return $this->transaction(function()use($id,$data){
            if(empty($data['marks'])||!is_array($data['marks']))throw new GradeWriteFailure('Marks data is required',400);
            $exam=$this->exam($id);
            if(array_key_exists('expected_exam_context',$data)&&(!is_string($data['expected_exam_context'])||!hash_equals(self::examContext($exam),$data['expected_exam_context'])))throw new GradeWriteFailure('Exam context changed; reload before saving',409);
            $seen=[];$prepared=[];$marks=$data['marks'];
            // Validate and lock the whole batch before the first mutation.
            foreach($marks as$mark){
                if(!is_array($mark)||empty($mark['student_id'])||!ctype_digit((string)$mark['student_id']))throw new GradeWriteFailure('Each mark requires a valid student');
                $student=(int)$mark['student_id'];if(isset($seen[$student]))throw new GradeWriteFailure('A student may appear only once in a marks batch');$seen[$student]=true;
                self::score($mark['marks_obtained']??null,$exam['total_marks']);self::remarks($mark);
            }
            usort($marks,fn($a,$b)=>(int)$a['student_id']<=>(int)$b['student_id']);
            foreach($marks as$mark){
                $student=(int)$mark['student_id'];
                $this->context(['student_id'=>$student,'class_id'=>$exam['class_id'],'subject_id'=>$exam['subject_id']],$exam,true);
                $existing=$this->existing($exam,$student);self::expect($mark,$existing);
                $prepared[]=[$mark,$existing];
            }
            foreach($prepared as[$mark,$row])$this->persist($exam,$mark,$row);
            return ApiResponse::wrap(['count'=>count($prepared)],'Marks entered for '.count($prepared).' students');
        });
    }
}
