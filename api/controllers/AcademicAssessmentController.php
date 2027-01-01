<?php
declare(strict_types=1);

require_once __DIR__.'/../services/AcademicWorkspaceAccess.php';
require_once __DIR__.'/../services/AssessmentQuestions.php';
require_once __DIR__.'/../services/SchoolOperations.php';
require_once __DIR__.'/../services/ApiResponse.php';

final class AcademicAssessmentController
{
    private AcademicWorkspaceAccess $access;
    public function __construct(private PDO $db) { $this->access=new AcademicWorkspaceAccess($db); }

    public function dispatch(string $uri, string $method, array $input): array
    {
        header('Cache-Control: no-store');
        try {
            $actor=$this->access->actor();
            $this->access->requirePermission($actor,'exams.view');
            if ($uri==='academics/quizzes') {
                $group=$this->access->group($actor,$input['class_code']??null);
                $subject=$this->access->subject($actor,$group['id'],$input['subject_code']??null);
                return match ($method) {
                    'GET' => ApiResponse::success($this->listing($actor,$group,$subject)),
                    'POST' => $this->atomic(fn()=>$this->draft($actor,$group,$subject,$input)),
                    default => ApiResponse::error('Route not found',404),
                };
            }
            if ($uri==='academics/quizzes/import' && $method==='POST') {
                $this->access->requirePermission($actor,'exams.create');
                $group=$this->access->group($actor,$input['class_code']??null);
                $subject=$this->access->subject($actor,$group['id'],$input['subject_code']??null);
                if (!$this->access->canManage($actor,$group,$subject)) throw new DomainException('Facilitator required',403);
                return $this->import($actor,$input);
            }
            if (!preg_match('~^academics/quizzes/([a-f0-9]{32})(?:/(publish|attempt|review|suggest))?$~D',$uri,$route)) {
                return ApiResponse::error('Route not found',404);
            }
            if (($route[2]??'')==='suggest' && $method==='POST') return $this->suggest($actor,$route[1]);
            return $this->atomic(function () use ($actor,$input,$method,$route) {
                $q=$this->quiz($actor,$route[1]);
                $group=$this->access->group($actor,$q['class_code']);
                $subject=$q['subject_id']===null?null:(int)$q['subject_id'];
                $manage=$this->access->canManage($actor,$group,$subject);
                $update=$manage && $this->access->allows($actor,'exams.update');
                $review=$manage && $this->access->allows($actor,'grades.update');
                return match (($route[2]??'').':'.$method) {
                    ':GET' => $this->open($actor,$q,$manage),
                    ':PUT' => $update ? $this->draft($actor,$group,$subject,$input,$q) : ApiResponse::error('Facilitator with assessment permission required',403),
                    'publish:POST' => $update ? $this->publish($q) : ApiResponse::error('Facilitator with assessment permission required',403),
                    'attempt:POST' => $this->attempt($actor,$q,$input),
                    'review:GET' => $manage && $this->access->allows($actor,'grades.view') ? $this->reviewQueue($q,$input) : ApiResponse::error('Facilitator with results permission required',403),
                    'review:POST' => $review ? $this->review($actor,$q,$input) : ApiResponse::error('Facilitator with results permission required',403),
                    default => ApiResponse::error('Route not found',404),
                };
            });
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(),$error->getCode() ?: 422);
        }
    }

    private function atomic(Closure $action): array
    {
        $this->db->beginTransaction();
        try {
            $result=$action();
            $this->db->commit();
            return $result;
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    private function query(string $sql, array $args): PDOStatement
    {
        $q=$this->db->prepare($sql);
        $q->execute($args);
        return $q;
    }

    private function listing(array $actor, array $group, ?int $subject): array
    {
        $rows=$this->query('SELECT code,title,max_marks,subject_id,published_at FROM academic_quizzes WHERE school_id=? AND class_id=?'
            .($subject===null?'':' AND subject_id=?').' ORDER BY published_at DESC,updated_at DESC LIMIT 100',
            $subject===null?[$actor['school_id'],$group['id']]:[$actor['school_id'],$group['id'],$subject])->fetchAll(PDO::FETCH_ASSOC);
        $visible=[];
        foreach ($rows as $row) {
            $id=$row['subject_id']===null?null:(int)$row['subject_id'];
            if ($actor['role']==='teacher' && $id!==null && !$this->access->assignedModule($actor,$group['id'],$id)) continue;
            $row['can_manage']=$this->access->canManage($actor,$group,$id);
            if (!$row['published_at']&&!$row['can_manage']) continue;
            unset($row['subject_id']);
            $visible[]=$row;
        }
        return $visible;
    }

    private function quiz(array $actor, string $code): array
    {
        $q=$this->query('SELECT q.*,c.class_code FROM academic_quizzes q JOIN classes c ON c.id=q.class_id AND c.school_id=q.school_id
            WHERE q.code=? AND q.school_id=? FOR UPDATE',[$code,$actor['school_id']])->fetch(PDO::FETCH_ASSOC);
        if (!$q) throw new DomainException('Access denied',403);
        foreach (['questions','settings'] as $name) $q[$name]=json_decode($q[$name],true,64,JSON_THROW_ON_ERROR);
        return $q;
    }

    private function draft(array $actor, array $group, ?int $subject, array $input, ?array $existing=null): array
    {
        $this->access->requirePermission($actor,$existing===null?'exams.create':'exams.update');
        if (!$this->access->canManage($actor,$group,$subject)) throw new DomainException('Facilitator required',403);
        if (!empty($existing['published_at'])) throw new DomainException('Published questions are locked to protect existing attempts',409);
        $questions=AssessmentQuestions::prepare($input['questions']??null);
        $title=is_string($input['title']??null)?trim($input['title']):'';
        $minutes=filter_var($input['minutes']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>240]]);
        if ($title===''||mb_strlen($title)>120||$minutes===false) throw new DomainException('Enter a title and a time limit of 1 to 240 minutes',422);
        $integrity=$existing['settings']['integrity']??false;
        if ($this->access->leader($actor)) $integrity=($input['integrity']??false)===true;
        if (($input['ai']??false)===true) {
            $ops=new SchoolOperations($this->db,$actor);
            if (!$ops->ownSession || !SchoolOperations::workspaceEnabled($this->db,$ops->school)) SchoolOperations::deny();
            $ops->need('assessment.mark');
            if (getenv('ACADEMIXY_ASSESSMENT_AI_ENABLED')!=='true') throw new DomainException('AI marking is currently unavailable. Save with manual review.',503);
        }
        $settings=['minutes'=>$minutes,'integrity'=>$integrity,'shuffle'=>($input['shuffle']??false)===true,
            'immediate'=>false,
            'ai'=>getenv('ACADEMIXY_ASSESSMENT_AI_ENABLED')==='true' && ($input['ai']??false)===true];
        $marks=array_sum(array_column($questions,'marks'));
        $questions=json_encode($questions,JSON_THROW_ON_ERROR);
        $settings=json_encode($settings,JSON_THROW_ON_ERROR);
        $code=$existing['code']??bin2hex(random_bytes(16));
        if ($existing) {
            $this->query('UPDATE academic_quizzes SET title=?,questions=?,settings=?,max_marks=? WHERE code=?',
                [$title,$questions,$settings,$marks,$code]);
        } else {
            $this->query('INSERT INTO academic_quizzes (code,school_id,class_id,subject_id,title,created_by,questions,settings,max_marks)
                VALUES (?,?,?,?,?,?,?,?,?)',[$code,$actor['school_id'],$group['id'],$subject,$title,$actor['user_id'],$questions,$settings,$marks]);
        }
        return ApiResponse::success(['code'=>$code],'Assessment draft saved');
    }

    private function publish(array $q): array
    {
        if ($q['published_at']===null) $this->query('UPDATE academic_quizzes SET published_at=UTC_TIMESTAMP() WHERE code=?',[$q['code']]);
        return ApiResponse::success(null,'Assessment published');
    }

    private function open(array $actor, array $q, bool $manage): array
    {
        if ($manage) {
            $questions=array_map(static function ($question) {
                if ($question['type']==='matching') {
                    $question['pairs']=array_map(static fn($left,$key)=>['left'=>$left,'right'=>$question['options'][$key]],
                        $question['left'],$question['key']);
                }
                return $question;
            },$q['questions']);
            return ApiResponse::success(['title'=>$q['title'],'questions'=>$questions,'settings'=>$q['settings'],
                'published'=>boolval($q['published_at']),'can_manage'=>true,'max_marks'=>(float)$q['max_marks']]);
        }
        if (!$q['published_at']) throw new DomainException('Assessment not found',404);
        $id=$this->access->student($actor,(int)$q['class_id']);
        $attempt=$this->currentAttempt($q,$id);
        return ApiResponse::success($this->studentView($q,$attempt,$id));
    }

    private function currentAttempt(array $q, int $id): array|false
    {
        $row=$this->query('SELECT * FROM academic_quiz_attempts WHERE quiz_code=? AND student_id=? FOR UPDATE',[$q['code'],$id])->fetch(PDO::FETCH_ASSOC);
        if ($row && $row['submitted_at']===null && (int)$row['deadline']<=time()) {
            $answers=json_decode($row['answers'],true,32,JSON_THROW_ON_ERROR);
            $this->submit($q,$id,$answers,(int)$row['focus_changes']);
            $row=$this->query('SELECT * FROM academic_quiz_attempts WHERE quiz_code=? AND student_id=?',[$q['code'],$id])->fetch(PDO::FETCH_ASSOC);
        }
        return $row;
    }

    private function order(array $q, int $id): array
    {
        $indexes=array_keys($q['questions']);
        if ($q['settings']['shuffle']) usort($indexes,static fn($a,$b)=>strcmp(hash('sha256',$q['code'].':'.$id.':'.$a),hash('sha256',$q['code'].':'.$id.':'.$b)));
        return $indexes;
    }

    private function studentView(array $q, array|false $row, int $id): array
    {
        $out=['title'=>$q['title'],'settings'=>array_intersect_key($q['settings'],array_flip(['minutes','integrity','ai'])),
            'attempt'=>null,'max_marks'=>(float)$q['max_marks'],'can_manage'=>false];
        if (!$row) return $out;
        $answers=json_decode($row['answers'],true,32,JSON_THROW_ON_ERROR);
        $order=$this->order($q,$id);
        $out['attempt']=['version'=>(int)$row['version'],'deadline'=>(int)$row['deadline'],'submitted'=>$row['submitted_at']!==null];
        if ($row['submitted_at']===null) {
            $prompts=AssessmentQuestions::prompts($q['questions']);
            $out['questions']=array_map(static fn($i)=>$prompts[$i],$order);
            $out['answers']=array_map(static fn($i)=>$answers[$i]??null,$order);
        } else {
            $grades=json_decode($row['grading'],true,32,JSON_THROW_ON_ERROR);
            $release=AssessmentQuestions::released($row,$q['settings'],$grades);
            if ($release && $row['reviewed_at']!==null) {
                $out['feedback']=$this->query('SELECT feedback FROM school_assessment_reviews
                    WHERE school_id=? AND quiz_code=? AND student_id=? AND released_at IS NOT NULL',
                    [$q['school_id'],$q['code'],$id])->fetchColumn() ?: '';
            }
            $out['score']=$release ? array_sum($grades) : null;
            $out['result_status']=$release?'graded':'review';
        }
        return $out;
    }

    private function submit(array $q, int $id, array $answers, int $flags): void
    {
        $grades=AssessmentQuestions::grade($q['questions'],$answers);
        $this->query('UPDATE academic_quiz_attempts SET pending_review=MD5(UUID()),answers=?,grading=?,focus_changes=?,submitted_at=?,version=version+1
            WHERE quiz_code=? AND student_id=? AND submitted_at IS NULL',[
                json_encode($answers,JSON_THROW_ON_ERROR),json_encode($grades,JSON_THROW_ON_ERROR),$flags,time(),$q['code'],$id,
            ]);
    }

    private function attempt(array $actor, array $q, array $input): array
    {
        if (!$q['published_at']) throw new DomainException('Assessment not found',404);
        $id=$this->access->student($actor,(int)$q['class_id']);
        $row=$this->currentAttempt($q,$id);
        $action=$input['action']??null;
        if ($action==='start') {
            if (!$row) {
                $time=time();
                $this->query("INSERT INTO academic_quiz_attempts (quiz_code,student_id,started_at,deadline,answers) VALUES (?,?,?,?,'[]')",
                    [$q['code'],$id,$time,$time+60*$q['settings']['minutes']]);
            }
            return ApiResponse::success($this->studentView($q,$this->currentAttempt($q,$id),$id));
        }
        if (!$row||!in_array($action,['save','submit','focus'],true)) throw new DomainException('Start the attempt first',409);
        if ($row['submitted_at']!==null) return ApiResponse::success($this->studentView($q,$row,$id));
        if ($action==='focus') {
            if ($q['settings']['integrity']) $this->query('UPDATE academic_quiz_attempts SET focus_changes=LEAST(focus_changes+1,1000)
                WHERE quiz_code=? AND student_id=?',[$q['code'],$id]);
            return ApiResponse::success(null);
        }
        if (($input['version']??null)!==(int)$row['version']) throw new DomainException('The attempt changed in another tab. Reload the saved answers.',409);
        $incoming=$input['answers']??null;
        if (!is_array($incoming)||!array_is_list($incoming)||count($incoming)!==count($q['questions'])) throw new DomainException('Invalid answer list',422);
        $answers=[];
        foreach ($this->order($q,$id) as $index=>$original) $answers[$original]=$incoming[$index];
        ksort($answers);
        $answers=AssessmentQuestions::answers($q['questions'],$answers);
        if ($action==='submit') {
            $this->submit($q,$id,$answers,(int)$row['focus_changes']);
        } else {
            $this->query('UPDATE academic_quiz_attempts SET answers=?,version=version+1 WHERE quiz_code=? AND student_id=?',
                [json_encode($answers,JSON_THROW_ON_ERROR),$q['code'],$id]);
        }
        return ApiResponse::success($this->studentView($q,$this->currentAttempt($q,$id),$id));
    }

    private function reviewQueue(array $q, array $input): array
    {
        $page=filter_var($input['page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]]);
        if (!$page) throw new DomainException('Choose a valid page.',422);
        $ids=$this->query('SELECT student_id FROM academic_quiz_attempts WHERE quiz_code=? AND submitted_at IS NULL AND deadline<=? LIMIT 100',
            [$q['code'],time()])->fetchAll(PDO::FETCH_COLUMN);
        foreach ($ids as $id) $this->currentAttempt($q,(int)$id);
        $offset=($page-1)*100;
        $rows=$this->query("SELECT s.student_code,CONCAT(s.first_name,' ',s.last_name) AS student,a.answers,
            COALESCE(r.marks,a.grading) grading,a.focus_changes,a.reviewed_at,a.ai_suggestions,
            r.feedback,COALESCE(r.revision,0) AS review_revision
            FROM academic_quiz_attempts a JOIN students s ON s.id=a.student_id AND s.school_id=? AND s.class_id=? AND s.status='active'
            LEFT JOIN school_assessment_reviews r ON r.quiz_code=a.quiz_code AND r.student_id=a.student_id AND r.school_id=s.school_id
            WHERE a.quiz_code=? AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at,a.student_id LIMIT 100 OFFSET $offset",
            [$q['school_id'],$q['class_id'],$q['code']])->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$row) {
            foreach (['answers','grading','ai_suggestions'] as $field) {
                $row[$field]=$row[$field]===null?null:json_decode($row[$field],true,32,JSON_THROW_ON_ERROR);
            }
        }
        return ApiResponse::success($rows);
    }

    private function review(array $actor, array $q, array $input): array
    {
        if ($actor['role']!=='teacher') throw new DomainException('Only a teacher can release results.',403);
        $ops=new SchoolOperations($this->db,$actor);
        $ops->requireWrite();
        $marks=$input['marks']??null;
        $feedback=SchoolOperations::text($input,'feedback',2000,false);
        $action=$input['action']??'release';
        if (!in_array($action,['draft','release'],true)) throw new DomainException('Choose whether to save or release.',422);
        $release=$action==='release';
        if (!is_array($marks)||!array_is_list($marks)||count($marks)!==count($q['questions'])) throw new DomainException('Score every question',422);
        foreach ($marks as $i=>$value) {
            if ($value===null && !$release) continue;
            if ((!is_int($value)&&!is_float($value))||!is_finite((float)$value)||$value<0||$value>$q['questions'][$i]['marks']) {
                throw new DomainException('Marks must fit each question maximum',422);
            }
            $marks[$i]=round($value,2);
        }
        $student=SchoolOperations::text($input,'student_code',13);
        $row=$this->query("SELECT a.student_id,a.reviewed_at,COALESCE(r.revision,0) revision
            FROM academic_quiz_attempts a JOIN students s ON a.student_id=s.id AND s.school_id=? AND s.status='active' AND s.class_id=?
            LEFT JOIN school_assessment_reviews r ON r.school_id=s.school_id AND r.quiz_code=a.quiz_code AND r.student_id=a.student_id
            WHERE a.quiz_code=? AND BINARY s.student_code=? AND a.submitted_at IS NOT NULL FOR UPDATE",
            [$q['school_id'],$q['class_id'],$q['code'],$student])->fetch(PDO::FETCH_ASSOC);
        if (!$row) throw new DomainException('Submitted attempt not found',404);
        $rev=(int)$row['revision'];
        if ($rev!==($input['review_revision']??0) || ($row['reviewed_at']!==null && (!$release||!isset($input['review_revision'])))) {
            throw new DomainException('A review has already been saved. Reload the latest version before changing it.',409);
        }
        $encoded=json_encode($marks,JSON_THROW_ON_ERROR);
        $time=gmdate('Y-m-d H:i:s');
        $this->query("INSERT INTO school_assessment_reviews(school_id,quiz_code,student_id,teacher_id,marks,feedback,revision,updated_at,released_at)
            VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE teacher_id=VALUES(teacher_id),marks=VALUES(marks),feedback=VALUES(feedback),
            revision=VALUES(revision),updated_at=VALUES(updated_at),released_at=VALUES(released_at)",
            [$q['school_id'],$q['code'],$row['student_id'],$actor['user_id'],$encoded,$feedback,$rev+1,$time,$release?$time:null]);
        if ($release) $this->query('UPDATE academic_quiz_attempts SET pending_review=NULL,grading=?,reviewed_at=?,reviewed_by=?
            WHERE quiz_code=? AND student_id=?',[$encoded,$time,$actor['user_id'],$q['code'],$row['student_id']]);
        $ops->event($release?'assessment.released':'assessment.reviewed',$q['code'],['revision'=>$rev+1,'student'=>$student]);
        return ApiResponse::success(['released'=>$release,'revision'=>$rev+1],$release?'Result released':'Private review saved');
    }

    /** Older clients request suggestions after submission. Only staff may request AI review now. */
    private function suggest(array $actor, string $code): array
    {
        return $this->atomic(function () use ($actor,$code) {
            $q=$this->quiz($actor,$code);
            $this->access->group($actor,$q['class_code']);
            $this->access->student($actor,(int)$q['class_id']);
            return ApiResponse::success(null);
        });
    }

    private function import(array $actor, array $input): array
    {
        require_once __DIR__.'/../services/AcademicAssessmentImport.php';
        return ApiResponse::success(AcademicAssessmentImport::draft($actor,$input));
    }
}
