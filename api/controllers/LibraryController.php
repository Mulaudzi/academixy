<?php
/**
 * Library Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class LibraryController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function getBooks($params = []) {
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $category = isset($params['category']) ? trim($params['category']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];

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

        return $this->success([
            'books' => $books,
            'pagination' => ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        ]);
    }

    public function addBook($data) {
        $this->rbac->requirePermission('library.create');
        
        $sql = "INSERT INTO library_books (school_id, isbn, title, author, publisher, publication_year, category, genre, location, total_copies, available_copies, description)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $copies = $data['total_copies'] ?? 1;
        $stmt->execute([
            $data['school_id'],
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
            $data['description'] ?? null
        ]);

        $insertId = $this->db->lastInsertId();
        if ($insertId) {
            return $this->success(['id' => $insertId], 'Book added successfully');
        }

        return $this->error('Failed to add book', 500);
    }

    public function updateBook($id, $data) {
        $this->rbac->requirePermission('library.update');
        
        $fields = [];
        $values = [];
        $allowedFields = ['title', 'author', 'isbn', 'publisher', 'publication_year', 'category', 'genre', 'location', 'total_copies', 'available_copies', 'description'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $sql = "UPDATE library_books SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        
        if ($stmt->execute($values)) {
            return $this->success(null, 'Book updated successfully');
        }

        return $this->error('Failed to update book', 500);
    }

    public function deleteBook($id) {
        $this->rbac->requirePermission('library.delete');
        
        $stmt = $this->db->prepare("DELETE FROM library_books WHERE id = ?");
        if ($stmt->execute([$id])) {
            return $this->success(null, 'Book deleted successfully');
        }

        return $this->error('Failed to delete book', 500);
    }

    public function issueBook($data) {
        $this->rbac->requirePermission('library.issue');
        
        $user = $this->auth->authenticate();

        // Check book availability
        $stmt = $this->db->prepare("SELECT available_copies FROM library_books WHERE id = ?");
        $stmt->execute([$data['book_id']]);
        $book = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$book || $book['available_copies'] < 1) {
            return $this->error('Book not available', 400);
        }

        $this->db->beginTransaction();

        try {
            $dueDate = date('Y-m-d', strtotime('+14 days'));
            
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
        $this->rbac->requirePermission('library.return');
        
        $stmt = $this->db->prepare("SELECT * FROM library_issues WHERE id = ? AND status = 'issued'");
        $stmt->execute([$issueId]);
        $issue = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$issue) {
            return $this->error('Issue record not found', 404);
        }

        $this->db->beginTransaction();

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
            return $this->success(['fine' => $fine], 'Book returned successfully');

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function getOverdue($schoolId) {
        $sql = "SELECT li.*, lb.title, lb.author,
                CASE WHEN li.student_id IS NOT NULL THEN CONCAT(s.first_name, ' ', s.last_name) ELSE CONCAT(t.first_name, ' ', t.last_name) END as borrower_name,
                DATEDIFF(CURDATE(), li.due_date) as days_overdue
                FROM library_issues li
                LEFT JOIN library_books lb ON li.book_id = lb.id
                LEFT JOIN students s ON li.student_id = s.id
                LEFT JOIN teachers t ON li.teacher_id = t.id
                WHERE li.school_id = ? AND li.status = 'issued' AND li.due_date < CURDATE()
                ORDER BY li.due_date";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $overdue = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return $this->success($overdue);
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
