<?php
require __DIR__.'/../../api/services/SchoolSettingsValidator.php';

function expect(bool $condition,string $message): void {if(!$condition)throw new RuntimeException($message);}

$valid=['email'=>'office@example.edu','phone'=>'+27 11 555 0100','website'=>'https://example.edu','logo'=>'https://example.edu/logo.png','year_founded'=>'1994','student_count'=>'301-500','registration_number'=>'EMIS-123'];
expect(SchoolSettingsValidator::validate($valid)===[],'Valid school settings were rejected');
expect($valid['year_founded']===1994,'Founding year was not normalized');

$normalized=['email'=>'  Office@Example.EDU  ','name'=>'  Example Academy  ','registration_number'=>'  EMIS-123  '];
expect(SchoolSettingsValidator::validate($normalized)===[],'Normalizable school settings were rejected');
expect($normalized['email']==='office@example.edu','School email was not normalized');
expect($normalized['name']==='Example Academy','School name was not normalized');
expect($normalized['registration_number']==='EMIS-123','School registration number was not normalized');

foreach([
    ['email'=>'bad'],['phone'=>'123'],['website'=>'javascript:alert(1)'],['logo'=>'file:///tmp/logo.png'],
    ['year_founded'=>'1599'],['year_founded'=>(string)((int)date('Y')+1)],['student_count'=>'about 500'],
]as$case){expect(SchoolSettingsValidator::validate($case)!==[],'Invalid school setting was accepted: '.json_encode($case));}

$long=['registration_number'=>str_repeat('x',101)];expect(isset(SchoolSettingsValidator::validate($long)['registration_number']),'Overlong registration number was accepted');
$unsafe=['registration_number'=>"A\x00B"];expect(isset(SchoolSettingsValidator::validate($unsafe)['registration_number']),'Control characters in registration number were accepted');
$trailingControl=['registration_number'=>"AB\x00"];expect(isset(SchoolSettingsValidator::validate($trailingControl)['registration_number']),'Trailing control character in registration number was silently trimmed');
$short=['registration_number'=>'A'];expect(isset(SchoolSettingsValidator::validate($short)['registration_number']),'Implausibly short registration number was accepted');
echo "school settings validator: PASS\n";
