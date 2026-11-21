<?php
require __DIR__.'/../../api/services/SchoolSettingsValidator.php';

function expect(bool $condition,string $message): void {if(!$condition)throw new RuntimeException($message);}

$valid=['email'=>'office@example.edu','phone'=>'+27 11 555 0100','website'=>'https://example.edu','logo'=>'https://example.edu/logo.png','year_founded'=>'1994','student_count'=>'301-500','registration_number'=>'EMIS-123'];
expect(SchoolSettingsValidator::validate($valid)===[],'Valid school settings were rejected');
expect($valid['year_founded']===1994,'Founding year was not normalized');

foreach([
    ['email'=>'bad'],['phone'=>'123'],['website'=>'javascript:alert(1)'],['logo'=>'file:///tmp/logo.png'],
    ['year_founded'=>'1599'],['year_founded'=>(string)((int)date('Y')+1)],['student_count'=>'about 500'],
]as$case){expect(SchoolSettingsValidator::validate($case)!==[],'Invalid school setting was accepted: '.json_encode($case));}

$long=['registration_number'=>str_repeat('x',101)];expect(isset(SchoolSettingsValidator::validate($long)['registration_number']),'Overlong registration number was accepted');
echo "school settings validator: PASS\n";
