<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors', '0');
ini_set('log_errors', '0');
umask(0077);
$root = '/home/sxndfomx/academixy-private-config';
$stage = 'scope';
try {
    $name = $argv[1] ?? '';
    if (realpath(__DIR__) !== $root || (fileperms($root) & 0077) !== 0
        || !preg_match('/\Aqr-restore-[a-f0-9]{16}\.json\z/', $name)) throw new RuntimeException();
    $stage = 'private_request';
    $input = $root.'/'.$name;
    if (!is_file($input) || is_link($input) || (fileperms($input)&0077)!==0) throw new RuntimeException();
    $request = json_decode((string)file_get_contents($input),true,16,JSON_THROW_ON_ERROR);
    if (!unlink($input)) throw new RuntimeException();
    $stage = 'request_binding';
    if (!preg_match('/\Asxndfomx_acxrs[a-f0-9]{8}\z/',$request['database']??'')
        || !preg_match('/\Asxndfomx_acxru[a-f0-9]{8}\z/',$request['username']??'')
        || !preg_match('/\A[a-f0-9]{64}\z/',$request['password']??'')
        || !preg_match('/\Aqr-production-backup-[0-9]{8}T[0-9]{6}Z-[a-f0-9]{8}\z/',$request['backup_dir']??'')
        || !preg_match('/\A[a-f0-9]{64}\z/',$request['sha256']??'')) throw new RuntimeException();
    $target = $request['database'];
    $stage = 'snapshot_identity';
    $directory = $root.'/'.$request['backup_dir'];
    $sql = $directory.'/database.sql';
    if (realpath($directory)!==$directory || (fileperms($directory)&0077)!==0
        || realpath($sql)!==$sql || !hash_equals($request['sha256'],hash_file('sha256',$sql))) throw new RuntimeException();
    // Do not start a database event on the production host during recovery rehearsal.
    $stage = 'check_snapshot_for_scheduled_events';
    $scan = fopen($sql, 'rb');
    if (!$scan) throw new RuntimeException();
    try {
        while (($line = fgets($scan)) !== false) {
            if (preg_match('#^\s*(?:/\*!\d+\s+)?CREATE\b#i',$line)
                && preg_match('/\bEVENT\s+[`A-Za-z_]/i',$line)) throw new RuntimeException();
        }
    } finally {
        fclose($scan);
    }
    $stage = 'verify_empty_isolated_target';
    $db = new PDO('mysql:host=localhost;dbname='.$target.';charset=utf8mb4',$request['username'],$request['password'],
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    if ($db->query('SELECT DATABASE()')->fetchColumn() !== $target
        || $db->query('SHOW TABLES')->fetchColumn() !== false) throw new RuntimeException();
    $hasTargetGrant = false;
    foreach ($db->query('SHOW GRANTS')->fetchAll(PDO::FETCH_COLUMN) as $grant) {
        $grant = str_replace('\\_', '_', $grant);
        if (str_starts_with($grant,'GRANT USAGE ON *.* TO ') && !str_contains($grant,'WITH GRANT OPTION')) continue;
        if (!preg_match('/\AGRANT .* ON `?'.preg_quote($target,'/').'`?\.\* TO /',$grant)
            || str_contains($grant,'WITH GRANT OPTION')) throw new RuntimeException();
        $hasTargetGrant = true;
    }
    if (!$hasTargetGrant) throw new RuntimeException();
    $stage = 'prepare_isolated_definers';
    // Only rewrite the executable mysqldump DEFINER comment in trigger declarations.
    // Every other byte is copied from the verified original snapshot.
    $copy = $directory.'/restore-'.$target.'.sql';
    $source = fopen($sql,'rb');
    $sink = fopen($copy,'xb');
    if (!$source || !$sink) throw new RuntimeException();
    $mapped = 0;
    try {
        while (($line=fgets($source)) !== false) {
            if (preg_match('#^\s*/\*!\d+\s+CREATE\*/.*?\bTRIGGER\b#i', $line)) {
                $line = preg_replace('#/\*!\d+\s+DEFINER=\x60[^\x60]+\x60@\x60[^\x60]+\x60\s*\*/#',
                    '', $line, 1, $changed);
                $mapped += $changed;
            }
            if (!is_string($line) || fwrite($sink,$line)!==strlen($line)) throw new RuntimeException();
        }
        if ($mapped < 1 || !fflush($sink) || !fsync($sink)) throw new RuntimeException();
    } finally {
        fclose($source);
        fclose($sink);
    }
    $stage = 'import_snapshot';
    $client = current(array_filter(['/usr/bin/mariadb','/usr/bin/mysql','/usr/local/bin/mysql'],'is_executable'));
    if (!$client || !function_exists('proc_open')) throw new RuntimeException();
    $options = $directory.'/restore-'.$target.'.cnf';
    $fp = fopen($options,'xb');
    if (!$fp) throw new RuntimeException();
    try {
        $content = "[client]\nuser=".$request['username']."\npassword=".$request['password']."\nhost=localhost\n";
        $saved = fwrite($fp,$content)===strlen($content) && fflush($fp);
        fclose($fp);
        if (!$saved) throw new RuntimeException();
        $proc = proc_open([$client,'--defaults-file='.$options,'--binary-mode','--local-infile=0',$target],
            [0=>['file',$copy,'r'],1=>['file','/dev/null','w'],2=>['file',$directory.'/restore-'.$target.'-error.log','x']],$pipes);
        if (!is_resource($proc) || proc_close($proc)!==0) throw new RuntimeException();
    } finally {
        if (is_file($options) && !unlink($options)) throw new RuntimeException();
    }
    $stage = 'verify_restore';
    $applied = $db->query('SELECT version,sha256 FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_ASSOC);
    $tables = (int)$db->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")->fetchColumn();
    $triggers = (int)$db->query('SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')->fetchColumn();
    $wrongDefiners = (int)$db->query("SELECT COUNT(*) FROM information_schema.TRIGGERS
        WHERE TRIGGER_SCHEMA=DATABASE() AND DEFINER <> CURRENT_USER()")->fetchColumn();
    if ($tables !== $request['tables'] || $applied !== $request['applied'] || $triggers !== $mapped
        || $wrongDefiners !== 0 || !hash_equals($request['sha256'],hash_file('sha256',$sql))) throw new RuntimeException();
    echo json_encode(['status'=>'PRODUCTION_SNAPSHOT_RESTORED_ISOLATED','target'=>$target,'backup_sha256'=>$request['sha256'],
        'tables'=>$tables,'triggers'=>$triggers,'trigger_definers_mapped'=>$mapped,'restore_copy_sha256'=>hash_file('sha256',$copy),
        'applied_count'=>count($applied),'production_changed'=>false],JSON_THROW_ON_ERROR).PHP_EOL;
} catch (Throwable) {
    echo json_encode(['status'=>'RESTORE_STOPPED','stage'=>$stage],JSON_THROW_ON_ERROR).PHP_EOL;
    exit(1);
}
