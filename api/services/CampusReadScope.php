<?php
declare(strict_types=1);
require_once __DIR__.'/HealthPilot.php';

/** School and relationship conditions shared by list and detail queries. */
final class CampusReadScope
{
    public static function learner(array $actor, string $condition, bool $protectedHistory = false, array $conditionBindings = []): array
    {
        $user = (int)$actor['user_id'];
        // Only a server-verified staff guardian projection carries this narrower record.
        $record = isset($actor['family_record']) ? ' AND scope_parent.id='.(int)$actor['family_record'] : '';
        $association = match ($actor['role']) {
            'student' => ['scope_student.user_id=?', [$user]],
            'parent' => ["EXISTS (SELECT 1 FROM student_parents scope_link
                JOIN parents scope_parent ON scope_parent.id=scope_link.parent_id
                WHERE scope_link.student_id=scope_student.id
                AND scope_parent.school_id=scope_student.school_id AND scope_parent.status='active' AND scope_parent.user_id=?$record)", [$user]],
            default => ['1=0', []],
        };
        // Missing dates in tertiary schools require the same explicit grant as adult records.
        $age = $protectedHistory && $actor['role'] === 'parent' ? " AND (
            NOT EXISTS (SELECT 1 FROM schools scope_school WHERE scope_school.id=scope_student.school_id
                AND scope_school.school_type IN ('college','university'))
            OR scope_student.date_of_birth > DATE_SUB(CURRENT_DATE, INTERVAL 18 YEAR)
            OR EXISTS(SELECT 1 FROM learner_sharing g WHERE g.school_id=scope_student.school_id
                AND g.student_id=scope_student.id AND g.student_user=scope_student.user_id
                AND g.parent_user=$user AND g.granted=1)
        )" : '';
        return [
            "EXISTS (SELECT 1 FROM students scope_student
                WHERE scope_student.school_id=? AND scope_student.status='active'
                AND ({$condition}) AND {$association[0]}$age)",
            [(int)$actor['school_id'], ...$conditionBindings, ...$association[1]],
        ];
    }

    public static function assignment(array $actor): array {
        if (CampusReadScope::isFamily($actor)) {
            [$scope, $bindings] = CampusReadScope::learner($actor, 'scope_student.class_id=a.class_id');
            return [" AND a.status<>'draft' AND $scope", $bindings];
        }
        if ($actor['role'] === 'teacher') {
            return [" AND EXISTS (SELECT 1 FROM teachers owner_teacher WHERE owner_teacher.id=a.teacher_id
                AND owner_teacher.school_id=a.school_id AND owner_teacher.user_id=?
                AND EXISTS (SELECT 1 FROM classes active_class WHERE active_class.school_id=a.school_id
                    AND active_class.id=a.class_id AND active_class.status='active'
                    AND (active_class.class_teacher_id=owner_teacher.id OR EXISTS (
                        SELECT 1 FROM teacher_classes membership WHERE membership.class_id=a.class_id
                        AND membership.teacher_id=owner_teacher.id AND (membership.subject_id IS NULL OR membership.subject_id=a.subject_id)))) AND owner_teacher.status='active')",
                [(int)$actor['user_id']]];
        }
        return ['', []];
    }

    public static function teacherMarks(array $actor, string $recordAlias = 'g'): array
    {
        return [
            "EXISTS (SELECT 1 FROM teachers mark_teacher
                JOIN classes mark_class ON mark_class.school_id=mark_teacher.school_id
                JOIN teacher_subjects mark_subject ON mark_subject.teacher_id=mark_teacher.id
                LEFT JOIN teacher_classes mark_assignment ON mark_assignment.teacher_id=mark_teacher.id
                    AND mark_assignment.class_id=mark_class.id
                    AND (mark_assignment.subject_id IS NULL OR mark_assignment.subject_id=mark_subject.subject_id)
                WHERE mark_teacher.user_id=? AND mark_teacher.status='active'
                AND mark_class.school_id=$recordAlias.school_id AND mark_class.id=$recordAlias.class_id
                AND mark_subject.subject_id=$recordAlias.subject_id
                AND (mark_assignment.class_id IS NOT NULL OR mark_class.class_teacher_id=mark_teacher.id))",
            [(int)$actor['user_id']],
        ];
    }

    public static function isFamily(array $actor): bool
    {
        return in_array($actor['role'], ['student', 'parent'], true);
    }
}
