<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || realpath(__DIR__) !== '/home/sxndfomx/academixy-private-config') {
    exit(1);
}
$file = '/home/sxndfomx/public_html/guymhan/index.php';
if (realpath($file) !== $file || !is_file($file)) exit(1);
echo json_encode(['status'=>'GUYMHAN_SOURCE_HASH_READ','sha256'=>hash_file('sha256',$file)],
    JSON_THROW_ON_ERROR).PHP_EOL;
