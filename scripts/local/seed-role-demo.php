<?php
declare(strict_types=1);

// This fixture is deliberately separate from Central Auth and hosted seed tools.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local'
    || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1'
    || getenv('DB_HOST') !== '127.0.0.1'
    || !preg_match('/\Aacademixy_local_demo[a-f0-9]{12}\z/', getenv('DB_NAME') ?: '')
    || !filter_var(getenv('DB_PORT'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1024, 'max_range' => 65535]])) {
    throw new RuntimeException('A fresh, isolated loopback role demo database is required.');
}

$password = getenv('ACADEMIXY_DEMO_PASSWORD');
if ($password === false || strlen($password) < 8 || strlen($password) > 72) {
    throw new RuntimeException('Set an 8–72 byte local-only demo password.');
}

require dirname(__DIR__, 2) . '/api/database/CanonicalMigrator.php';
$database = getenv('DB_NAME');
$dsn = 'mysql:host=127.0.0.1;port=' . getenv('DB_PORT') . ';charset=utf8mb4';
$options = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false];
$db = new PDO($dsn, getenv('DB_USERNAME'), getenv('DB_PASSWORD'), $options);
// CREATE without IF NOT EXISTS refuses a rerun before touching existing data.
$db->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$db->exec("USE `$database`");
$schema = CanonicalMigrator::apply($db);
$counts = [];
$insert = static function (string $table, array $fields) use ($db, &$counts): int {
    $columns = implode(',', array_map(static fn(string $column): string => "`$column`", array_keys($fields)));
    $params = implode(',', array_fill(0, count($fields), '?'));
    $db->prepare("INSERT INTO `$table` ($columns) VALUES ($params)")->execute(array_values($fields));
    $counts[$table] = ($counts[$table] ?? 0) + 1;
    return (int)$db->lastInsertId();
};
$code = static fn(string $value): string => substr(hash('sha256', $value), 0, 13);
$today = new DateTimeImmutable('today', new DateTimeZone('Africa/Johannesburg'));
$year = $today->format('Y');
$roles = ['owner', 'master', 'admin', 'developer', 'teacher', 'staff', 'driver', 'student', 'parent'];
$roleIds = $db->query('SELECT role_name,id FROM roles')->fetchAll(PDO::FETCH_KEY_PAIR);

$db->beginTransaction();
try {
    $schoolCode = $code('academy-qa-school');
    $school = $insert('schools', [
        'name' => 'Academixy QA School', 'code' => 'QA-SCHOOL', 'school_code' => $schoolCode,
        'school_type' => 'combined', 'email' => 'school@academy.test', 'subscription_tier' => 'legacy',
    ]);
    foreach ($roles as $role) {
        $emails[$role] = "$role@academy.test";
        $users[$role] = $insert('users', [
            'school_id' => $school, 'email' => $emails[$role], 'password' => password_hash($password, PASSWORD_DEFAULT),
            'first_name' => ucfirst($role), 'last_name' => 'Fixture', 'status' => 'active',
            'email_verified_at' => $today->format('Y-m-d H:i:s'), 'user_code' => $code("user-$role"),
        ]);
        $insert('user_roles', ['user_id' => $users[$role], 'role_id' => $roleIds[$role]]);
        $insert('user_school_access', [
            'user_id' => $users[$role], 'school_id' => $school, 'role_in_school' => $role, 'is_primary' => 1,
        ]);
    }

    $record = static fn(string $table, array $fields): int => $insert($table, ['school_id' => $school] + $fields);
    $parent = $record('parents', [
        'parent_code' => $code('parent'), 'user_id' => $users['parent'], 'email' => $emails['parent'],
        'first_name' => 'Parent', 'last_name' => 'Fixture',
    ]);
    $record('staff', [
        'staff_code' => $code('staff'), 'user_id' => $users['staff'], 'email' => $emails['staff'],
        'first_name' => 'Staff', 'last_name' => 'Fixture', 'position' => 'Campus coordinator',
    ]);
    $route = $record('transport_routes', ['route_name' => 'QA Loop', 'route_code' => $code('route')]);
    $vehicle = $record('transport_vehicles', [
        'route_id' => $route, 'vehicle_number' => 'QA Bus 01', 'capacity' => 30, 'vehicle_code' => $code('vehicle'),
    ]);
    $record('drivers', [
        'user_id' => $users['driver'], 'vehicle_id' => $vehicle, 'license_number' => 'QA-ONLY',
        'license_expiry_date' => $today->modify('+1 year')->format('Y-m-d'),
        'emergency_contact_name' => 'Fictional contact', 'emergency_contact_phone' => '0000000000',
    ]);

    foreach (['Literacy', 'Mathematics', 'Science', 'Technology'] as $index => $name) {
        $teacher = $record('teachers', [
            'teacher_code' => $code("teacher-$index"), 'employee_id' => "QA-T$index",
            'user_id' => $index === 0 ? $users['teacher'] : null,
            'email' => $index === 0 ? $emails['teacher'] : null,
            'first_name' => $name, 'last_name' => 'Fixture', 'specialization' => $name,
        ]);
        $class = $record('classes', [
            'class_code' => $code("class-$index"), 'name' => 'QA Class ' . ($index + 1),
            'grade' => (string)($index + 5), 'class_teacher_id' => $teacher, 'academic_year' => $year,
        ]);
        $subject = $record('subjects', [
            'subject_code' => $code("subject-$index"), 'code' => "QA-SUB-$index", 'name' => $name,
        ]);
        $insert('teacher_subjects', ['teacher_id' => $teacher, 'subject_id' => $subject]);
        $insert('teacher_classes', ['teacher_id' => $teacher, 'class_id' => $class, 'subject_id' => $subject]);
        foreach (['draft', 'published'] as $status) {
            $record('assignments', [
                'assignment_code' => $code("assignment-$index-$status"), 'class_id' => $class,
                'teacher_id' => $teacher, 'subject_id' => $subject, 'title' => "$name worksheet ($status)",
                'due_date' => $today->modify('+7 days')->format('Y-m-d'), 'academic_year' => $year,
                'total_marks' => 100, 'status' => $status,
            ]);
        }
        for ($i = 0; $i < 12; $i++) {
            $key = "$index-$i";
            $student = $record('students', [
                'student_code' => $code("student-$key"), 'student_id' => "QA-$key",
                'user_id' => $index === 0 && $i === 0 ? $users['student'] : null,
                'class_id' => $class, 'first_name' => "Learner $key", 'last_name' => 'Fixture',
                'grade' => (string)($index + 5), 'admission_date' => "$year-01-15",
            ]);
            if ($i === 0 && $index < 2) {
                $insert('student_parents', [
                    'student_id' => $student, 'parent_id' => $parent, 'relation' => 'guardian', 'is_primary' => 1,
                ]);
                $invoice = $record('invoices', [
                    'invoice_number' => "QA-DRAFT-$index", 'student_id' => $student, 'parent_id' => $parent,
                    'due_date' => $today->modify('+30 days')->format('Y-m-d'), 'subtotal' => '25.00',
                    'vat_rate' => '0.00', 'total_amount' => '25.00', 'balance' => '25.00',
                    'status' => 'draft', 'created_by' => $users['admin'],
                ]);
                $insert('invoice_items', [
                    'invoice_id' => $invoice, 'description' => 'Synthetic school supplies',
                    'unit_price' => '25.00', 'amount' => '25.00',
                ]);
            }
            if ($i < 3) {
                $insert('transport_assignments', [
                    'student_id' => $student, 'route_id' => $route, 'vehicle_id' => $vehicle,
                    'pickup_point' => 'QA stop ' . ($i + 1), 'start_date' => "$year-01-15",
                ]);
            }
            $record('grades', [
                'grade_code' => $code("grade-$key"), 'student_id' => $student, 'class_id' => $class,
                'subject_id' => $subject, 'marks_obtained' => 55 + 3 * $i, 'percentage' => 55 + 3 * $i,
                'graded_by' => $users['teacher'], 'academic_year' => $year,
            ]);
            for ($day = 1; $day <= 5; $day++) {
                $record('attendance', [
                    'attendance_code' => $code("attendance-$key-$day"), 'student_id' => $student, 'class_id' => $class,
                    'date' => $today->modify("-$day weekdays")->format('Y-m-d'),
                    'status' => ['present', 'absent', 'late'][($i + $day) % 3], 'marked_by' => $users['teacher'],
                ]);
            }
        }
    }
    foreach (['academic', 'sports', 'meeting'] as $type) {
        $record('events', [
            'event_code' => $code("event-$type"), 'title' => 'QA ' . ucfirst($type), 'event_type' => $type,
            'start_date' => $today->modify('+10 days')->format('Y-m-d'), 'created_by' => $users['admin'],
        ]);
    }
    foreach (['pending', 'under_review', 'interview_scheduled', 'accepted', 'rejected', 'waitlisted'] as $i => $status) {
        $record('admissions', [
            'admission_code' => $code("admission-$i"), 'application_number' => "QA-APPLICATION-$i",
            'first_name' => "Applicant $i", 'last_name' => 'Fixture', 'grade_applying' => '5',
            'academic_year' => $year, 'status' => $status,
        ]);
    }
    foreach (['Science', 'Reference', 'Fiction', 'History', 'Technology', 'Mathematics'] as $category) {
        $record('library_books', [
            'book_code' => $code("book-$category"), 'title' => "$category for QA",
            'category' => $category, 'total_copies' => 4, 'available_copies' => 4,
        ]);
    }
    foreach (['sms', 'email'] as $channel) {
        $record('message_templates', [
            'name' => 'QA ' . strtoupper($channel) . ' reminder', 'type' => $channel,
            'content' => 'Synthetic template for preview only.', 'is_active' => 0,
            'created_by' => $users['admin'],
        ]);
    }
    $db->commit();
} catch (Throwable $error) {
    $db->rollBack();
    throw $error;
}

echo json_encode([
    'school_code' => $schoolCode, 'migrations' => count($schema['migrations']),
    'accounts' => $emails, 'rows' => $counts,
], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT) . PHP_EOL;
