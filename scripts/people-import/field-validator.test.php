<?php
require __DIR__.'/../../api/services/PeopleImportFieldValidator.php';

function expectImportField(bool $condition,string $message): void {
    if(!$condition)throw new RuntimeException($message);
}

$valid=[
    'first_name'=>'Nokuthula','last_name'=>"D'Angelo-Smith",'phone'=>'+27 11 555 0100',
    'alternate_phone'=>'011 555 0101','parent_name'=>'Mpho and Kabelo Dlamini',
    'parent_phone'=>'+27 (11) 555-0102','emergency_contact_name'=>'Nomsa Dlamini',
    'emergency_contact_phone'=>'082 555 0103',
];
expectImportField(PeopleImportFieldValidator::validate($valid)===[],'Valid imported person fields were rejected');

foreach([
    ['first_name'=>'1'],['last_name'=>'X'],['phone'=>'abc'],['alternate_phone'=>'123'],
    ['parent_phone'=>'not-a-phone'],['emergency_contact_phone'=>'555'],
    ['parent_name'=>"Parent\x00Name"],['emergency_contact_name'=>"Name\x00"],
]as$invalid){
    expectImportField(PeopleImportFieldValidator::validate($invalid)!==[],'Invalid imported person field was accepted: '.json_encode($invalid));
}

expectImportField(PeopleImportFieldValidator::validate([])===[],'Optional blank imported person fields were rejected');
echo "people import field validation: PASS\n";
