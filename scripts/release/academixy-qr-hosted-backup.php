<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors', '0');
ini_set('log_errors', '0');
umask(0077);
$private = '/home/sxndfomx/academixy-private-config';
$api = '/home/sxndfomx/public_html/api';
$stage = 'protected_scope';
$directory = null;
try {
    if (realpath(__DIR__) !== $private || realpath($api) !== $api || (fileperms($private) & 0077) !== 0
        || realpath($private.'/api.env') !== $private.'/api.env' || is_link($private.'/api.env')
        || (fileperms($private.'/api.env') & 0077) !== 0) throw new RuntimeException('Unexpected private root');
    $pointer = $api.'/config/environment.path';
    if (is_link($pointer) || (is_file($pointer) && trim((string)file_get_contents($pointer)) !== $private.'/api.env')) {
        throw new RuntimeException('Unexpected configuration pointer');
    }
    foreach (array_keys(getenv()) as $name) {
        if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_|SCHOOL_AUTHORITY_QR_|INVOICES_|MYSQL)/', $name)) putenv($name);
    }
    putenv('APP_ENV=production');
    require $api.'/config/db.php';
    $dbName = (string)getenv('DB_NAME');
    $expected = $argv[1] ?? '';
    if (getenv('APP_ENV') !== 'production' || !preg_match('/\Asxndfomx_[a-z0-9_]+\z/', $dbName)
        || !preg_match('/\A[a-f0-9]{64}\z/', $expected) || !hash_equals($expected, hash('sha256',$dbName))
        || !in_array(getenv('DB_HOST'), ['localhost','127.0.0.1'], true)
        || getenv('AUTH_ISSUER') !== 'https://auth.ieosuia.com'
        || getenv('AUTH_REDIRECT_URI') !== 'https://academixy.com/api/auth/ieosuia/callback') {
        throw new RuntimeException('Wrong database or issuer');
    }
    $stage = 'verify_snapshot_support';
    $db = getDB();
    if ($db->query('SELECT DATABASE()')->fetchColumn() !== $dbName) throw new RuntimeException('Wrong bound database');
    $prefix = $db->query('SELECT COUNT(*) FROM schema_migrations')->fetchColumn();
    if ((int)$prefix !== 23) throw new RuntimeException('Migration baseline changed');
    $tables = $db->query("SELECT TABLE_TYPE,ENGINE,COUNT(*) AS total FROM information_schema.TABLES
        WHERE TABLE_SCHEMA=DATABASE() GROUP BY TABLE_TYPE,ENGINE")->fetchAll(PDO::FETCH_ASSOC);
    foreach ($tables as $row) {
        if ($row['TABLE_TYPE'] === 'BASE TABLE' && $row['ENGINE'] !== 'InnoDB') {
            throw new RuntimeException('Snapshot requires transactional tables');
        }
    }
    $binaries = ['/usr/bin/mariadb-dump','/usr/bin/mysqldump','/usr/local/bin/mariadb-dump','/usr/local/bin/mysqldump'];
    $dump = current(array_filter($binaries, 'is_executable'));
    if (!$dump || !function_exists('proc_open')) throw new RuntimeException('No server dump tool');
    $stage = 'write_private_snapshot';
    $directory = $private.'/qr-production-backup-'.gmdate('Ymd\THis\Z').'-'.bin2hex(random_bytes(4));
    if (!mkdir($directory, 0700)) throw new RuntimeException('Cannot create fresh private backup directory');
    $auth = $directory.'/client.cnf';
    $cnf = static fn(string $v): string => '"'.strtr($v, ["\\"=>"\\\\",'"'=>'\\"',"\n"=>'\\n',"\r"=>'\\r']).'"';
    $optionFile = fopen($auth, 'xb');
    if (!$optionFile) throw new RuntimeException('Cannot create private option file');
    try {
        $options = "[client]\nuser=".$cnf((string)getenv('DB_USERNAME'))."\npassword=".$cnf((string)getenv('DB_PASSWORD')).
            "\nhost=".$cnf((string)getenv('DB_HOST'))."\nport=".(int)(getenv('DB_PORT') ?: 3306)."\n";
        $optionWritten = fwrite($optionFile, $options) === strlen($options) && fflush($optionFile);
    } finally {
        fclose($optionFile);
    }
    $partial = $directory.'/database.sql.partial';
    try {
        if (!$optionWritten) throw new RuntimeException('Cannot write option file');
        $proc = proc_open([$dump, '--defaults-file='.$auth, '--single-transaction', '--quick', '--hex-blob',
            '--no-tablespaces', '--skip-add-drop-table', '--triggers', '--routines', '--events', $dbName],
            [0=>['file','/dev/null','r'],1=>['file',$partial,'x'],2=>['file',$directory.'/dump-error.log','x']], $pipes);
        if (!is_resource($proc) || proc_close($proc) !== 0) throw new RuntimeException('Dump utility failed');
    } finally {
        if (is_file($auth) && !unlink($auth)) throw new RuntimeException('Private option file cleanup failed');
    }
    $stage = 'verify_snapshot_bytes';
    clearstatcache();
    $bytes = filesize($partial);
    $hash = hash_file('sha256',$partial);
    if ($bytes === false || $bytes < 1024 || !$hash || !rename($partial,$directory.'/database.sql')) throw new RuntimeException('Invalid snapshot');
    if (!hash_equals($hash,hash_file('sha256',$directory.'/database.sql'))) throw new RuntimeException('Snapshot checksum mismatch');
    $summary = ['status'=>'PRODUCTION_BACKUP_BYTE_VERIFIED','backup_dir'=>basename($directory),'sha256'=>$hash,
        'bytes'=>$bytes,'table_inventory'=>$tables,'restore_verified'=>false,'database_changed'=>false];
    $receipt = json_encode($summary, JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT);
    $out = fopen($directory.'/backup-receipt.json','xb');
    if (!$out || fwrite($out,$receipt) !== strlen($receipt) || !fflush($out) || !fsync($out)) throw new RuntimeException('Receipt failed');
    fclose($out);
    echo $receipt.PHP_EOL;
} catch (Throwable) {
    echo json_encode(['status'=>'BACKUP_STOPPED','stage'=>$stage,'private_directory'=>$directory ? basename($directory) : null],
        JSON_THROW_ON_ERROR).PHP_EOL;
    exit(1);
}
