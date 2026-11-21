<?php
if(PHP_SAPI!=='cli'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require dirname(__DIR__,2).'/api/config/db.php';$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint')exit(1);
$core=json_decode(file_get_contents('/runtime/security-fixtures.json'),true);
$accounts=json_decode(file_get_contents('/runtime/test-accounts.json'),true);$admin=array_values(array_filter($accounts,fn($a)=>$a['role']==='admin'))[0];
$q=$db->prepare('SELECT id FROM users WHERE email=?');$q->execute([$admin['email']]);$own=$q->fetchColumn();$ids=[];
foreach(['own'=>[1,$own],'foreign'=>[$core['school2'],$core['otherAdmin']['id']]] as $key=>[$school,$user]) {
    $name='Checkpoint integrity '.$key;
    $q=$db->prepare('SELECT id FROM email_templates WHERE school_id=? AND name=?');$q->execute([$school,$name]);$template=$q->fetchColumn();
    if(!$template){$db->prepare('INSERT INTO email_templates(school_id,name,body,created_by) VALUES(?,?,?,?)')->execute([$school,$name,'Synthetic only',$user]);$template=$db->lastInsertId();}
    $q=$db->prepare("SELECT id FROM payroll_periods WHERE school_id=? AND name=? AND start_date='2099-01-01'");$q->execute([$school,$name]);$period=$q->fetchColumn();
    if(!$period){$db->prepare("INSERT INTO payroll_periods(school_id,name,start_date,end_date,pay_date) VALUES(?,?,'2099-01-01','2099-01-31','2099-02-01')")->execute([$school,$name]);$period=$db->lastInsertId();}
    $q=$db->prepare('SELECT id FROM payroll_records WHERE school_id=? AND period_id=? AND employee_id=?');$q->execute([$school,$period,$user]);$record=$q->fetchColumn();
    if(!$record){$db->prepare("INSERT INTO payroll_records(school_id,period_id,employee_id,employee_type,gross_pay,net_pay,pay_date,payroll_code) VALUES(?,?,?,'admin',100,100,'2099-02-01',?)")->execute([$school,$period,$user,substr(bin2hex(random_bytes(7)),0,13)]);$record=$db->lastInsertId();}
    $ids[$key]=['school'=>(int)$school,'user'=>(int)$user,'template'=>(int)$template,'period'=>(int)$period,'payroll'=>(int)$record];
}
file_put_contents('/runtime/checkpoint2-module-fixtures.json',json_encode($ids,JSON_PRETTY_PRINT));echo "Synthetic email-template and payroll authorization fixtures ready; no processing or delivery.\n";
