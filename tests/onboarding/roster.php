<?php
declare(strict_types=1);

require_once 'api/database/CanonicalMigrator.php';
require_once 'api/services/onboarding/RosterParser.php';
require_once 'api/services/onboarding/RosterImport.php';
require_once 'api/services/onboarding/RosterPrivacy.php';
require_once 'api/services/onboarding/RosterDirectoryAudit.php';

function check(bool $ok, string $label): void {
    if (!$ok) throw new RuntimeException($label);
    echo "PASS $label\n";
}
function refuses(callable $operation,int $code,string $label): void {
    try {
        $operation();
    } catch (Throwable $error) {
        check((int)$error->getCode() === $code,$label);
        return;
    }
    throw new RuntimeException("Expected refusal: ".$label);
}
function stream(string $contents) {
    $file = fopen('php://memory','w+b');
    fwrite($file,$contents);
    rewind($file);
    return $file;
}

$directory = realpath((string)getenv('ROSTER_TEST_DIR'));
$database = (string)getenv('ROSTER_TEST_DB');
$port = (string)getenv('ROSTER_TEST_PORT');
if (PHP_SAPI !== 'cli' || !$directory || !preg_match('/^academixy_local_roster[a-f0-9]{10}$/D',$database)
    || !preg_match('/^[0-9]{4,5}$/D',$port)) throw new RuntimeException('Synthetic fixture only.');
putenv('APP_ENV=local');
putenv('ACADEMIXY_CHECKPOINT=isolated-synthetic-v1');
putenv('ROSTER_IMPORT_DPA_VERSION=synthetic-v1');
putenv('ROSTER_IMPORT_DPA_PATH='.$directory.DIRECTORY_SEPARATOR.'dpa.txt');
putenv('ROSTER_IMPORT_HIGH_RISK_FIELDS=1');
file_put_contents(getenv('ROSTER_IMPORT_DPA_PATH'),'Synthetic DPA fixture only.');
$db = new PDO("mysql:host=127.0.0.1;port=$port;dbname=$database;charset=utf8mb4",'root',(string)getenv('ROSTER_TEST_PASSWORD'),
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
$applied = CanonicalMigrator::apply($db)['migrations'];
check(end($applied)['version']==='20261207_roster_onboarding' && end($applied)['status']==='APPLIED','full canonical MariaDB migration');
$replayed = CanonicalMigrator::apply($db)['migrations'];
check(end($replayed)['status']==='ALREADY_APPLIED','migration replay');
$db->exec("INSERT INTO schools(name) VALUES('Synthetic school A'),('Synthetic school B')");

$scratch = new RosterScratch($directory);
$parser = new RosterParser($scratch);
$parse = function(string $bytes,string $type,array $mapping=[]) use ($scratch,$parser): array {
    $handle = stream($bytes);
    try { return $scratch->withFile($handle,fn($path)=>$parser->parse($path,$type,$mapping)); }
    finally { fclose($handle); }
};
$csv = "Learner ID,First Name,Last Name,Grade,Class,Date of Birth,Parent ID,Parent First Name,Parent Surname,Parent Phone,Parent Address,IDNo,Race,Religion\n".
    "AX-01,Fictional,Tester,7,Seven A,2013-04-05,P-1,Fixture,Guardian,0110001234,Example Road,0101011234567,secret-race,secret-religion\n";
$raw = $parse($csv,'csv');
check($raw['mapping_required'] && $raw['suggested']['external_id'] === 0,'generic CSV suggests mapping');
$parsed = $parse($csv,'csv',$raw['suggested']);
check(!str_contains(json_encode($parsed),'secret-race') && !str_contains(json_encode($parsed),'secret-religion'),'drop extraneous columns in parser');
check(glob($directory.DIRECTORY_SEPARATOR.'acxroster-*') === [],'source file deleted after successful parsing');
$uploaded = stream($csv);
try {
    $isolated = $scratch->withFile($uploaded,function($file) use ($directory,$raw) {
        $worker = proc_open([PHP_BINARY,'api/cli/parse-roster-upload.php',$file,'csv',json_encode($raw['suggested'])],
            [0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes,null,
            array_merge(getenv(),['ROSTER_IMPORT_TMP_DIR'=>$directory]));
        fclose($pipes[0]);
        $result = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        if (proc_close($worker) !== 0) throw new RuntimeException('Private parser CLI failed.');
        return json_decode($result,true,32,JSON_THROW_ON_ERROR);
    });
    check($isolated['parsed']===$parsed,'separate parser CLI produces the same normalized CSV shape');
} finally { fclose($uploaded); }
refuses(fn()=>$parse(str_repeat('z',RosterScratch::LIMIT + 1),'csv'),413,'large files rejected');
check(glob($directory.DIRECTORY_SEPARATOR.'acxroster-*') === [],'source file deleted after size failure');
refuses(fn()=>$parse('<?xml version="1.0"?><!DOCTYPE LURITS [<!ENTITY example "fixture">]><LURITS/>','xml'),422,'external definition rejected');
$xml = '<LURITS><School><EMISNo>799990000</EMISNo></School><Learner><LURITSNumber>000000001234</LURITSNumber>'.
    '<FirstName>Fictional</FirstName><Surname>Learner</Surname><Grade>6</Grade></Learner></LURITS>';
check($parse($xml,'xml')['tables']['Learner_Info'][0]['LURITSNumber']==='000000001234','synthetic LURITS layout and leading zeros');
$zipPath = $directory.DIRECTORY_SEPARATOR.'fixture.zip';
$zip = new ZipArchive();
$zip->open($zipPath,ZipArchive::CREATE|ZipArchive::OVERWRITE);
$zip->addFromString('roster.xml',$xml);
$zip->close();
check($parse(file_get_contents($zipPath),'zip')['source']==='lurits_xml','ZIP routing');
check(glob($directory.DIRECTORY_SEPARATOR.'acxroster-*') === [],'nested source files deleted');
$zip->open($zipPath,ZipArchive::CREATE|ZipArchive::OVERWRITE);
$zip->addFromString('../roster.xml',$xml);
$zip->close();
refuses(fn()=>$parse(file_get_contents($zipPath),'zip'),422,'ZIP traversal rejected');
$zip->open($zipPath,ZipArchive::CREATE|ZipArchive::OVERWRITE);
$sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
foreach ([['CEMIS No','First Name','Surname','Grade'],['000212','Fixture','Excel','6']] as $r=>$cells) {
    $sheet .= '<row r="'.($r + 1).'">';
    foreach ($cells as $c=>$cell) $sheet .= '<c r="'.chr(65+$c).($r+1).'" t="inlineStr"><is><t>'.$cell.'</t></is></c>';
    $sheet .= '</row>';
}
$zip->addFromString('xl/worksheets/sheet1.xml',$sheet.'</sheetData></worksheet>');
$zip->close();
$excel = $parse(file_get_contents($zipPath),'xlsx');
check($excel['source']==='cemis' && $excel['rows'][0]['cemis_number']==='000212','synthetic CEMIS XLSX auto-detection');
unlink($zipPath);
refuses(fn()=>$parse('synthetic MDB fixture contents','mdb'),503,'missing pinned MDB sandbox refuses input');
$tables = ['Learner_Info'=>[
    ['LearnerID'=>'LEARNER-01','FirstName'=>'Fixture','Surname'=>'Active','Grade'=>'7','ClassID'=>'C1','Status'=>'C'],
    ['LearnerID'=>'LEARNER-02','FirstName'=>'Fixture','Surname'=>'Archived','Grade'=>'7','Status'=>'I'],
    ['LearnerID'=>'LEARNER-03','FirstName'=>'Fixture','Surname'=>'Unplaced','Grade'=>'','Status'=>'C'],
], 'Classes'=>[['ClassID'=>'C1','ClassName'=>'Seven Z','Grade'=>'7']],
    'Parent_Info'=>[['ParentID'=>'P1','FirstName'=>'Fixture','Surname'=>'Parent']],
    'Parent_Child'=>[['LearnerID'=>'LEARNER-01','ParentID'=>'P1','Relation'=>'Guardian','PrimaryContact'=>'1']]];
$sams = (new RosterNormalize())->normalize(['source'=>'sasams','emis'=>'799990000','tables'=>$tables],(int)date('Y'),false);
check(count($sams['records']['learner'])===1 && count($sams['records']['link'])===1 && $sams['skipped']===2,
    'synthetic SA-SAMS tables link current enrolment and skip archived or unplaced learners');
$formula = $parsed;
$formula['rows'][0]['first_name'] = '=fixture';
check(count((new RosterNormalize())->normalize($formula,(int)date('Y'),false)['invalid'])===1,
    'CSV formula-like display field rejected');
$old = $directory.DIRECTORY_SEPARATOR.'acxroster-'.str_repeat('a',32);
file_put_contents($old,'synthetic crash residue');
touch($old,time()-1000);
check($scratch->cleanup()===1 && !is_file($old),'expired upload removed by cleanup');

$vault = new RosterVault(random_bytes(32));
$protected = $vault->seal(['test'=>'fixture'],'school A');
check($vault->open($protected,'school A')===['test'=>'fixture'],'envelope encryption round trip');
refuses(fn()=>$vault->open($protected,'school B'),0,'envelope rejects another school context');
$a = new RosterImport($db,$vault,1,1001);
$b = new RosterImport($db,$vault,2,2001);
refuses(fn()=>$a->requireAcceptance(),403,'upload requires current DPA acceptance');
foreach ([$a,$b] as $service) {
    $consent = $service->agreement()+['authorized'=>true,'lawful_basis'=>'competent_person_consent'];
    $consent['accepted'] = true;
    $service->accept($consent,'127.0.0.1');
}
check((int)$db->query('SELECT COUNT(*) FROM roster_dpa_acceptances')->fetchColumn()===2,'DPA acceptance scoped per school');
$year = (int)date('Y');
$preview = $a->preview($parsed,$year,$a->requireAcceptance());
check($preview['counts']['new']===1 && $preview['counts']['guardians']===1 && $preview['counts']['relationships']===1,'preview learner, guardian, class and link');
check((int)$db->query('SELECT COUNT(*) FROM students')->fetchColumn()===0,'dry run does not write roster rows');
$backup = $db->query('SELECT ciphertext FROM roster_import_jobs')->fetchColumn();
check(!str_contains($backup,'Fictional') && strlen($backup)>0,'preview contains only encrypted roster values');
refuses(fn()=>$b->commit($preview['ticket']),409,'other school cannot commit preview');
$other = new RosterImport($db,$vault,1,1002);
refuses(fn()=>$other->commit($preview['ticket']),409,'other administrator cannot commit preview ticket');
$commit = $a->commit($preview['ticket']);
check($commit['committed'] && $commit === $a->commit($preview['ticket']),'idempotent commit reply');
check((int)$db->query('SELECT COUNT(*) FROM student_parents')->fetchColumn()===1,'tenant roster relationships created once');
check((int)$db->query('SELECT can_pickup OR financial_responsible FROM student_parents')->fetchColumn()===0,'no inferred collection or payer authority');
check($db->query('SELECT id_number FROM students')->fetchColumn()===null,'SA ID never written to plaintext profile');
check($db->query('SELECT ciphertext FROM roster_learner_private')->fetchColumn()!==false,'optional SA ID saved in sealed field');
check($db->query('SELECT address FROM parents')->fetchColumn()===null,'guardian address never written to plaintext profile');
check($db->query('SELECT ciphertext FROM roster_guardian_private')->fetchColumn()!==false,'guardian address saved in sealed field');
check($db->query('SELECT ciphertext FROM roster_import_jobs')->fetchColumn()===null,'staged values erased after commit');
$again = $a->preview($parsed,$year,$a->requireAcceptance());
check($again['counts']['unchanged']===1,'repeat file maps to the same learner');
$a->commit($again['ticket']);
check((int)$db->query('SELECT COUNT(*) FROM students')->fetchColumn()===1,'repeat file does not duplicate learner');
$b->commit($b->preview($parsed,$year,$b->requireAcceptance())['ticket']);
check((int)$db->query('SELECT COUNT(*) FROM students')->fetchColumn()===2,'same source identifier is independent per school');
refuses(fn()=>$a->preview($parse($xml,'xml'),$year,$a->requireAcceptance()),403,'source EMIS cannot override tenant');
$parsed['rows'][0]['first_name'] = 'Updated Fixture';
$update = $a->preview($parsed,$year,$a->requireAcceptance());
check($update['counts']['updated']===1,'same identifier previews an update');
$db->exec("UPDATE students SET first_name='Concurrent' WHERE school_id=1");
refuses(fn()=>$a->commit($update['ticket']),409,'stale preview cannot overwrite changed data');
$update = $a->preview($parsed,$year,$a->requireAcceptance());
$a->commit($update['ticket']);
check($db->query('SELECT first_name FROM students WHERE school_id=1')->fetchColumn()==='Updated Fixture','reimport updates existing learner');
RosterDirectoryAudit::write($db,['school_id'=>1,'user_id'=>1001],'directory.read');
check((int)$db->query("SELECT COUNT(*) FROM roster_audit_events WHERE action='directory.read'")->fetchColumn()===1,'directory access audit');
refuses(fn()=>$db->exec('DELETE FROM roster_audit_events'),45000,'audit is append-only');
$privacy = new RosterPrivacy($db,1,1001);
$id = (int)$db->query('SELECT id FROM students WHERE school_id=1')->fetchColumn();
check($privacy->deleteLearnerRecord($id,'12345678-abcd-4123-8234-123456789abc')===1,'scoped learner minimization');
check((int)$db->query('SELECT COUNT(*) FROM roster_learner_private WHERE school_id=1')->fetchColumn()===0,'privacy action erases sealed learner values');
check((int)$db->query('SELECT COUNT(*) FROM roster_learner_private WHERE school_id=2')->fetchColumn()===1,'privacy action preserves other tenant');
