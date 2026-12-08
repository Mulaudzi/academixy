<?php
declare(strict_types=1);

require_once __DIR__.'/../services/onboarding/RosterScratch.php';
require_once __DIR__.'/../config/db.php';

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$scratch = RosterScratch::fromEnvironment();
$db = getDB();
$expired = $db->exec('DELETE FROM roster_import_jobs WHERE expires_at<=NOW() LIMIT 1000');
echo json_encode(['expired_jobs'=>$expired,'scratch_files'=>$scratch->cleanup()],JSON_THROW_ON_ERROR).PHP_EOL;
