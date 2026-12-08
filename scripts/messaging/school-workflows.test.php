<?php
declare(strict_types=1);

if (!isset($db) || !$db instanceof PDO || $db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_schoolauthority'
    || getenv('ACADEMIXY_TEST_SCHOOL_WORKFLOWS') !== '1') throw new RuntimeException('Synthetic workflow database required');

putenv('DB_HOST=127.0.0.1');
putenv('DB_PORT='.getenv('ACADEMIXY_AUTHORITY_TEST_PORT'));
putenv('DB_NAME=academixy_local_schoolauthority');
putenv('DB_USERNAME=root');
putenv('DB_PASSWORD='.getenv('MYSQL_PWD'));
putenv('JWT_SECRET='.bin2hex(random_bytes(32)));
putenv('MESSAGING_MODULE_ENABLED=false');
if (is_file(__DIR__.'/../../api/config/environment.path')) throw new RuntimeException('Unexpected environment pointer');
$missingConfig = getenv('ACADEMIXY_AUTHORITY_TEST_PRIVATE').'/no-workflow-config';
if (file_exists($missingConfig)) throw new RuntimeException('Unexpected fixture configuration file');
putenv('APP_ENV=workflow-fixture');
putenv('ACADEMIXY_ENV_FILE='.$missingConfig);
require_once __DIR__.'/../../api/controllers/CommunicationController.php';
require_once __DIR__.'/../../api/controllers/OpportunityController.php';
putenv('APP_ENV=local');

function getallheaders(): array { return ['Authorization'=>'Bearer '.$GLOBALS['workflow_fixture_token']]; }

$schools = [];
$accounts = [];
foreach ([1=>'admin',2=>'admin',3=>'student'] as $index=>$role) {
    if ($index !== 3) {
        $db->prepare("INSERT INTO schools(name,code,school_code,status,subscription_tier) VALUES(?,?,?,'active','essential')")
            ->execute(["Fixture $index","WFX$index", "Workflow0000$index"]);
        $schools[$index]=(int)$db->lastInsertId();
    }
    $school = $schools[$index === 3 ? 1 : $index];
    $email = "workflow-$index@example.invalid";
    $db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status,email_verified_at,user_code)
        VALUES(?,'fixture','Synthetic','Workflow',?,'active',NOW(),?)")->execute([$email,$school,"WorkflowU000$index"]);
    $id = (int)$db->lastInsertId();
    $db->prepare("INSERT INTO user_roles(user_id,role_id,user_role_code)
        SELECT ?,id,? FROM roles WHERE role_name=?")->execute([$id,"WorkflowR000$index",$role]);
    $accounts[$index]=AuthMiddleware::generateToken($id,$email,$role,$school);
}

$checks = 0;
$check = static function (bool $ok, string $message) use (&$checks): void {
    if (!$ok) throw new RuntimeException($message);
    ++$checks;
};
$GLOBALS['workflow_fixture_token']=$accounts[1];
$messages = new CommunicationController();
$opportunities = new OpportunityController();
$state = $messages->deliveryStatus()['data'];
$check($state['mode']==='draft_only' && $state['channels']===['sms'=>false,'email'=>false], 'delivery gates must remain closed');
$check(in_array(['name'=>'student_name','token'=>'{student_name}'],$messages->placeholderCatalog()['data'],true),'missing placeholder');
$template = ['name'=>'Fixture SMS','type'=>'sms','category'=>'General','content'=>'Hi {student_name}'];
$id = $messages->createTemplate($template)['data']['id'];
$check((int)$id>0, 'template creation failed');
$check($messages->updateTemplate($id,array_replace($template,['content'=>'Hello {student_name}']))['success'],'template update failed');
$check($messages->getTemplates()['data'][0]['body']==='Hello {student_name}', 'template update not visible');
$check($messages->getRecipientOptions()['data']['recipients']===[], 'unexpected contacts in composer fixture');
$check($messages->getSmsLogs(['limit'=>100])['data']===[] && $messages->getEmailLogs(['limit'=>100])['data']===[], 'log list failed');

$draft = ['title'=>'Fixture competition','category'=>'competition','description'=>'Synthetic opportunity','audience_roles'=>['student']];
$item = $opportunities->store($draft)['data'];
$check($item['status']==='draft','opportunity draft not created');
$GLOBALS['workflow_fixture_token']=$accounts[3];
$check($opportunities->index()['data']===[],'student can see draft');
$GLOBALS['workflow_fixture_token']=$accounts[2];
$check($opportunities->index()['data']===[] && $messages->getTemplates()['data']===[],'cross-school listing');
$check($opportunities->update($item['id'],['status'=>'published'])['success']===false,'cross-school edit');
$GLOBALS['workflow_fixture_token']=$accounts[1];
$check($opportunities->update($item['id'],['status'=>'published'])['data']['status']==='published','opportunity publishing failed');
$GLOBALS['workflow_fixture_token']=$accounts[3];
$check($opportunities->index()['data'][0]['id']===$item['id'],'published opportunity not visible to audience');
$GLOBALS['workflow_fixture_token']=$accounts[1];
$check($opportunities->destroy($item['id'])['success'] && $messages->deleteTemplate($id)['success'],'archive or delete failed');
$GLOBALS['workflow_fixture_token']=$accounts[3];
$check($opportunities->index()['data']===[],'archived opportunity visible');
$GLOBALS['workflow_fixture_token']=$accounts[1];
$db->exec('ALTER TABLE message_templates ADD COLUMN template_code VARCHAR(13) NOT NULL UNIQUE');
$legacy = new CommunicationController();
$legacy->createTemplate($template);
$check(strlen($legacy->getTemplates()['data'][0]['entity_code']??'')===13,'legacy template code not preserved');
require_once __DIR__.'/../release/academixy-school-demo-seed.php';
$db->exec("UPDATE users SET identity_issuer='https://auth.ieosuia.com',
    identity_subject='11111111-1111-4111-8111-111111111111' WHERE email='workflow-1@example.invalid'");
$seeded=seedAcademixySchool($db,'workflow-1@example.invalid','Workflow00001');
$check($seeded['inserted']===['subjects'=>2,'teachers'=>2,'classes'=>2,'students'=>6,'attendance'=>6,'opportunities'=>1,'message_templates'=>2],
    'seed did not produce expected counts');
$check(seedAcademixySchool($db,'workflow-1@example.invalid','Workflow00001')['inserted']===[],'seed replay duplicated rows');
$expanded=seedAcademixySchool($db,'workflow-1@example.invalid','Workflow00001',true)['inserted'];
$check(($expanded['students']??0)===42 && ($expanded['grades']??0)===48
    && ($expanded['attendance']??0)===234 && ($expanded['invoices']??0)===4
    && ($expanded['admissions']??0)===6 && ($expanded['student_parents']??0)===12,
    'expanded demo records missing');
$check(seedAcademixySchool($db,'workflow-1@example.invalid','Workflow00001',true)['inserted']===[],
    'expanded seed replay duplicated rows');
$check((int)$db->query('SELECT COUNT(*) FROM students WHERE school_id='.$schools[2])->fetchColumn()===0,
    'demo seed changed the other school');
try {
    seedAcademixySchool($db,'workflow-1@example.invalid','Workflow00002');
    throw new LogicException('seed crossed school boundary');
} catch (RuntimeException $error) {
    $check($error->getMessage()==='school_admin_binding_unverified','wrong seed refusal');
}
return ['passed'=>$checks,'synthetic_only'=>true];
