<?php

require_once __DIR__ . '/../../api/services/JsonTextField.php';

$cases = [
    ['name' => 'null remains null', 'input' => null, 'stored' => null, 'output' => null],
    ['name' => 'blank remains null', 'input' => '', 'stored' => null, 'output' => null],
    ['name' => 'plain notes round trip', 'input' => 'Peanut allergy - synthetic', 'stored' => '"Peanut allergy - synthetic"', 'output' => 'Peanut allergy - synthetic'],
    ['name' => 'unicode notes round trip', 'input' => 'Crème brûlée / 测试', 'stored' => '"Crème brûlée / 测试"', 'output' => 'Crème brûlée / 测试'],
    ['name' => 'JSON-looking text stays text', 'input' => '{"allergy":"synthetic"}', 'stored' => '"{\\"allergy\\":\\"synthetic\\"}"', 'output' => '{"allergy":"synthetic"}'],
];

$checks = 0;
foreach ($cases as $case) {
    $stored = JsonTextField::encodeNullable($case['input']);
    if ($stored !== $case['stored']) throw new RuntimeException($case['name'] . ': unexpected storage value');
    if (JsonTextField::decodeText($stored) !== $case['output']) throw new RuntimeException($case['name'] . ': unexpected response value');
    $checks += 2;
}

$structured = ['notes' => 'Synthetic', 'severity' => 1];
$structuredStored = JsonTextField::encodeNullable($structured);
if ($structuredStored !== '{"notes":"Synthetic","severity":1}') throw new RuntimeException('Structured JSON encoding changed');
if (JsonTextField::decodeText($structuredStored) !== $structuredStored) throw new RuntimeException('Structured JSON was flattened');
$checks += 2;

$controller = file_get_contents(__DIR__ . '/../../api/controllers/StudentController.php');
foreach ([
    "JsonTextField::encodeNullable(\$data['medical_info'] ?? null)",
    "\$field === 'medical_info'",
    "array_map([\$this, 'normalizeMedicalInfoForResponse'], \$students)",
    "\$student = \$this->normalizeMedicalInfoForResponse(\$student)",
    "SELECT s.*, u.email, u.phone, c.name AS class_name",
    "LEFT JOIN users u ON u.id=s.user_id AND u.school_id=s.school_id",
] as $required) {
    if (!str_contains($controller, $required)) throw new RuntimeException('Student controller is missing contract hook: ' . $required);
    $checks++;
}

echo json_encode(['status' => 'PASS', 'checks' => $checks], JSON_PRETTY_PRINT) . PHP_EOL;
