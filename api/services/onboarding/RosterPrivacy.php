<?php
declare(strict_types=1);

/** Call only from an approved data-rights or offboarding workflow in private infrastructure. */
final class RosterPrivacy
{
    public function __construct(private PDO $db, private int $school, private int $actor) {}

    public function deleteLearnerRecord(int $learner, string $case): int
    {
        return $this->minimize($case,$learner);
    }

    public function purgeSchoolData(string $case): int
    {
        return $this->minimize($case,null);
    }

    private function minimize(string $case, ?int $learner): int
    {
        if ($this->school < 1 || $this->actor < 1 || ($learner !== null && $learner < 1)
            || !preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D',$case)) {
            throw new InvalidArgumentException('An approved privacy case and exact school scope are required.');
        }
        $this->db->beginTransaction();
        try {
            if (!$this->query('SELECT id FROM schools WHERE id=? FOR UPDATE',[$this->school])->fetchColumn()) {
                throw new DomainException('The selected school does not exist.',404);
            }
            $bindings = [$this->school];
            $exact = '';
            if ($learner !== null) {
                $exact = ' AND entity_id=?';
                $bindings[] = $learner;
            }
            $learners = $this->query('SELECT DISTINCT entity_id FROM roster_learner_identities WHERE school_id=?'.$exact,$bindings)
                ->fetchAll(PDO::FETCH_COLUMN);
            if ($learner !== null && !$learners) throw new DomainException('An imported learner with that ID was not found in this school.',404);
            foreach ($learners as $id) {
                $this->query("UPDATE students SET first_name='Removed', last_name='Learner', middle_name=NULL,
                    date_of_birth=NULL, gender=NULL, id_number=NULL, nationality=NULL, home_language=NULL,
                    address=NULL, city=NULL, postal_code=NULL, medical_info=NULL, emergency_contact=NULL, emergency_phone=NULL,
                    previous_school=NULL, photo=NULL, custom_fields=NULL, status='inactive', user_id=NULL
                    WHERE id=? AND school_id=?",[$id,$this->school]);
                $this->query('DELETE FROM student_parents WHERE student_id=?',[$id]);
                foreach (['identities','private'] as $part) {
                    $this->query("DELETE FROM roster_learner_$part WHERE school_id=? AND entity_id=?",[$this->school,$id]);
                }
            }
            $parents = [];
            if ($learner === null) {
                $parents = $this->query('SELECT DISTINCT entity_id FROM roster_guardian_identities WHERE school_id=?',[$this->school])
                    ->fetchAll(PDO::FETCH_COLUMN);
                foreach ($parents as $id) {
                    $this->query("UPDATE parents SET first_name='Removed',last_name='Guardian',email=NULL,phone=NULL,
                        alternate_phone=NULL,id_number=NULL,occupation=NULL,employer=NULL,work_phone=NULL,
                        address=NULL,city=NULL,postal_code=NULL,photo=NULL,status='inactive',user_id=NULL
                        WHERE school_id=? AND id=?",[$this->school,$id]);
                    $this->query('DELETE FROM student_parents WHERE parent_id=?',[$id]);
                }
                foreach (['roster_guardian_private','roster_guardian_identities','roster_class_identities'] as $table) {
                    $this->query("DELETE FROM $table WHERE school_id=?",[$this->school]);
                }
            }
            // Invalidate pending previews immediately so no reviewed job can restore these details.
            $this->query("DELETE FROM roster_import_jobs WHERE school_id=? AND state='preview'",[$this->school]);
            $count = count($learners) + count($parents);
            $action = $learner === null ? 'privacy.roster_minimized' : 'privacy.learner_minimized';
            $this->query('INSERT INTO roster_audit_events(school_id,actor_id,action,record_count,case_reference) VALUES(?,?,?,?,?)',
                [$this->school,$this->actor,$action,$count,$case]);
            $this->db->commit();
            return $count;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    private function query(string $sql, array $values): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($values);
        return $statement;
    }
}
