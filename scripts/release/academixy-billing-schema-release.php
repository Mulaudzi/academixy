<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$private='/home/sxndfomx/academixy-private-config';
$api='/home/sxndfomx/public_html/api';
$version='20261128_billing_identifiers';
$pin='1dc8e46ba6822c43cba4a7d451d156a25328391dd2bf634041b383bc6494d9b5';
$stage='verify_scope';
try {
    if (realpath(__DIR__)!==$private || realpath($api)!==$api
        || (fileperms($private)&0077)!==0 || realpath($private.'/api.env')!==$private.'/api.env'
        || (fileperms($private.'/api.env')&0077)!==0) throw new RuntimeException();
    foreach (array_keys(getenv()) as $key) {
        if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_|FINANCE_|MESSAGING_|TWILIO_|SMTP_|SENDGRID_)/',$key)) putenv($key);
    }
    putenv('APP_ENV=production');
    require $api.'/config/db.php';
    require $api.'/database/CanonicalMigrator.php';
    require_once $api.'/services/ProviderDisableGuard.php';
    if (getenv('APP_ENV')!=='production' || getenv('AUTH_ISSUER')!=='https://auth.ieosuia.com'
        || !in_array(getenv('DB_HOST'),['localhost','127.0.0.1'],true)
        || !preg_match('/\Asxndfomx_(?!.*(?:stage|restore))[A-Za-z0-9_]+\z/i',(string)getenv('DB_NAME'))
        || ProviderDisableGuard::configuration()['finance'] || ProviderDisableGuard::deliveryEnabled()) throw new RuntimeException();
    $migration=$private.'/billing-identifiers-'.substr($pin,0,16).'.php';
    if (realpath($migration)!==$migration || hash_file('sha256',$migration)!==$pin) throw new RuntimeException();
    $db=getDB();
    if ((int)$db->query("SELECT GET_LOCK('academixy-billing-identifiers-release',0)")->fetchColumn()!==1) throw new RuntimeException();
    try {
        $stage='verify_migration_ledger';
        $expected=[];
        foreach(CanonicalMigrator::manifest()['migrations'] as $m) {
            if ($m['version']!==$version) $expected[$m['version']]=$m['sha256'];
        }
        if (count($expected)!==29) throw new RuntimeException();
        $actual=$db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
        $runs=$db->query("SELECT version,sha256 FROM canonical_migration_runs WHERE status='APPLIED'")->fetchAll(PDO::FETCH_KEY_PAIR);
        if ($actual!=$expected || $runs!=$expected || (int)$db->query('SELECT COUNT(*) FROM canonical_migration_runs')->fetchColumn()!==29) throw new RuntimeException();
        $stage='save_private_table_backup';
        $backup=$private.'/billing-backup-'.bin2hex(random_bytes(8));
        if (!mkdir($backup,0700)) throw new RuntimeException();
        $tables=['invoices'=>'invoice_code','invoice_items'=>'item_code','payments'=>'payment_code'];
        $counts=[];
        $db->exec('START TRANSACTION READ ONLY');
        foreach($tables as $table=>$column) {
            $file=fopen($backup.'/'.$table.'.jsonl','xb');
            if (!$file || !chmod($backup.'/'.$table.'.jsonl',0600)) throw new RuntimeException();
            $write=static function(array $row) use($file): void {
                $line=json_encode($row,JSON_THROW_ON_ERROR|JSON_INVALID_UTF8_SUBSTITUTE)."\n";
                if(fwrite($file,$line)!==strlen($line)) throw new RuntimeException();
            };
            $write(['ddl'=>CanonicalMigrator::definition($db,$table)]);
            $rows=$db->query("SELECT * FROM `$table` ORDER BY id");
            $counts[$table]=0;
            while($row=$rows->fetch(PDO::FETCH_ASSOC)){ $write($row); $counts[$table]++; }
            if (!fflush($file) || !fsync($file)) throw new RuntimeException();
            fclose($file);
            if (hash_file('sha256',$backup.'/'.$table.'.jsonl')===false) throw new RuntimeException();
        }
        $db->commit();
        $stage='canonical_billing_identifier_migration';
        $db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status) VALUES(?,?,'STARTED')")->execute([$version,$pin]);
        (require $migration)($db);
        foreach($tables as $table=>$column) {
            $countsAfter=$db->query("SELECT COUNT(*) n,COUNT(`$column`) populated,COUNT(DISTINCT `$column`) unique_codes FROM `$table`")->fetch(PDO::FETCH_ASSOC);
            if ((int)$countsAfter['n']!==$counts[$table] || (int)$countsAfter['populated']!==$counts[$table]
                || (int)$countsAfter['unique_codes']!==$counts[$table]) throw new RuntimeException();
        }
        $fingerprint=CanonicalMigrator::fingerprint($db);
        $db->beginTransaction();
        $db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version,$pin]);
        $db->prepare("UPDATE canonical_migration_runs SET status='APPLIED',step_count=1,finished_at=NOW(),schema_fingerprint=? WHERE version=? AND sha256=?")->execute([$fingerprint,$version,$pin]);
        $db->commit();
        echo json_encode(['status'=>'BILLING_SCHEMA_VERIFIED','version'=>$version,'sha256'=>$pin,
            'schema_fingerprint'=>$fingerprint,'table_row_counts_preserved'=>true,'private_backup'=>basename($backup),
            'finance_enabled'=>false,'messaging_enabled'=>false],JSON_THROW_ON_ERROR).PHP_EOL;
    } finally {
        if($db->inTransaction()) $db->rollBack();
        $db->query("SELECT RELEASE_LOCK('academixy-billing-identifiers-release')");
    }
} catch(Throwable $failure) {
    echo json_encode(['status'=>'BILLING_SCHEMA_STOPPED','stage'=>$stage,'type'=>get_class($failure)]).PHP_EOL;
    exit(1);
}
