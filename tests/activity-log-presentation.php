<?php
require __DIR__.'/../api/services/ActivityLogPresentation.php';

$cases = [
    [['action'=>'staff.created','entity_type'=>'staff','entity_id'=>11], 'Created staff member', 'Staff member #11'],
    [['action'=>'student_create','details'=>'Created student: STU001'], 'Created student', 'Created student: STU001'],
    [['action'=>null,'action_type'=>'login_success','old_values'=>'{"details":"User logged in"}'], 'Signed in', 'User logged in'],
    [['action'=>null,'action_type'=>null], 'Action not recorded', 'Not recorded'],
    [['action'=>'driver_incident.created','entity_type'=>'driver_incident','entity_id'=>1], 'Created driver incident', 'Driver incident #1'],
];
foreach ($cases as [$input, $action, $record]) {
    $result = presentActivityLog($input);
    if ($result['action_display'] !== $action || $result['record_display'] !== $record || isset($result['old_values'])) {
        fwrite(STDERR, 'Unexpected activity presentation: '.json_encode($result).PHP_EOL);
        exit(1);
    }
}
echo "Activity log presentation checks passed.\n";
