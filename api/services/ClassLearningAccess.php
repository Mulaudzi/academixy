<?php
declare(strict_types=1);

require_once __DIR__.'/../middleware/AuthMiddleware.php';

final class ClassLearningAccess {
    public function __construct(private PDO $db) {}

    public function actor(bool $allowTestRoleRead = false, bool $allowTestWorkspace = false): array {
        $actor = AuthMiddleware::authenticate();
        $testAllowed = $allowTestRoleRead || ($allowTestWorkspace && SchoolRoleTest::workspaceMode($actor));
        if ((isset($actor['school_role_test']) && !$testAllowed) || isset($actor['impersonated_by']) || isset($actor['impersonation'])) {
            throw new DomainException('Use your own school account', 403);
        }
        return $actor;
    }

    public function access(array $actor, int $classId, bool $lock = false): ?string {
        $school = (int)$actor['school_id'];
        $user = (int)$actor['user_id'];
        $current = AuthMiddleware::actorSchoolAuthority($actor, $lock);
        if (!$current || $current['role'] !== $actor['role']) return null;
        if (isset($actor['school_role_test']) && SchoolRoleTest::liveClassroomClass($actor) !== $classId) return null;
        $tail = $lock ? ' FOR UPDATE' : '';
        if (in_array($current['role'], ['owner','master','admin'], true)) {
            $sql = "SELECT c.id FROM classes c WHERE c.id=? AND c.school_id=? AND c.status='active'";
            $args = [$classId, $school];
            $role = 'facilitator';
        } elseif ($current['role'] === 'teacher') {
            $sql = "SELECT c.id FROM classes c JOIN teachers t ON t.school_id=c.school_id
                LEFT JOIN teacher_classes tc ON tc.teacher_id=t.id AND tc.class_id=c.id
                WHERE c.id=? AND c.school_id=? AND c.status='active' AND t.user_id=? AND t.status='active'
                    AND (t.id=c.class_teacher_id OR tc.class_id IS NOT NULL)";
            $args = [$classId, $school, $user];
            $role = 'facilitator';
        } elseif ($current['role'] === 'student') {
            $sql = "SELECT c.id FROM classes c JOIN students s ON s.class_id=c.id AND s.school_id=c.school_id
                WHERE c.id=? AND c.school_id=? AND c.status='active' AND s.user_id=? AND s.status='active'";
            $args = [$classId, $school, $user];
            $role = 'learner';
        } else {
            return null;
        }
        $query = $this->db->prepare($sql.$tail);
        $query->execute($args);
        if (!$query->fetchColumn()) return null;
        return $role === 'facilitator' && $current['access_level'] !== 'view' ? 'facilitator' : 'learner';
    }

    public function classes(array $actor): array {
        $params = [$actor['school_id']];
        $scope = '';
        if (isset($actor['school_role_test'])) {
            $class = SchoolRoleTest::liveClassroomClass($actor);
            if ($class === null) return [];
            $params[] = $class;
            $scope = ' AND id=?';
        }
        $query = $this->db->prepare('SELECT id,class_code,name FROM classes WHERE school_id=? AND class_code IS NOT NULL'.$scope.' ORDER BY name,id');
        $query->execute($params);
        $classes = [];
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $class) {
            if ($role = $this->access($actor, (int)$class['id'])) {
                $classes[] = ['class_code'=>$class['class_code'],'name'=>$class['name'],'can_manage'=>$role === 'facilitator'];
            }
        }
        return $classes;
    }

    public function classId(array $actor, mixed $code): int {
        if (!is_string($code) || !preg_match('/\A[A-Za-z0-9]{13}\z/', $code)) throw new DomainException('Class not found', 404);
        $query = $this->db->prepare('SELECT id FROM classes WHERE school_id=? AND BINARY class_code=?');
        $query->execute([$actor['school_id'], $code]);
        $id = (int)$query->fetchColumn();
        if (!$id) throw new DomainException('Access denied', 403);
        return $id;
    }
}
