<?php
/**
 * Library Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

require_once __DIR__.'/../services/CampusReadScope.php';

class LibraryController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    private function validateBook(array $data,bool $create):?array {
        if($create&&trim((string)($data['title']??''))==='')return $this->error('Title is required',422);
        if(array_key_exists('title',$data)&&trim((string)$data['title'])==='')return $this->error('Title is required',422);
        foreach(['title'=>255,'author'=>255,'isbn'=>20,'publisher'=>255,'category'=>100,'genre'=>100,'location'=>100,'description'=>10000]as$field=>$limit){
            if(array_key_exists($field,$data)&&$data[$field]!==null&&(!is_string($data[$field])||mb_strlen($data[$field])>$limit))return $this->error("Invalid {$field}",422);
        }
        if(array_key_exists('publication_year',$data)&&$data['publication_year']!==null&&$data['publication_year']!==''){
            $year=filter_var($data['publication_year'],FILTER_VALIDATE_INT);
            if($year===false||$year<1000||$year>(int)date('Y')+1)return $this->error('Invalid publication year',422);
        }
        return null;
    }

    private function event(array $actor,string $entity,$id,string $name,array $payload,string $key):void {
        (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],$entity,(string)$id,$name,$payload,$key);
    }

    private function borrowerExists(string $type,$id,$schoolId):bool {
        $tables=['student'=>'students','teacher'=>'teachers'];
        if(!isset($tables[$type]))return false;
        $q=$this->db->prepare("SELECT 1 FROM `{$tables[$type]}` WHERE id=? AND school_id=?");
        $q->execute([$id,$schoolId]);
        return(bool)$q->fetchColumn();
    }

    public function getBooks($params = []) {
        $payload = RBACMiddleware::requirePermission('library.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $category = isset($params['category']) ? trim($params['category']) : '';

        // MANDATORY: Always enforce school_id from authenticated payload
        $schoolId = $payload['school_id'];
        
        $where = "WHERE school_id = ?";
        $bindParams = [$schoolId];

        if ($search) {
            $where .= " AND (title LIKE ? OR author LIKE ? OR isbn LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
        }

        if ($category) {
            $where .= " AND category = ?";
            $bindParams[] = $category;
        }

        $countSql = "SELECT COUNT(*) as total FROM library_books {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $sql = "SELECT * FROM library_books {$where} ORDER BY title LIMIT {$limit} OFFSET {$offset}";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $books = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::success($books, 'Library books retrieved successfully', 
            ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        );
    }

    public function getBorrowers($params = []) {
        $user = RBACMiddleware::requirePermission('library.issue');
        $page = min(2147483647, max(1, (int)($params['page'] ?? 1)));
        $limit = min(100, max(1, (int)($params['limit'] ?? 100)));
        $offset = ($page - 1) * $limit;
        $q = $this->db->prepare('SELECT COUNT(*) FROM students WHERE school_id=?');
        $q->execute([$user['school_id']]);
        $total = (int)$q->fetchColumn();
        // Issuing authority grants this purpose-limited picker, not student profile access.
        // Preserve existing school-student eligibility; no invented active-status filter.
        $q = $this->db->prepare("SELECT id,first_name,last_name FROM students WHERE school_id=? ORDER BY last_name,first_name,id LIMIT {$limit} OFFSET {$offset}");
        $q->execute([$user['school_id']]);
        $rows = $q->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$row) $row['id'] = (int)$row['id'];
        unset($row);
        return ApiResponse::paginated($rows, $total, $page, $limit);
    }

    public function addBook($data) {
        $user = RBACMiddleware::requirePermission('library.create');
        if($error=$this->validateBook($data,true))return $error;
        $copies = $this->positiveCopyCount(array_key_exists('total_copies', $data) ? $data['total_copies'] : 1);
        if (empty(trim($data['title'] ?? '')) || $copies === null) return ApiResponse::error('Title and positive integer copy count are required', 422);
        $this->db->beginTransaction();
        try {
        $sql = "INSERT INTO library_books (school_id, isbn, title, author, publisher, publication_year, category, genre, location, total_copies, available_copies, description, book_code)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $user['school_id'],
            $data['isbn'] ?? null,
            $data['title'],
            $data['author'] ?? null,
            $data['publisher'] ?? null,
            $data['publication_year'] ?? null,
            $data['category'] ?? null,
            $data['genre'] ?? null,
            $data['location'] ?? null,
            $copies,
            $copies,
            $data['description'] ?? null,
            $this->generateCode()
        ]);

        $insertId = $this->db->lastInsertId();
        $this->event($user,'library_book',$insertId,'library.book_created',['book_id'=>(string)$insertId],"library-book:{$insertId}:created");
        $this->db->commit();
        return ApiResponse::wrap(['id' => $insertId], 'Book added successfully');
        }catch(Throwable $e){
            if($this->db->inTransaction())$this->db->rollBack();
            throw $e;
        }
    }

    public function show($id) { $user=RBACMiddleware::requirePermission('library.view');$q=$this->db->prepare('SELECT * FROM library_books WHERE id=? AND school_id=?');$q->execute([$id,$user['school_id']]);$row=$q->fetch();return $row?ApiResponse::success($row):ApiResponse::error('Book not found',404); }
    public function updateBook($id, $data) {
        $user = RBACMiddleware::requirePermission('library.update');
        if($error=$this->validateBook($data,false))return $error;
        if (array_key_exists('available_copies', $data)) {
            return $this->error('Available copies are maintained by library loans', 422);
        }
        $newTotal = null;
        if (array_key_exists('total_copies', $data)) {
            $newTotal = $this->positiveCopyCount($data['total_copies']);
            if ($newTotal === null) return $this->error('Total copies must be a positive integer', 422);
        }
        $fields = [];
        $values = [];
        foreach (['title', 'author', 'isbn', 'publisher', 'publication_year', 'category', 'genre', 'location', 'description'] as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }
        if (!$fields && $newTotal === null) return $this->error('No valid fields to update', 400);

        try {
            $this->db->beginTransaction();
            // Lock the book before reading or changing stock, including metadata-only updates.
            $q = $this->db->prepare('SELECT total_copies, available_copies, created_at, updated_at FROM library_books WHERE id=? AND school_id=? FOR UPDATE');
            $q->execute([$id, $user['school_id']]);
            $book = $q->fetch(PDO::FETCH_ASSOC);
            if (!$book) {
                $this->db->rollBack();
                return $this->error('Book not found', 404);
            }
            $issued = (int)$book['total_copies'] - (int)$book['available_copies'];
            if ($issued < 0 || (int)$book['available_copies'] < 0) {
                $this->db->rollBack();
                return $this->error('Book inventory is inconsistent; review is required', 409);
            }
            if ($newTotal !== null) {
                if ($newTotal < $issued) {
                    $this->db->rollBack();
                    return $this->error('Copies cannot be less than books on loan', 409);
                }
                $fields[] = 'total_copies = ?'; $values[] = $newTotal;
                $fields[] = 'available_copies = ?'; $values[] = $newTotal - $issued;
            }
            $values[] = $id;
            $values[] = $user['school_id'];
            $q = $this->db->prepare('UPDATE library_books SET ' . implode(', ', $fields) . ', updated_at = NOW() WHERE id=? AND school_id=?');
            $q->execute($values);
            $changed=array_values(array_intersect(['title','author','isbn','publisher','publication_year','category','genre','location','description','total_copies'],array_keys($data)));
            $this->event($user,'library_book',$id,'library.book_updated',['book_id'=>(string)$id,'changed_fields'=>$changed],"library-book:{$id}:updated:".hash('sha256',json_encode([$changed,$values,$book['updated_at']??$book['created_at']],JSON_THROW_ON_ERROR)));
            $this->db->commit();
            return $this->success(null, 'Book updated successfully');
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            $code = $e instanceof PDOException ? (int)($e->errorInfo[1] ?? 0) : 0;
            if (in_array($code, [1205, 1213], true)) return $this->error('Library inventory changed; reload before retrying', 409);
            return $this->error('Unable to update library inventory', 500);
        }
    }

    public function deleteBook($id) {
        $user=RBACMiddleware::requirePermission('library.delete');
        $this->db->beginTransaction();
        try{
            $q=$this->db->prepare('SELECT id FROM library_books WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$id,$user['school_id']]);
            if(!$q->fetchColumn()){$this->db->rollBack();return $this->error('Book not found',404);}
            $q=$this->db->prepare('SELECT COUNT(*) FROM library_issues WHERE book_id=? AND school_id=?');$q->execute([$id,$user['school_id']]);
            if((int)$q->fetchColumn()>0){$this->db->rollBack();return $this->error('Books with circulation history cannot be deleted',409);}
            $this->db->prepare('DELETE FROM library_books WHERE id=? AND school_id=?')->execute([$id,$user['school_id']]);
            $this->event($user,'library_book',$id,'library.book_deleted',['book_id'=>(string)$id],"library-book:{$id}:deleted");
            $this->db->commit();
            return $this->success(null, 'Book deleted successfully');
        }catch(Throwable $e){
            if($this->db->inTransaction())$this->db->rollBack();
            return $this->error('Unable to delete book',500);
        }
    }

    public function issueBook($data) {
        $user=RBACMiddleware::requirePermission('library.issue');
        $bookId=filter_var($data['book_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($bookId===false)return $this->error('Book is required',422);
        $type=(string)($data['borrower_type']??'');
        if(!in_array($type,['student','teacher'],true))return $this->error('Invalid borrower type',422);
        $idField=$type.'_id';$borrowerId=filter_var($data[$idField]??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($borrowerId===false||!$this->borrowerExists($type,$borrowerId,$user['school_id']))return $this->error('Borrower not found',422);
        if($type==='student'&&!empty($data['teacher_id'])||$type==='teacher'&&!empty($data['student_id']))return $this->error('Borrower fields do not match borrower type',422);
        $dueDate=(string)($data['due_date']??date('Y-m-d',strtotime('+14 days')));
        $parsed=DateTimeImmutable::createFromFormat('!Y-m-d',$dueDate);
        if(!$parsed||$parsed->format('Y-m-d')!==$dueDate)return $this->error('Invalid due date',422);
        $this->db->beginTransaction();
        try {
            $stmt=$this->db->prepare('SELECT available_copies FROM library_books WHERE id=? AND school_id=? FOR UPDATE');
            $stmt->execute([$bookId,$user['school_id']]);$book=$stmt->fetch(PDO::FETCH_ASSOC);
            if(!$book||(int)$book['available_copies']<1){$this->db->rollBack();return $this->error('Book not available',409);}
            $sql = "INSERT INTO library_issues (school_id, book_id, student_id, teacher_id, borrower_type, issue_date, due_date, issued_by)
                    VALUES (?, ?, ?, ?, ?, CURDATE(), ?, ?)";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $user['school_id'],
                $bookId,
                $type==='student'?$borrowerId:null,
                $type==='teacher'?$borrowerId:null,
                $type,
                $dueDate,
                $user['user_id']
            ]);

            // Update available copies
            $issueId=$this->db->lastInsertId();
            $stmt = $this->db->prepare("UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ? AND school_id=? AND available_copies>0");
            $stmt->execute([$bookId,$user['school_id']]);
            if($stmt->rowCount()!==1)throw new RuntimeException('Library stock changed');
            $this->event($user,'library_issue',$issueId,'library.book_issued',['issue_id'=>(string)$issueId,'book_id'=>(string)$bookId,'borrower_type'=>$type,'borrower_id'=>(string)$borrowerId],"library-issue:{$issueId}:created");

            $this->db->commit();
            return $this->success(null, 'Book issued successfully');

        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            return $this->error('Unable to issue book; reload before retrying',409);
        }
    }

    public function returnBook($issueId) {
        $user=RBACMiddleware::requirePermission('library.return');
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("SELECT * FROM library_issues WHERE id = ? AND school_id=? AND status = 'issued' FOR UPDATE");
            $stmt->execute([$issueId,$user['school_id']]);$issue=$stmt->fetch(PDO::FETCH_ASSOC);
            if(!$issue){$this->db->rollBack();return $this->error('Issue record not found',404);}
            // Calculate fine if overdue
            $fine = 0;
            $today=new DateTimeImmutable('today');$due=new DateTimeImmutable($issue['due_date']);
            if($due<$today){
                $daysOverdue=(int)$due->diff($today)->format('%a');
                $fine = $daysOverdue * 5; // R5 per day
            }

            $stmt = $this->db->prepare("UPDATE library_issues SET return_date = CURDATE(), fine_amount = ?, status = 'returned' WHERE id = ? AND school_id=? AND status='issued'");
            $stmt->execute([$fine,$issueId,$user['school_id']]);
            if($stmt->rowCount()!==1)throw new RuntimeException('Library issue changed');

            $stmt = $this->db->prepare("UPDATE library_books SET available_copies = available_copies + 1 WHERE id = ? AND school_id=? AND available_copies<total_copies");
            $stmt->execute([$issue['book_id'],$user['school_id']]);
            if($stmt->rowCount()!==1)throw new RuntimeException('Library inventory is inconsistent');
            $this->event($user,'library_issue',$issueId,'library.book_returned',['issue_id'=>(string)$issueId,'book_id'=>(string)$issue['book_id']],"library-issue:{$issueId}:returned");

            $this->db->commit();
            return ApiResponse::wrap(['fine' => $fine], 'Book returned successfully');

        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            return $this->error('Unable to return book; reload before retrying',409);
        }
    }

    public function getOverdue($schoolId) {
        $user = RBACMiddleware::requirePermission('library.view');
        if ((int)$schoolId !== (int)$user['school_id']) return $this->error('Unauthorized', 403);
        $sql = "SELECT li.*, lb.title, lb.author,
                CASE WHEN li.student_id IS NOT NULL THEN CONCAT(s.first_name, ' ', s.last_name) ELSE CONCAT(t.first_name, ' ', t.last_name) END as borrower_name,
                DATEDIFF(CURDATE(), li.due_date) as days_overdue
                FROM library_issues li
                LEFT JOIN library_books lb ON li.book_id = lb.id AND lb.school_id=li.school_id
                LEFT JOIN students s ON li.student_id = s.id AND s.school_id=li.school_id
                LEFT JOIN teachers t ON li.teacher_id = t.id AND t.school_id=li.school_id
                WHERE li.school_id = ? AND li.status = 'issued' AND li.due_date < CURDATE()";
        $values = [$user['school_id']];
        [$scope, $scopeBindings] = $this->borrowerScope($user);
        $sql .= " AND $scope";
        array_push($values, ...$scopeBindings);
        $sql .= ' ORDER BY li.due_date';
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);
        $overdue = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($overdue, 'libraries');
    }

    public function getIssues($params = []) {
        $user=RBACMiddleware::requirePermission('library.view');
        [$scope, $bindings] = $this->borrowerScope($user);
        $query = $this->db->prepare("SELECT li.*,li.status='issued' AND li.due_date<CURDATE() AS overdue,b.title,CONCAT(s.first_name,' ',s.last_name) AS student_name
            FROM library_issues li JOIN library_books b ON b.id=li.book_id AND b.school_id=li.school_id
            LEFT JOIN students s ON s.id=li.student_id AND s.school_id=li.school_id
            WHERE li.school_id=? AND $scope ORDER BY li.id DESC");
        $query->execute([$user['school_id'], ...$bindings]);
        return ApiResponse::success($query->fetchAll(PDO::FETCH_ASSOC));
    }
    private function borrowerScope(array $actor): array {
        if (CampusReadScope::isFamily($actor)) return CampusReadScope::learner($actor, 'scope_student.id=li.student_id');
        if ($actor['role']==='teacher') {
            return ["EXISTS (SELECT 1 FROM teachers t WHERE t.id=li.teacher_id AND t.school_id=li.school_id
                AND t.status='active' AND t.user_id=?)", [$actor['user_id']]];
        }
        return [in_array($actor['role'], ['staff','admin','master','owner'], true) ? '1=1' : '1=0', []];
    }

    public function getStats($schoolId) {
        $payload = RBACMiddleware::requirePermission('library.view');
        if ($payload['school_id'] != $schoolId || !in_array($payload['role'], ['staff','admin','master','owner'], true)) {
            return $this->error('School library desk access is required',403);
        }

        // One consistent read: total_books counts catalogue titles, not physical copies.
        // Overdue matches the existing endpoint: status issued and due before CURDATE().
        $q = $this->db->prepare("SELECT b.total_books,b.available_copies,i.issued_copies,i.overdue_count
            FROM (SELECT COUNT(*) AS total_books,COALESCE(SUM(available_copies),0) AS available_copies FROM library_books WHERE school_id=?) b
            CROSS JOIN (SELECT COUNT(*) AS issued_copies,COALESCE(SUM(due_date<CURDATE()),0) AS overdue_count FROM library_issues WHERE school_id=? AND status='issued') i");
        $q->execute([$payload['school_id'], $payload['school_id']]);
        $stats = $q->fetch(PDO::FETCH_ASSOC);
        foreach ($stats as &$value) $value = (int)$value;
        unset($value);
        return ApiResponse::wrap($stats, 'libraries');
    }

    private function positiveCopyCount($value): ?int {
        if ((!is_int($value) && !is_string($value)) || !preg_match('/^[1-9][0-9]*$/D', (string)$value)) return null;
        $count = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);
        return $count === false ? null : (int)$count;
    }

    private function generateCode() {
        return substr(bin2hex(random_bytes(7)),0,13);
    }

    private function success($data, $message = 'Success') {
        http_response_code(200);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
