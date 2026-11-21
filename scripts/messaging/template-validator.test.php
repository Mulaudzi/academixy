<?php

require_once __DIR__ . '/../../api/services/MessageTemplateValidator.php';

$valid = MessageTemplateValidator::validate([
    'name' => 'Attendance reminder',
    'type' => 'email',
    'category' => 'Attendance',
    'subject' => 'Attendance update for {student_name}',
    'content' => 'Hello {parent_name}, please review the update on {date}.',
    'status' => 'active',
]);
if (isset($valid['error']) || $valid['category'] !== 'Attendance' || $valid['variables'] !== ['student_name','parent_name','date']) {
    throw new RuntimeException('Valid categorized template was not normalized');
}

foreach ([
    [['name'=>'Test','type'=>'sms','category'=>'Unknown','content'=>'Hello'], 'category'],
    [['name'=>'Test','type'=>'sms','category'=>'General','content'=>'Hello {student-name}'], 'placeholder'],
    [['name'=>['not text'],'type'=>'sms','category'=>'General','content'=>'Hello'], 'must be text'],
] as [$candidate,$expected]) {
    $result = MessageTemplateValidator::validate($candidate);
    if (!isset($result['error']) || !str_contains(strtolower($result['error']), strtolower($expected))) {
        throw new RuntimeException("Expected template validation error containing {$expected}");
    }
}

echo "message template validation: PASS\n";
