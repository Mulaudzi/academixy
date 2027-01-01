<?php
declare(strict_types=1);

require_once __DIR__.'/ClassLearningAccess.php';
require_once __DIR__.'/CampusReadScope.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';

final class AcademicWorkspaceAccess
{
    private ClassLearningAccess $learning;
    private ?array $permissions = null;

    public function __construct(private PDO $db)
    {
        $this->learning = new ClassLearningAccess($db);
    }

    public function actor(): array
    {
        $actor = $this->learning->actor(false,true);
        if (!in_array($actor['role'], ['owner','admin','master','teacher','student','parent'], true)) {
            throw new DomainException('Academic workspace access denied',403);
        }
        if (isset($actor['school_role_test']) && !SchoolRoleTest::liveClassroomMode($actor)
            && !($actor['role']==='parent' && SchoolRoleTest::workspaceMode($actor))) {
            throw new DomainException('Academic test access is limited to the shared teacher and learner class',403);
        }
        if (!$this->allows($actor, 'classes.view')) {
            throw new DomainException('Academic workspace access denied',403);
        }
        return $actor;
    }

    public function allows(array $actor, string $permission): bool
    {
        // The hosted workspace permission snapshot also includes school governance restrictions.
        if (is_callable([RBACMiddleware::class,'workspacePermissions'])) {
            $this->permissions ??= RBACMiddleware::workspacePermissions($actor);
            return isset($this->permissions[$permission]);
        }
        $this->permissions ??= RBACMiddleware::schoolCustomPermissions($actor);
        return RBACMiddleware::allowsPermission($actor,$permission,$this->permissions);
    }

    public function requirePermission(array $actor, string $permission): void
    {
        if (!$this->allows($actor,$permission)) {
            throw new DomainException('This role does not have permission for that workspace action',403);
        }
    }

    public function classes(array $actor): array
    {
        if ($actor['role']!=='parent') return $this->learning->classes($actor);
        [$scope, $bindings] = CampusReadScope::learner($actor, 'scope_student.class_id=c.id');
        $query = $this->db->prepare("SELECT c.class_code,c.name,0 AS can_manage FROM classes c
            WHERE c.school_id=? AND c.status='active' AND c.class_code IS NOT NULL AND $scope ORDER BY c.name,c.id");
        $query->execute([$actor['school_id'], ...$bindings]);
        return $query->fetchAll(PDO::FETCH_ASSOC);
    }

    public function group(array $actor, mixed $classCode): array
    {
        $id = $this->learning->classId($actor,$classCode);
        if ($actor['role']==='parent') {
            if (!in_array($classCode, array_column($this->classes($actor), 'class_code'), true)) {
                throw new DomainException('Access denied',403);
            }
            return ['id'=>$id,'manage'=>false];
        }
        $role = $this->learning->access($actor,$id,$this->db->inTransaction());
        if (!$role) throw new DomainException('Access denied',403);
        return ['id'=>$id,'manage'=>$role==='facilitator'];
    }

    public function leader(array $actor): bool
    {
        return in_array($actor['role'], ['owner','admin','master'], true)
            && ($actor['school_access_level'] ?? 'view') !== 'view';
    }

    public function canManage(array $actor, array $group, ?int $subject): bool
    {
        if (!$group['manage']) return false;
        if ($this->leader($actor) || $subject===null) return true;
        return $this->assignedModule($actor,$group['id'],$subject);
    }

    public function assignedModule(array $actor, int $class, int $subject): bool
    {
        $q=$this->db->prepare("SELECT 1 FROM teachers t JOIN classes c ON c.school_id=t.school_id AND c.id=?
            WHERE t.school_id=? AND t.user_id=? AND t.status='active' AND (c.class_teacher_id=t.id
                OR EXISTS(SELECT 1 FROM teacher_classes tc WHERE tc.teacher_id=t.id AND tc.class_id=c.id
                    AND (tc.subject_id=? OR tc.subject_id IS NULL))
                OR EXISTS(SELECT 1 FROM timetables tt WHERE tt.school_id=t.school_id AND tt.teacher_id=t.id
                    AND tt.class_id=c.id AND tt.subject_id=?)) LIMIT 1");
        $q->execute([$class,$actor['school_id'],$actor['user_id'],$subject,$subject]);
        return (bool)$q->fetchColumn();
    }

    public function modules(array $actor, int $class): array
    {
        $assignmentVisibility = CampusReadScope::isFamily($actor) ? " AND a.status IN ('published','closed')" : '';
        $sql="SELECT s.id,s.subject_code,s.name,m.credits,m.nqf_level,m.study_period
            FROM subjects s LEFT JOIN academic_course_subjects m ON m.subject_id=s.id AND m.class_id=?
            WHERE s.school_id=? AND s.subject_code IS NOT NULL AND (
                m.class_id IS NOT NULL
                OR EXISTS(SELECT 1 FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id
                    WHERE tc.class_id=? AND tc.subject_id=s.id AND t.school_id=s.school_id)
                OR EXISTS(SELECT 1 FROM timetables t WHERE t.class_id=? AND t.subject_id=s.id AND t.school_id=s.school_id)
                OR EXISTS(SELECT 1 FROM assignments a WHERE a.class_id=? AND a.subject_id=s.id AND a.school_id=s.school_id$assignmentVisibility)
                OR EXISTS(SELECT 1 FROM exams e WHERE e.class_id=? AND e.subject_id=s.id AND e.school_id=s.school_id)
            ) ORDER BY s.name,s.id";
        $q=$this->db->prepare($sql);
        $q->execute([$class,$actor['school_id'],$class,$class,$class,$class]);
        $rows=$q->fetchAll(PDO::FETCH_ASSOC);
        return $actor['role']==='teacher'
            ? array_values(array_filter($rows, fn(array $row): bool => $this->assignedModule($actor,$class,(int)$row['id'])))
            : $rows;
    }

    public function subject(array $actor, int $class, mixed $code): ?int
    {
        if ($code===null || $code==='') return null;
        foreach ($this->modules($actor,$class) as $module) {
            if ($code===$module['subject_code']) return (int)$module['id'];
        }
        throw new DomainException('Access denied',403);
    }

    public function student(array $actor, int $class): int
    {
        if ($actor['role']!=='student') throw new DomainException('Learner access required',403);
        $q=$this->db->prepare("SELECT id FROM students WHERE school_id=? AND user_id=? AND class_id=? AND status='active' LIMIT 2");
        $q->execute([$actor['school_id'],$actor['user_id'],$class]);
        $ids=$q->fetchAll(PDO::FETCH_COLUMN);
        if (count($ids)!==1) throw new DomainException('A unique active enrolment is required',403);
        return (int)$ids[0];
    }
}
