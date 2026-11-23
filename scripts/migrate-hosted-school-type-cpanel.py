"""Apply only the canonical school-type migration to its exact hosted predecessor."""
import base64
import datetime
import hashlib
import json
import secrets
import urllib.error
import urllib.request
import uuid

from cpanel_deployment import CPanel, ROOT

manifest = json.loads((ROOT / "api/database/canonical-manifest.json").read_text(encoding="utf-8"))
target_index = next(i for i, item in enumerate(manifest["migrations"]) if item["version"] == "20261121_school_profiles")
if target_index != 15:
    raise RuntimeError("Unexpected school-profile migration position")
predecessors = [{"version": item["version"], "sha256": item["sha256"]} for item in manifest["migrations"][:target_index]]
target = manifest["migrations"][target_index]
if hashlib.sha256((ROOT / "api/database" / target["file"]).read_bytes()).hexdigest() != target["sha256"]:
    raise RuntimeError("School-profile migration source hash changed")

stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/deployments" / f"{stamp}-school-type-migration"
evidence.mkdir(parents=True, exist_ok=False)
panel = CPanel()
document_root = "/home/sxndfomx/public_html"
runner_name = f".academixy-school-type-{uuid.uuid4().hex}.php"
token = secrets.token_urlsafe(48)
token_hash = hashlib.sha256(token.encode()).hexdigest()
encoded_predecessors = base64.b64encode(json.dumps(predecessors, separators=(",", ":")).encode()).decode()
runner = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
if(!hash_equals('{token_hash}',hash('sha256',$_SERVER['HTTP_X_ACADEMIXY_MIGRATION_TOKEN']??''))){{http_response_code(404);exit;}}
require_once '/home/sxndfomx/public_html/api/config/environment.php';
require_once '/home/sxndfomx/public_html/api/config/db.php';
$db=getDB();$lock='academixy-school-type-20261121';
$q=$db->prepare('SELECT GET_LOCK(?,0)');$q->execute([$lock]);if((int)$q->fetchColumn()!==1)throw new RuntimeException('Migration lock unavailable');
try{{
  $expectedRows=json_decode(base64_decode('{encoded_predecessors}'),true,512,JSON_THROW_ON_ERROR);$expected=[];foreach($expectedRows as $row)$expected[$row['version']]=$row['sha256'];ksort($expected);
  $actualRows=$db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_ASSOC);$actual=[];foreach($actualRows as $row)$actual[$row['version']]=$row['sha256'];ksort($actual);
  if($actual!==$expected)throw new RuntimeException('Hosted migration predecessor does not match the canonical fifteen-version prefix');
  $hasRuns=(bool)$db->query("SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='canonical_migration_runs'")->fetchColumn();
  if($hasRuns){{$run=$db->prepare('SELECT 1 FROM canonical_migration_runs WHERE version=?');$run->execute(['{target['version']}']);if($run->fetchColumn())throw new RuntimeException('School-type migration already has a run receipt');}}
  $column=$db->query("SELECT COLUMN_TYPE,IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schools' AND COLUMN_NAME='school_type'")->fetch(PDO::FETCH_ASSOC);
  $index=(bool)$db->query("SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schools' AND INDEX_NAME='idx_schools_type' LIMIT 1")->fetchColumn();
  if($column||$index)throw new RuntimeException('School-type schema is partially or unexpectedly present');
  $schoolCount=(int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn();
  $db->exec("ALTER TABLE schools ADD COLUMN school_type ENUM('primary','high_school','combined','college','university') NULL AFTER name, ADD INDEX idx_schools_type (school_type)");
  $db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute(['{target['version']}','{target['sha256']}']);
  if($hasRuns)$db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status,step_count,finished_at) VALUES(?,?,'APPLIED',1,NOW())")->execute(['{target['version']}','{target['sha256']}']);
  $after=$db->query("SELECT COLUMN_TYPE,IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schools' AND COLUMN_NAME='school_type'")->fetch(PDO::FETCH_ASSOC);
  $afterIndex=(bool)$db->query("SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='schools' AND INDEX_NAME='idx_schools_type' LIMIT 1")->fetchColumn();
  $ledger=$db->prepare('SELECT sha256 FROM schema_migrations WHERE version=?');$ledger->execute(['{target['version']}']);
  if(!$after||$after['IS_NULLABLE']!=='YES'||!$afterIndex||$ledger->fetchColumn()!=='{target['sha256']}')throw new RuntimeException('School-type migration readback failed');
  echo json_encode(['status'=>'APPLIED','version'=>'{target['version']}','sha256'=>'{target['sha256']}','predecessor_count'=>count($expectedRows),'existing_school_rows_preserved'=>$schoolCount,'column_type'=>$after['COLUMN_TYPE'],'nullable'=>$after['IS_NULLABLE'],'index_present'=>$afterIndex],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
}}finally{{$q=$db->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}}
'''.encode()

state = {"status": "STARTED", "version": target["version"], "sha256": target["sha256"], "temporary_runner_deleted": False}
try:
    panel.upload_new(document_root, runner_name, runner)
    request = urllib.request.Request(
        "https://academixy.com/" + runner_name,
        headers={"X-Academixy-Migration-Token": token, "User-Agent": "Academixy-school-type-migrator/1"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        result = json.loads(response.read(1024 * 1024))
    if result.get("status") != "APPLIED" or result.get("sha256") != target["sha256"] or not result.get("index_present"):
        raise RuntimeError("Hosted school-type migration result is incomplete")
    state.update({"status": "SCHOOL_TYPE_MIGRATION_APPLIED_AND_VERIFIED", "result": result})
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    try:
        panel.call("Fileman", "delete_file", {"path": document_root + "/" + runner_name})
        state["temporary_runner_deleted"] = True
    finally:
        (evidence / "migration-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
        print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
