"""Read back only the hosted school-type column, index and migration-ledger state."""
import hashlib
import json
import secrets
import urllib.request
import uuid

from cpanel_deployment import CPanel, ROOT

panel = CPanel()
document_root = "/home/sxndfomx/public_html"
name = f".academixy-school-type-readback-{uuid.uuid4().hex}.php"
token = secrets.token_urlsafe(48)
token_hash = hashlib.sha256(token.encode()).hexdigest()
runner = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
if(!hash_equals('{token_hash}',hash('sha256',$_SERVER['HTTP_X_ACADEMIXY_READBACK_TOKEN']??''))){{http_response_code(404);exit;}}
require_once '/home/sxndfomx/public_html/api/config/environment.php';require_once '/home/sxndfomx/public_html/api/config/db.php';$db=getDB();
$column=$db->query("SELECT COLUMN_TYPE,IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schools' AND COLUMN_NAME='school_type'")->fetch(PDO::FETCH_ASSOC);
$index=(bool)$db->query("SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schools' AND INDEX_NAME='idx_schools_type' LIMIT 1")->fetchColumn();
$ledger=$db->prepare('SELECT sha256 FROM schema_migrations WHERE version=?');$ledger->execute(['20261121_school_profiles']);
$hasRuns=(bool)$db->query("SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='canonical_migration_runs'")->fetchColumn();$run=null;if($hasRuns){{$q=$db->prepare('SELECT status,sha256,step_count FROM canonical_migration_runs WHERE version=?');$q->execute(['20261121_school_profiles']);$run=$q->fetch(PDO::FETCH_ASSOC)?:null;}}
echo json_encode(['column'=>$column?:null,'index_present'=>$index,'ledger_sha256'=>$ledger->fetchColumn()?:null,'run'=>$run,'migration_count'=>(int)$db->query('SELECT COUNT(*) FROM schema_migrations')->fetchColumn(),'school_rows'=>(int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn()],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''.encode()
state = {"temporary_runner_deleted": False}
try:
    panel.upload_new(document_root, name, runner)
    request = urllib.request.Request("https://academixy.com/" + name, headers={"X-Academixy-Readback-Token": token, "User-Agent": "Academixy-school-type-readback/1"})
    with urllib.request.urlopen(request, timeout=45) as response:
        state["readback"] = json.loads(response.read(1024 * 1024))
finally:
    panel.call("Fileman", "delete_file", {"path": document_root + "/" + name})
    state["temporary_runner_deleted"] = True
print(json.dumps(state, indent=2))
