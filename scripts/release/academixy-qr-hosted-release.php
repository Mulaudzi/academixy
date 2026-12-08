<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors', '0');
ini_set('log_errors', '0');
umask(0077);
$root = '/home/sxndfomx/academixy-private-config';
$api = '/home/sxndfomx/public_html/api';
$stage = 'scope';
function durable(string $path, string $bytes): void {
    $f = fopen($path,'xb');
    if (!$f) throw new RuntimeException();
    try {
        if (fwrite($f,$bytes)!==strlen($bytes) || !fflush($f) || !fsync($f)) throw new RuntimeException();
    } finally { fclose($f); }
}
try {
    $packageName = $argv[1] ?? '';
    $expected = $argv[2] ?? '';
    if (realpath(__DIR__) !== $root || (fileperms($root)&0077)!==0 || realpath($api)!==$api
        || !preg_match('/\Aqr-release-[a-f0-9]{16}\z/',$packageName)
        || !preg_match('/\A[a-f0-9]{64}\z/',$expected)) throw new RuntimeException();
    $package = $root.'/'.$packageName;
    $manifestFile = $package.'/release.json';
    if (realpath($package)!==$package || (fileperms($package)&0077)!==0
        || !hash_equals($expected,hash_file('sha256',$manifestFile))) throw new RuntimeException();
    $plan = json_decode((string)file_get_contents($manifestFile),true,24,JSON_THROW_ON_ERROR);
    $stage = 'verified_backup_and_restore';
    $backup = $root.'/qr-production-backup-20261126T121101Z-a82677fa/database.sql';
    $restoreFile = $plan['restore_file'] ?? '';
    if (!preg_match('/\Aqr-preflight-[a-f0-9]{16}\.json\z/',$restoreFile)
        || !hash_equals($plan['backup_sha256'],hash_file('sha256',$backup))
        || !hash_equals($plan['restore_receipt_sha256'],hash_file('sha256',$root.'/'.$restoreFile))) throw new RuntimeException();
    $restored = json_decode((string)file_get_contents($root.'/'.$restoreFile),true,12,JSON_THROW_ON_ERROR);
    if ($restored['status'] !== 'PRODUCTION_SNAPSHOT_RESTORED_ISOLATED' || $restored['backup_sha256'] !== $plan['backup_sha256']
        || $restored['applied_count'] !== 23 || $restored['tables'] !== 126 || $restored['production_changed'] !== false) {
        throw new RuntimeException();
    }
    $stage = 'verify_live_scope_and_flags';
    $pointer = $api.'/config/environment.path';
    if (is_link($pointer) || (is_file($pointer) && trim((string)file_get_contents($pointer)) !== $root.'/api.env')
        || realpath($root.'/api.env') !== $root.'/api.env' || (fileperms($root.'/api.env')&0077)!==0) throw new RuntimeException();
    foreach (array_keys(getenv()) as $name) {
        if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_|SCHOOL_AUTHORITY_QR_|INVOICES_)/',$name)) putenv($name);
    }
    putenv('APP_ENV=production');
    require $api.'/config/db.php';
    if (getenv('APP_ENV') !== 'production' || getenv('AUTH_ISSUER') !== 'https://auth.ieosuia.com'
        || getenv('AUTH_REDIRECT_URI') !== 'https://academixy.com/api/auth/ieosuia/callback'
        || !in_array(getenv('DB_HOST'),['localhost','127.0.0.1'],true)
        || !hash_equals($plan['database_sha256'],hash('sha256',(string)getenv('DB_NAME')))) throw new RuntimeException();
    foreach (['SCHOOL_AUTHORITY_QR_ENABLED','SCHOOL_AUTHORITY_QR_CONSENT_ENABLED','INVOICES_INTEGRATION_ENABLED'] as $flag) {
        if (filter_var(getenv($flag) ?: 'false',FILTER_VALIDATE_BOOLEAN)) throw new RuntimeException();
    }
    $stage = 'verify_exact_release_files';
    $paths = [
        'services/SchoolAuthorityInspection.php', 'services/SchoolAuthorityConsent.php', 'middleware/AuthMiddleware.php',
        'controllers/CentralAuthController.php', 'routes/api.php', 'index.php', 'database/canonical-manifest.json',
        'database/migrations/20261124_school_roles.php','database/migrations/20261124_invoice_integration.php',
        'database/migrations/20261126_school_authority.php','database/migrations/20261126_school_authority_invalidation.php',
        'database/migrations/20261126_school_authority_consent.php','database/migrations/20261126_school_authority_version_history.php',
    ];
    if (count($plan['files']) !== count($paths) || array_diff($paths,array_keys($plan['files']))) throw new RuntimeException();
    foreach ($paths as $path) {
        $live = $api.'/'.$path;
        if (realpath(dirname($live))!==dirname($live) || is_link($live)
            || (stat(dirname($live))['dev'] ?? null)!==(stat($package)['dev'] ?? null)
            || realpath($package.'/'.$path)!==$package.'/'.$path
            || !hash_equals($plan['files'][$path]['candidate'],hash_file('sha256',$package.'/'.$path))) throw new RuntimeException();
        $current = is_file($live) ? hash_file('sha256',$live) : null;
        $before = $plan['files'][$path]['before'] ?? null;
        if (str_starts_with($path,'database/migrations/') && $current === $plan['files'][$path]['candidate']) continue;
        if ($current!==$before) throw new RuntimeException();
    }
    $stage = 'pin_executor_and_backup_original_code';
    foreach (['HostedCanonicalUpgrade.php','CanonicalMigrator.php','MigrationDefinition.php','canonical-manifest.php'] as $file) {
        $local = $package.'/database/'.$file;
        if (realpath($local)!==$local || !hash_equals($plan['executor'][$file],hash_file('sha256',$local))) throw new RuntimeException();
    }
    $output = $package.'/private-receipts';
    if (!mkdir($output,0700)) throw new RuntimeException();
    durable($output.'/operation-started.json',json_encode(['status'=>'STARTED','manifest_sha256'=>$expected],JSON_THROW_ON_ERROR));
    foreach ($paths as $path) {
        if (is_file($api.'/'.$path)) durable($output.'/before-'.str_replace('/','--',$path),file_get_contents($api.'/'.$path));
    }
    require $package.'/database/HostedCanonicalUpgrade.php';
    // CLI realpath('') resolves to cwd, which is our private package's parent.
    $_SERVER['DOCUMENT_ROOT'] = dirname($api);
    $stage = 'verify_canonical_23_prefix';
    $now = time();
    $payload = ['operation'=>HostedCanonicalUpgrade::OPERATION,'admission_id'=>$plan['admission_id'],
        'issued_at'=>gmdate('c',$now),'not_before'=>gmdate('c',$now-2),'expires_at'=>gmdate('c',$now+300),
        'database_sha256'=>$plan['database_sha256'],'manifest_sha256'=>$plan['files']['database/canonical-manifest.json']['candidate'],
        'source_commit'=>$plan['source_base'],'from_count'=>23,'through_version'=>'20261126_school_authority_version_history'];
    ksort($payload);
    $key = random_bytes(32);
    $signature = rtrim(strtr(base64_encode(hash_hmac('sha256',json_encode($payload,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES),$key,true)),'+/','-_'),'=');
    $envelope = ['payload'=>$payload,'signature'=>$signature];
    $db = getDB();
    $admitted = HostedCanonicalUpgrade::inspectAdmission($db,$envelope,$key);
    if ($admitted['status']!=='PREFLIGHT_PASSED_NO_WRITES') throw new RuntimeException();
    $stage = 'apply_canonical_23_to_29';
    $migration = HostedCanonicalUpgrade::execute($db,$envelope,$key,$output);
    if ($migration['status']!=='APPLIED_AND_VERIFIED' || count($migration['migrations'])!==6) throw new RuntimeException();
    $stage = 'publish_exact_disabled_backend';
    // Publish dependencies first and API entry point last. Existing migration files that match are retained.
    $ordered = array_merge(array_values(array_filter($paths,static fn($p)=>str_starts_with($p,'database/'))),
        array_values(array_filter($paths,static fn($p)=>!str_starts_with($p,'database/'))));
    $verified = [];
    foreach ($ordered as $path) {
        $live = $api.'/'.$path;
        $candidate = $plan['files'][$path]['candidate'];
        $before = is_file($live) ? hash_file('sha256',$live) : null;
        if ($before!==$candidate) {
            if ($before!==($plan['files'][$path]['before']??null)) throw new RuntimeException();
            $tmp = $output.'/publish-'.bin2hex(random_bytes(8));
            durable($tmp,file_get_contents($package.'/'.$path));
            if (!chmod($tmp,is_file($live)?(fileperms($live)&0777):0644)
                || !hash_equals($candidate,hash_file('sha256',$tmp)) || !rename($tmp,$live)) throw new RuntimeException();
        }
        if (!hash_equals($candidate,hash_file('sha256',$live))) throw new RuntimeException();
        $verified[$path]=$candidate;
    }
    $receipt = ['status'=>'MIGRATIONS_AND_DISABLED_BACKEND_VERIFIED','applied'=>$migration['migrations'],
        'release_files'=>$verified,'qr_enabled'=>false,'private_receipt_path'=>$output];
    durable($output.'/operation-complete.json',json_encode($receipt,JSON_THROW_ON_ERROR));
    echo json_encode($receipt,JSON_THROW_ON_ERROR).PHP_EOL;
} catch (Throwable $error) {
    $known = ['Upgrade receipts must remain outside the public document root',
        'Hosted database is not at the exact admitted canonical prefix','Hosted migration receipt count does not match the admitted prefix',
        'Interrupted, unknown, or inconsistent hosted migration receipt','Migration source checksum drift',
        'Hosted upgrade database binding failed','Hosted upgrade manifest binding failed','Hosted upgrade admission signature failed',
        'An original application row changed during the canonical prefix upgrade','Private affected-table backup could not be created'];
    $reason = in_array($error->getMessage(),$known,true) ? $error->getMessage() : null;
    echo json_encode(['status'=>'RELEASE_STOPPED_RECONCILE','stage'=>$stage,'reason'=>$reason,'error_class'=>get_class($error)],JSON_THROW_ON_ERROR).PHP_EOL;
    exit(1);
}
