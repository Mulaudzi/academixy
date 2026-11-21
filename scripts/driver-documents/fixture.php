<?php
// Isolated synthetic regression fixture for legacy/mis-associated metadata.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1') exit(78);
require dirname(__DIR__, 2) . '/api/config/db.php';
try {
    $db=getDB();
    if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_checkpoint') throw new RuntimeException();
    if ($db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn() !== getenv('CHECKPOINT_RUN')) throw new RuntimeException();
    $input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);
    foreach (['source_file_id','other_driver_id','user_id','school_id'] as $field) if (!isset($input[$field]) || !ctype_digit((string)$input[$field])) throw new RuntimeException();
    $source=$db->prepare("SELECT * FROM uploaded_files WHERE id=? AND school_id=? AND user_id=? AND entity_type='driver' AND file_category='document' AND access_level='private' AND deleted_at IS NULL");
    $source->execute([$input['source_file_id'],$input['school_id'],$input['user_id']]);$file=$source->fetch(PDO::FETCH_ASSOC);
    $driver=$db->prepare('SELECT id FROM drivers WHERE id=? AND school_id=? AND user_id<>?');
    $driver->execute([$input['other_driver_id'],$input['school_id'],$input['user_id']]);
    if (!$file || !$driver->fetchColumn()) throw new RuntimeException();
    $insert=$db->prepare('INSERT INTO uploaded_files(school_id,user_id,entity_type,entity_id,file_category,file_name,file_path,relative_path,file_size,mime_type,access_level,uploaded_by) VALUES(?,?,\'driver\',?,\'document\',?,?,?,?,?,\'private\',?)');
    $insert->execute([$input['school_id'],$input['user_id'],$input['other_driver_id'],'legacy-misassociated-'.$file['file_name'],$file['file_path'],$file['relative_path'],$file['file_size'],$file['mime_type'],$input['user_id']]);
    echo json_encode(['id'=>(int)$db->lastInsertId()],JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    fwrite(STDERR,"Synthetic driver document fixture failed\n");exit(1);
}
