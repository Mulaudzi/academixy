<?php
/**
 * ContactController - Manage school contacts
 * Handles CRUD for contacts, groups, and bulk imports
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../middleware/ModuleScope.php';

class ContactController {
    private $db;
    private $table = 'contacts';
    private $groups_table = 'contact_groups';
    private $group_members_table = 'contact_group_members';

    public function __construct() {
        ModuleScope::current();
        $this->db = Database::getInstance()->getConnection();
    }

    /**
     * Get all contacts for a school
     * GET /api/contacts?school_id=1&type=parent&group_id=5
     */
    public function getContacts($school_id, $type = null, $group_id = null) {
        $query = "SELECT c.* FROM " . $this->table . " c";

        if ($group_id) {
            $query .= " JOIN " . $this->group_members_table . " cgm ON c.id = cgm.contact_id";
            $query .= " WHERE c.school_id = ? AND cgm.group_id = ? AND c.is_opted_out = FALSE";
            $params = [$school_id, $group_id];
        } elseif ($type) {
            $query .= " WHERE c.school_id = ? AND c.contact_type = ? AND c.is_opted_out = FALSE";
            $params = [$school_id, $type];
        } else {
            $query .= " WHERE c.school_id = ? AND c.is_opted_out = FALSE";
            $params = [$school_id];
        }

        $query .= " ORDER BY c.last_name, c.first_name";

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);

        return $this->apiResponse([
            'contacts' => $stmt->fetchAll(PDO::FETCH_ASSOC),
            'total' => $stmt->rowCount()
        ]);
    }

    /**
     * Create new contact
     * POST /api/contacts
     */
    public function createContact($data) {
        if (!isset($data['school_id'], $data['first_name'], $data['phone'], $data['email'])) {
            return $this->apiError('Missing required fields: school_id, first_name, phone, email', 400);
        }

        $stmt = $this->db->prepare("
            INSERT INTO " . $this->table . " 
            (school_id, first_name, last_name, email, phone, contact_type, relationship, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ");

        $stmt->execute([
            $data['school_id'],
            $data['first_name'],
            $data['last_name'] ?? null,
            $data['email'],
            $data['phone'],
            $data['contact_type'] ?? 'parent',
            $data['relationship'] ?? null,
            ModuleScope::current()['user_id']
        ]);

        return $this->apiResponse([
            'id' => $this->db->lastInsertId(),
            'message' => 'Contact created successfully'
        ], 201);
    }

    /**
     * Update contact
     * PUT /api/contacts/{id}
     */
    public function updateContact($id, $data) {
        $stmt = $this->db->prepare("
            UPDATE " . $this->table . "
            SET first_name = ?, last_name = ?, email = ?, phone = ?, 
                contact_type = ?, relationship = ?, notes = ?, updated_at = NOW()
            WHERE id = ?
        ");

        $stmt->execute([
            $data['first_name'] ?? null,
            $data['last_name'] ?? null,
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['contact_type'] ?? null,
            $data['relationship'] ?? null,
            $data['notes'] ?? null,
            $id
        ]);

        return $this->apiResponse(['message' => 'Contact updated successfully']);
    }

    /**
     * Delete contact
     * DELETE /api/contacts/{id}
     */
    public function deleteContact($id) {
        $stmt = $this->db->prepare("DELETE FROM " . $this->table . " WHERE id = ?");
        $stmt->execute([$id]);

        return $this->apiResponse(['message' => 'Contact deleted successfully']);
    }

    /**
     * Create contact group
     * POST /api/contact-groups
     */
    public function createGroup($data) {
        if (!isset($data['school_id'], $data['name'])) {
            return $this->apiError('Missing required fields: school_id, name', 400);
        }

        $stmt = $this->db->prepare("
            INSERT INTO " . $this->groups_table . "
            (school_id, name, description, group_type, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        ");

        $stmt->execute([
            $data['school_id'],
            $data['name'],
            $data['description'] ?? null,
            $data['group_type'] ?? 'custom',
            ModuleScope::current()['user_id']
        ]);

        return $this->apiResponse([
            'id' => $this->db->lastInsertId(),
            'message' => 'Group created successfully'
        ], 201);
    }

    /**
     * Get contact groups
     * GET /api/contact-groups?school_id=1
     */
    public function getGroups($school_id) {
        $stmt = $this->db->prepare("
            SELECT cg.*, COUNT(cgm.contact_id) as member_count
            FROM " . $this->groups_table . " cg
            LEFT JOIN " . $this->group_members_table . " cgm ON cg.id = cgm.group_id
            WHERE cg.school_id = ?
            GROUP BY cg.id
            ORDER BY cg.created_at DESC
        ");

        $stmt->execute([$school_id]);

        return $this->apiResponse([
            'groups' => $stmt->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    /**
     * Add contact to group
     * POST /api/contact-groups/{group_id}/contacts
     */
    public function addContactToGroup($group_id, $contact_id) {
        try {
            $stmt = $this->db->prepare("
                INSERT INTO " . $this->group_members_table . " (group_id, contact_id, added_at)
                VALUES (?, ?, NOW())
            ");
            $stmt->execute([$group_id, $contact_id]);

            return $this->apiResponse(['message' => 'Contact added to group']);
        } catch (PDOException $e) {
            if (strpos($e->getMessage(), 'Duplicate') !== false) {
                return $this->apiError('Contact already in group', 400);
            }
            throw $e;
        }
    }

    /**
     * Remove contact from group
     * DELETE /api/contact-groups/{group_id}/contacts/{contact_id}
     */
    public function removeContactFromGroup($group_id, $contact_id) {
        $stmt = $this->db->prepare("
            DELETE FROM " . $this->group_members_table . "
            WHERE group_id = ? AND contact_id = ?
        ");
        $stmt->execute([$group_id, $contact_id]);

        return $this->apiResponse(['message' => 'Contact removed from group']);
    }

    /**
     * Bulk import contacts from CSV
     * POST /api/contacts/import
     */
    public function importUpload($params) {
        $file = $_FILES['file'] ?? null;
        if (!$file || $file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) return $this->apiError('CSV upload required',400);
        if ($file['size'] > 1048576) return $this->apiError('CSV exceeds 1MB limit',413);
        $handle = fopen($file['tmp_name'], 'r');
        $header = fgetcsv($handle);
        if (!$header || !in_array('first_name',$header,true) || !in_array('phone',$header,true)) { fclose($handle); return $this->apiError('Required CSV columns missing',422); }
        $schoolColumn = array_search('school_id',$header,true);
        while (($row=fgetcsv($handle)) !== false) {
            if (count($row) !== count($header)) { fclose($handle); return $this->apiError('Invalid CSV row',422); }
            if ($schoolColumn !== false && (string)$row[$schoolColumn] !== (string)$params['school_id']) { fclose($handle); return $this->apiError('School access denied',403); }
        }
        fclose($handle);
        return $this->importContacts($params['school_id'],$file['tmp_name'],$params['group_id'] ?? null);
    }

    public function importContacts($school_id, $file_path, $group_id = null) {
        if (!file_exists($file_path)) {
            return $this->apiError('File not found', 404);
        }

        $imported = 0;
        $skipped = 0;
        $errors = [];

        try {
            $this->db->beginTransaction();

            if (($handle = fopen($file_path, 'r')) !== FALSE) {
                $header = fgetcsv($handle);
                $row_num = 2;

                while (($row = fgetcsv($handle)) !== FALSE) {
                    if (empty(array_filter($row))) continue;

                    try {
                        $data = array_combine($header, $row);

                        if (empty($data['first_name']) || empty($data['phone'])) {
                            $skipped++;
                            $errors[] = "Row $row_num: Missing first_name or phone";
                            continue;
                        }

                        $stmt = $this->db->prepare("
                            INSERT INTO contacts 
                            (school_id, first_name, last_name, email, phone, contact_type, created_by, created_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                        ");

                        $stmt->execute([
                            $school_id,
                            $data['first_name'],
                            $data['last_name'] ?? null,
                            $data['email'] ?? null,
                            $data['phone'],
                            $data['contact_type'] ?? 'parent',
                            ModuleScope::current()['user_id']
                        ]);

                        $contact_id = $this->db->lastInsertId();

                        if ($group_id) {
                            $group_stmt = $this->db->prepare("
                                INSERT INTO contact_group_members (group_id, contact_id, added_at)
                                VALUES (?, ?, NOW())
                            ");
                            $group_stmt->execute([$group_id, $contact_id]);
                        }

                        $imported++;
                    } catch (Throwable $e) {
                        $skipped++;
                        $errors[] = "Row $row_num: Invalid contact data";
                    }

                    $row_num++;
                }
                fclose($handle);
            }

            // Log import in the same transaction as its rows.
            $log_stmt = $this->db->prepare("
                INSERT INTO contact_import_logs 
                (school_id, filename, total_records, imported_count, skipped_count, error_count, errors, imported_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
            ");

            $log_stmt->execute([
                $school_id,
                basename($file_path),
                ($imported + $skipped),
                $imported,
                $skipped,
                count($errors),
                json_encode($errors),
                ModuleScope::current()['user_id']
            ]);

            $this->db->commit();
            return $this->apiResponse([
                'imported' => $imported,
                'skipped' => $skipped,
                'errors' => $errors,
                'message' => "Import completed: $imported imported, $skipped skipped"
            ]);
        } catch (Throwable $e) {
            $this->db->rollBack();
            return $this->apiError('Import failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Opt out contact from communications
     * POST /api/contacts/{id}/opt-out
     */
    public function optOutContact($id, $reason = null) {
        $stmt = $this->db->prepare("
            UPDATE contacts
            SET is_opted_out = TRUE, opted_out_at = NOW(), opted_out_reason = ?
            WHERE id = ?
        ");

        $stmt->execute([$reason, $id]);

        return $this->apiResponse(['message' => 'Contact opted out successfully']);
    }

    // Helper methods
    private function apiResponse($data, $status = 200) {
        http_response_code($status);
        return ['success'=>true,'message'=>'Success','data'=>$data];
    }

    private function apiError($message, $status = 400) {
        if ($this->db->inTransaction()) $this->db->rollBack();
        http_response_code($status);
        return ['success'=>false,'message'=>$status>=500?'Unable to complete this request':$message,'data'=>null];
    }
}
