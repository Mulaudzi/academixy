<?php
require __DIR__.'/../../api/services/RegistrationValidator.php';

function expect(bool $condition,string $message): void { if(!$condition) throw new RuntimeException($message); }

$valid=[
    'email'=>'admin@example.edu','password'=>'correct-horse-battery-42','first_name'=>'Nomsa','last_name'=>'Dlamini',
    'phone'=>'+27 11 555 0100','subscription_tier'=>'prestige','school_name'=>'Example Academy',
    'school_type'=>'combined','province'=>'Gauteng','city'=>'Johannesburg','address'=>'1 Example Road','school_phone'=>'+27 11 555 0101','principal_name'=>'Nomsa Dlamini','student_count'=>'301-500',
    'school_email'=>'info@example.edu','school_registration'=>'  EDU / GP-1998  ','website'=>'https://example.edu','year_founded'=>1998,
];
expect(RegistrationValidator::validate($valid)===[],'Valid registration was rejected');

$minimumPassword=$valid;$minimumPassword['password']='School18';
expect(!isset(RegistrationValidator::validate($minimumPassword)['password']),'Eight-character password was rejected');
$shortPassword=$valid;$shortPassword['password']='School1';
expect(isset(RegistrationValidator::validate($shortPassword)['password']),'Seven-character password was accepted');

$normalized=RegistrationValidator::normalize([
    'email'=>'  Admin@Example.EDU  ','first_name'=>'  Nomsa  ','school_registration'=>'  EDU-42  ','password'=>'  keep surrounding spaces  ',
]);
expect($normalized['email']==='admin@example.edu','Registration email was not normalized');
expect($normalized['first_name']==='Nomsa','Registration name was not normalized');
expect($normalized['school_registration']==='EDU-42','Registration number was not normalized');
expect($normalized['password']==='  keep surrounding spaces  ','Password whitespace was changed');

$blankRegistration=$valid;$blankRegistration['school_registration']='   ';
expect(!isset(RegistrationValidator::validate($blankRegistration)['school_registration']),'Blank optional registration number was rejected');
$invalidRegistration=$valid;$invalidRegistration['school_registration']="A\x00B";
expect(isset(RegistrationValidator::validate($invalidRegistration)['school_registration']),'Control characters in registration number were accepted');
$trailingControl=$valid;$trailingControl['school_registration']="AB\x00";$trailingControl=RegistrationValidator::normalize($trailingControl);
expect(isset(RegistrationValidator::validate($trailingControl)['school_registration']),'Trailing control character in registration number was silently trimmed');
$shortRegistration=$valid;$shortRegistration['school_registration']='A';
expect(isset(RegistrationValidator::validate($shortRegistration)['school_registration']),'Implausibly short registration number was accepted');

foreach(['primary','high_school','combined','college','university'] as $type){
    $candidate=$valid;$candidate['school_type']=$type;
    expect(!isset(RegistrationValidator::validate($candidate)['school_type']),"$type should be accepted");
}

$invalid=$valid;
$invalid['school_type']='training_centre';
$invalid['email']='not-an-email';
$invalid['phone']='abc';
$invalid['website']='javascript:alert(1)';
$invalid['year_founded']=1599;
$invalid['student_count']='a lot';
$invalid['province']='Imaginary Province';
$errors=RegistrationValidator::validate($invalid);
foreach(['school_type','email','phone','website','year_founded','student_count','province'] as $field) expect(isset($errors[$field]),"Missing validation error for $field");

$legacyProvince=$valid;$legacyProvince['subscription_tier']='legacy';$legacyProvince['organization_name']='Example Group';$legacyProvince['number_of_schools']=2;$legacyProvince['group_email']='group@example.edu';$legacyProvince['group_phone']='+27 11 555 0102';$legacyProvince['group_address']='2 Example Road';$legacyProvince['group_city']='Johannesburg';$legacyProvince['group_province']='Imaginary Province';
expect(isset(RegistrationValidator::validate($legacyProvince)['group_province']),'Invented group province was accepted');

$missing=$valid;
foreach(['city','address','school_phone'] as $field) unset($missing[$field]);
$errors=RegistrationValidator::validate($missing);
foreach(['city','address','school_phone'] as $field) expect(isset($errors[$field]),"Missing required-field error for $field");

$weak=$valid;$weak['password']='letters-only-password';$weak['first_name']='N';$weak['email']=str_repeat('a',245).'@example.edu';
$errors=RegistrationValidator::validate($weak);
foreach(['password','first_name','email'] as $field) expect(isset($errors[$field]),"Missing bounded validation error for $field");

$legacy=$valid;$legacy['subscription_tier']='legacy';
$errors=RegistrationValidator::validate($legacy);
expect(isset($errors['organization_name'],$errors['number_of_schools']),'Legacy registration requirements were not enforced');

echo "registration validation: PASS\n";
