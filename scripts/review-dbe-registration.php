<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__.'/../api/config/db.php';

try {
    $db = getDB();
    if ($argc === 2 && $argv[1] === 'list') {
        $rows = $db->query("SELECT d.emis_number,s.name,s.province,d.created_at
            FROM school_dbe_registrations d JOIN schools s ON s.id=d.school_id
            WHERE d.validation_status='pending_review' ORDER BY d.created_at DESC,d.emis_number LIMIT 100");
        fwrite(STDOUT,json_encode($rows->fetchAll(PDO::FETCH_ASSOC),JSON_THROW_ON_ERROR).PHP_EOL);
        exit;
    }
    if ($argc !== 4 || $argv[1] !== 'export' || !preg_match('/\A[1-9][0-9]{8}\z/D',$argv[2])
        || !in_array($argv[3],['emis_proof','supporting'],true)) {
        fwrite(STDERR,"Use: list | export <National EMIS> <emis_proof|supporting>\n");
        exit(2);
    }
    $read = $db->prepare("SELECT f.pdf,f.file_sha256 FROM school_dbe_registration_documents f
        JOIN school_dbe_registrations d ON d.school_id=f.school_id
        WHERE d.emis_number=? AND d.validation_status='pending_review' AND f.document_kind=?");
    $read->execute([$argv[2],$argv[3]]);
    $file = $read->fetch(PDO::FETCH_ASSOC);
    if (!$file || !hash_equals($file['file_sha256'],hash('sha256',$file['pdf']))) {
        fwrite(STDERR,"Document missing or checksum mismatch.\n");
        exit(1);
    }
    // Redirect binary stdout to a private file. Nothing is copied into the web root.
    if (fwrite(STDOUT,$file['pdf'])!==strlen($file['pdf'])) exit(1);
} catch (Throwable) {
    fwrite(STDERR,"Could not read the DBE registration queue. Check the selected Academixy environment.\n");
    exit(1);
}
