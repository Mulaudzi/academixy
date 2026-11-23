"""Protected, read-only hosted upload runtime preflight. No paths or secrets are returned."""
from __future__ import annotations

import hashlib
import json
import secrets
import urllib.request
import uuid

from cpanel_deployment import CPanel


panel = CPanel()
name = f".academixy-upload-preflight-{uuid.uuid4().hex}.php"
token = secrets.token_urlsafe(48)
token_hash = hashlib.sha256(token.encode()).hexdigest()
root = "/home/sxndfomx/public_html"
deleted = False
runner = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
if(!hash_equals('{token_hash}',hash('sha256',$_SERVER['HTTP_X_ACADEMIXY_TEST_TOKEN']??''))){{http_response_code(404);exit;}}
try{{
require_once '/home/sxndfomx/public_html/api/config/environment.php';
require_once '/home/sxndfomx/public_html/api/config/db.php';
require_once '/home/sxndfomx/public_html/api/services/UploadPathService.php';
$db=getDB();$rootPath=null;$storageError=null;
try{{$paths=new UploadPathService($db);$rootPath=$paths->getPrivateRoot();}}catch(Throwable $e){{$storageError=['type'=>get_class($e),'message'=>$e->getMessage()];}}
$columns=[];foreach(['users','schools','uploaded_files'] as $table){{$q=$db->prepare('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION');$q->execute([$table]);$columns[$table]=$q->fetchAll(PDO::FETCH_COLUMN);}}
echo json_encode(['success'=>true,'extensions'=>['gd'=>extension_loaded('gd'),'fileinfo'=>extension_loaded('fileinfo')],'storage'=>['constructed'=>$rootPath!==null,'exists'=>$rootPath!==null&&is_dir($rootPath),'readable'=>$rootPath!==null&&is_readable($rootPath),'writable'=>$rootPath!==null&&is_writable($rootPath),'inside_document_root'=>$rootPath!==null&&str_starts_with($rootPath,rtrim((string)realpath($_SERVER['DOCUMENT_ROOT']??''),DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR),'error'=>$storageError],'columns'=>$columns]);
}}catch(Throwable $e){{http_response_code(500);echo json_encode(['success'=>false,'error_type'=>get_class($e),'message'=>$e->getMessage()]);}}
'''.encode()

try:
    panel.upload_new(root, name, runner)
    request = urllib.request.Request("https://academixy.com/" + name, headers={"X-Academixy-Test-Token": token, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        result = json.loads(response.read(1024 * 1024))
    print(json.dumps({"operation": "PROTECTED_READ_ONLY_UPLOAD_PREFLIGHT", "result": result}, indent=2))
finally:
    try:
        panel.call("Fileman", "delete_file", {"path": root + "/" + name}); deleted = True
    finally:
        if not deleted:
            raise RuntimeError("Temporary upload preflight runner deletion was not confirmed")
