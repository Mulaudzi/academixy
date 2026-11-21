<?php
/**
 * Library Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class LibraryController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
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
        $copies = $this->positiveCopyCount(array_key_exists('total_copies', $data) ? $data['total_copies'] : 1);
        if (empty(trim($data['title'] ?? '')) || $copies === null) return ApiResponse::error('Title and positive integer copy count are required', 422);
        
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
        if ($insertId) {
            return ApiResponse::wrap(['id' => $insertId], 'Book added successfully');
        }

        return $this->error('Failed to add book', 500);
    }

    public function show($id) { $user=RBACMiddleware::requirePermission('library.view');$q=$this->db->prepare('SELECT * FROM library_books WHERE id=? AND school_id=?');$q->execute([$id,$user['school_id']]);$row=$q->fetch();return $row?ApiResponse::success($row):ApiResponse::error('Book not found',404); }
    public function updateBook($id, $data) {
        $user = RBACMiddleware::requirePermission('library.edit');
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
            $q = $this->db->prepare('SELECT total_copies, available_copies FROM library_books WHERE id=? AND school_id=? FOR UPDATE');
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
        RBACMiddleware::requirePermission('library.delete');
        
        $stmt = $this->db->prepare("DELETE FROM library_books WHERE id = ?");
        if ($stmt->execute([$id])) {
            return $this->success(null, 'Book deleted successfully');
        }

        return $this->error('Failed to delete book', 500);
    }

    public function issueBook($data) {
        RBACMiddleware::requirePermission('library.issue');
        
        $user = AuthMiddleware::authenticate();

        $this->db->beginTransaction();
        // Check book availability
        $stmt = $this->db->prepare("SELECT available_copies FROM library_books WHERE id = ? FOR UPDATE");
        $stmt->execute([$data['book_id']]);
        $book = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$book || $book['available_copies'] < 1) {
            $this->db->rollBack(); return $this->error('Book not available', 409);
        }



        try {
            $dueDate = $data['due_date'] ?? date('Y-m-d', strtotime('+14 days'));
            
            $sql = "INSERT INTO library_issues (school_id, book_id, student_id, teacher_id, borrower_type, issue_date, due_date, issued_by)
                    VALUES (?, ?, ?, ?, ?, CURDATE(), ?, ?)";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $data['school_id'],
                $data['book_id'],
                $data['student_id'] ?? null,
                $data['teacher_id'] ?? null,
                $data['borrower_type'],
                $dueDate,
                $user['user_id']
            ]);

            // Update available copies
            $stmt = $this->db->prepare("UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ?");
            $stmt->execute([$data['book_id']]);

            $this->db->commit();
            return $this->success(null, 'Book issued successfully');

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function returnBook($issueId) {
        RBACMiddleware::requirePermission('library.return');
        
        $this->db->beginTransaction();
        $stmt = $this->db->prepare("SELECT * FROM library_issues WHERE id = ? AND status = 'issued' FOR UPDATE");
        $stmt->execute([$issueId]);
        $issue = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$issue) {
            $this->db->rollBack(); return $this->error('Issue record not found', 404);
        }



        try {
            // Calculate fine if overdue
            $fine = 0;
            if (strtotime($issue['due_date']) < time()) {
                $daysOverdue = ceil((time() - strtotime($issue['due_date'])) / 86400);
                $fine = $daysOverdue * 5; // R5 per day
            }

            $stmt = $this->db->prepare("UPDATE library_issues SET return_date = CURDATE(), fine_amount = ?, status = 'returned' WHERE id = ?");
            $stmt->execute([$fine, $issueId]);

            $stmt = $this->db->prepare("UPDATE library_books SET available_copies = available_copies + 1 WHERE id = ?");
            $stmt->execute([$issue['book_id']]);

            $this->db->commit();
            return ApiResponse::wrap(['fine' => $fine], 'Book returned successfully');

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function getOverdue($schoolId) {
        $user = RBACMiddleware::requirePermission('library.view');
        if ((int)$schoolId !== (int)$user['school_id']) return $this->error('Unauthorized', 403);
        $sql = "SELECT li.*, lb.title, lb.author,
                CASE WHEN li.student_id IS NOT NULL THEN CONCAT(s.first_name, ' ', s.last_name) ELSE CONCAT(t.first_name, ' ', t.last_name) END as borrower_name,
                DATEDIFF(CURDATE(), li.due_date) as days_overdue
                FROM library_issues li
                LEFT JOIN library_books lb ON li.book_id = lb.id
                LEFT JOIN students s ON li.student_id = s.id
                LEFT JOIN teachers t ON li.teacher_id = t.id
                WHERE li.school_id = ? AND li.status = 'issued' AND li.due_date < CURDATE()";
        $values = [$user['school_id']];
        // Match getIssues: students and teachers read their own borrower records only.
        if ($user['role'] === 'student') {
            $sql .= ' AND li.student_id IN (SELECT id FROM students WHERE user_id=? AND school_id=?)';
            $values[] = $user['user_id']; $values[] = $user['school_id'];
        }
        if ($user['role'] === 'teacher') {
            $sql .= ' AND li.teacher_id IN (SELECT id FROM teachers WHERE user_id=? AND school_id=?)';
            $values[] = $user['user_id']; $values[] = $user['school_id'];
        }
        $sql .= ' ORDER BY li.due_date';
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);
        $overdue = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($overdue, 'libraries');
    }

    public function getIssues($params = []) {
        $user=RBACMiddleware::requirePermission('library.view');
        $sql="SELECT i.*, b.title, CONCAT(s.first_name,' ',s.last_name) AS student_name FROM library_issues i JOIN library_books b ON b.id=i.book_id LEFT JOIN students s ON s.id=i.student_id WHERE i.school_id=?";$values=[$user['school_id']];
        if($user['role']==='student'){$sql.=' AND i.student_id IN (SELECT id FROM students WHERE user_id=?)';$values[]=$user['user_id'];}
        if($user['role']==='teacher'){$sql.=' AND i.teacher_id IN (SELECT id FROM teachers WHERE user_id=?)';$values[]=$user['user_id'];}
        $q=$this->db->prepare($sql.' ORDER BY i.id DESC');$q->execute($values);return ApiResponse::success($q->fetchAll());
    }
    public function getStats($schoolId) {
        $payload = RBACMiddleware::requirePermission('library.view');
        if ($payload['school_id'] != $schoolId) return $this->error('Unauthorized', 403);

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
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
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
