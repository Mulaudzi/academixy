<?php
/** Legacy schema/seed entry points are retired; they must never load hosting credentials. */
function rejectLegacyMigrationEntryPoint(): never {
    if (PHP_SAPI==='cli') {
        fwrite(STDERR,"Legacy migration/seed entry point retired. Use the versioned canonical CLI runner in an explicitly authorized environment.\n");
        exit(78);
    }
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['success'=>false,'message'=>'Schema changes require the canonical CLI runner','data'=>null]);
    exit;
}
