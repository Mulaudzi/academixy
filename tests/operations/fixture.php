<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') exit(1);
require_once __DIR__.'/../../api/services/SchoolOrganisation.php';
require_once __DIR__.'/../../api/services/SchoolAuditAccess.php';

function getDB(): PDO { return $GLOBALS['fixture']; }
final class AuthMiddleware {
    public static function activeDirectory(int $school,array $roles,?array $ids=null): array {
        return array_filter(getDB()->query("SELECT * FROM users WHERE status='active'")->fetchAll(PDO::FETCH_ASSOC),
            fn($u)=>$u['school_id']===$school && in_array($u['role'],$roles,true) && (!$ids || in_array($u['id'],$ids,true)));
    }
    public static function schoolAuthority(int $id,int $school,bool $lock=false,bool $respect=true): ?array {
        $stmt=getDB()->prepare("SELECT role,access_level FROM users WHERE id=? AND school_id=? AND status='active'");
        $stmt->execute([$id,$school]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }
}
function fixture(): PDO {
    $db=$GLOBALS['fixture']=new PDO('sqlite::memory:');
    $db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
    $db->exec("CREATE TABLE users (id INT PRIMARY KEY,first_name TEXT,last_name TEXT,school_id INT,role TEXT,status TEXT,access_level TEXT);
        CREATE TABLE system_settings (school_id INT, setting_key TEXT, setting_value TEXT);
        CREATE TABLE user_school_access (user_id INT,school_id INT,access_expires_at TEXT)");
    foreach ([1=>'owner',2=>'admin',3=>'teacher',4=>'staff',5=>'driver',6=>'master',7=>'parent',8=>'student',9=>'teacher',10=>'staff',11=>'teacher',12=>'owner'] as $id=>$role) {
        $db->prepare("INSERT INTO users VALUES (?,'Synthetic',?,?,?,'active',?)")->execute([$id,'Person '.$id,$id===9?2:1,$role,$id===10?'view':'full']);
    }
    foreach (glob(__DIR__.'/../../api/database/migrations/2027010[6-9]_*.php') as $path) {
        $migration=require $path;
        $migration($db);
        $migration($db);
    }
    $positions=require __DIR__.'/../../api/database/migrations/20270118_position_permissions.php';
    $positions($db);
    $positions($db);
    return $db;
}
function ops(int $id,array $overrides=[]): SchoolOperations {
    $member=AuthMiddleware::schoolAuthority($id,1);
    return new SchoolOperations(getDB(),$overrides+['user_id'=>$id,'school_id'=>1,'role'=>$member['role']??'teacher','school_access_level'=>$member['access_level']??'full']);
}
function check(bool $result,string $label): void {
    if (!$result) throw new LogicException('Failed: '.$label);
    echo "PASS $label\n";
}
function denied(callable $fn,string $label,int $status=403): void {
    try { $fn(); } catch (DomainException $e) {
        check($e->getCode()===$status,$label.' ('.$e->getCode().')');
        return;
    }
    throw new LogicException('Expected denial: '.$label);
}
function change(int $actor,string $action,array $data): void {
    $db=getDB();
    $db->beginTransaction();
    try {
        $rev=(int)$db->query('SELECT revision FROM school_operations_versions WHERE school_id=1')->fetchColumn();
        (new SchoolOrganisation(ops($actor)))->$action($data+['revision'=>$rev]);
        $db->commit();
    } catch (Throwable $e) { $db->rollBack(); throw $e; }
}
function appointment(int $person,int $manager,string $title='Teacher',array $extra=[]): void {
    change(1,'position',$extra+['person'=>$person,'supervisor'=>$manager,'titles'=>[$title]]);
}
function rule(int $person,string $key,string $effect='allow',int $actor=1,array $extra=[]): void {
    change($actor,'rule',$extra+['person'=>$person,'ability'=>$key,'effect'=>$effect]);
}
