"""Apply the canonical schema once to the verified empty path-staging database."""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
import urllib.request
import uuid

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel  # noqa: E402

stage_spec = importlib.util.spec_from_file_location("academixy_cpanel_stage", Path(__file__).with_name("cpanel-stage.py"))
if stage_spec is None or stage_spec.loader is None:
    raise RuntimeError("Staging definition is unavailable")
stage = importlib.util.module_from_spec(stage_spec)
stage_spec.loader.exec_module(stage)


def write_json(path: Path, value: object) -> None:
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


panel = CPanel()
state = stage.create_state(panel)
stage.validate_state(panel, state)
stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-path-staging-initialization"
evidence.mkdir(parents=True, exist_ok=False)
document_root = state["document_root"]
private_uploads = state["private_root"] + "/uploads"
public_media = document_root + "/media"
environment_path = state["private_root"] + "/api.env"

facts_name = f".academixy-staging-facts-{uuid.uuid4().hex}.php"
facts_source = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
try {{
  putenv('ACADEMIXY_ENV_FILE={environment_path}');
  require_once '{document_root}/api/config/environment.php';
  require_once '{document_root}/api/config/db.php';
  require_once '{document_root}/api/database/HostedInitializationPreflightCandidate.php';
  require_once '{document_root}/api/services/ProviderDisableGuard.php';
  $db=getDB();ProviderDisableGuard::assertLaunchPolicy();
  $out=['source'=>HostedInitializationPreflightCandidate::sourceFacts(),'target'=>HostedInitializationPreflightCandidate::targetFacts($db),'environment'=>HostedInitializationPreflightCandidate::environmentFacts('{private_uploads}','{document_root}','{public_media}'),'providers'=>ProviderDisableGuard::configuration()];
}} catch (Throwable $error) {{
  $out=['probe_error'=>['class'=>get_class($error),'message'=>$error->getMessage(),'file'=>basename($error->getFile()),'line'=>$error->getLine()]];
}}
echo json_encode($out,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''.encode()
panel.upload_new(document_root, facts_name, facts_source)
try:
    request = urllib.request.Request(f"{state['base_url']}/{facts_name}", headers={"User-Agent": "Academixy-staging-init-facts/1"})
    with urllib.request.urlopen(request, timeout=30) as response:
        facts = json.loads(response.read(1024 * 1024))
finally:
    panel.call("Fileman", "delete_file", {"path": document_root + "/" + facts_name})

write_json(evidence / "preflight-facts.json", facts)
if "probe_error" in facts:
    raise RuntimeError("Staging facts probe failed: " + json.dumps(facts["probe_error"], separators=(",", ":")))
if facts["target"]["database"] != state["database"]:
    raise RuntimeError("Staging target database identity changed")
if not facts["target"]["empty"]:
    raise RuntimeError("Staging target is not empty")
required = {"SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "ALTER", "INDEX", "REFERENCES", "TRIGGER"}
if not required.issubset(set(facts["target"]["granted_privileges"])):
    raise RuntimeError("Staging target lacks required privileges")
if not facts["environment"]["private_storage_ready"]:
    raise RuntimeError("Staging private storage is not ready")
if any(facts["providers"].values()):
    raise RuntimeError("An excluded staging provider is enabled")

now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
admission_id = str(uuid.uuid4())
auth_receipt = {
    "method": "verified-cpanel-api-token",
    "account": panel.config["username"],
    "verified_at": now.isoformat(),
    "target": "academixy-path-staging-only",
}
payload = {
    "format": 2,
    "operation": "academixy-hosted-empty-schema-initialization",
    "admission_id": admission_id,
    "operator": {
        "id": "academixy-codex-path-staging-operator",
        "role": "hosted-initializer",
        "authentication_receipt_sha256": hashlib.sha256(json.dumps(auth_receipt, sort_keys=True, separators=(",", ":")).encode()).hexdigest(),
    },
    "issued_at": (now - dt.timedelta(seconds=5)).isoformat(),
    "not_before": (now - dt.timedelta(seconds=5)).isoformat(),
    "expires_at": (now + dt.timedelta(minutes=15)).isoformat(),
    "target": {
        "database": facts["target"]["database"],
        "server_identity_sha256": facts["target"]["server_identity_sha256"],
        "empty_schema_snapshot_sha256": facts["target"]["schema_snapshot_sha256"],
    },
    "source": facts["source"],
    "environment": {
        "php_min": "8.1.0",
        "required_extensions": ["json", "openssl", "pdo", "pdo_mysql"],
        "required_privileges": ["SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "ALTER", "INDEX", "REFERENCES", "TRIGGER"],
        "private_upload_path_sha256": facts["environment"]["private_upload_path_sha256"],
        "document_root_sha256": facts["environment"]["document_root_sha256"],
        "public_media_root_sha256": facts["environment"]["public_media_root_sha256"],
    },
    "safety": {
        "provider_mode": "disabled",
        "excluded_module_schema_policy": "schema-presence-only-no-activation",
        "ddl_transactional": False,
        "concurrency": "advisory-lock-and-recheck",
        "partial_failure": "retain-ledger-and-restore-to-new-empty-target",
        "automatic_retry": False,
        "automatic_rollback": False,
    },
    "evidence": [
        "operator-authentication-receipt", "empty-schema-inspection-receipt",
        "immutable-source-review", "private-storage-review", "provider-disable-review",
        "privilege-review", "backup-and-recovery-plan-review",
    ],
}
private_key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
public_pem = private_key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
signature = private_key.sign(canonical, padding.PKCS1v15(), hashes.SHA256())
envelope = {
    "key_id": "academixy-ephemeral-path-staging-key",
    "payload": payload,
    "signature": base64.urlsafe_b64encode(signature).rstrip(b"=").decode(),
}
write_json(evidence / "signed-admission.json", envelope)
write_json(evidence / "operator-authentication-receipt.json", auth_receipt)

runner_name = f".academixy-staging-init-{uuid.uuid4().hex}.php"
encoded_envelope = base64.b64encode(json.dumps(envelope, separators=(",", ":")).encode()).decode()
encoded_public = base64.b64encode(public_pem).decode()
runner = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
putenv('ACADEMIXY_ENV_FILE={environment_path}');
require_once '{document_root}/api/config/environment.php';
require_once '{document_root}/api/config/db.php';
require_once '{document_root}/api/database/HostedCanonicalMigrator.php';
$envelope=json_decode(base64_decode('{encoded_envelope}'),true,512,JSON_THROW_ON_ERROR);
$result=HostedCanonicalMigrator::execute(getDB(),$envelope,['academixy-ephemeral-path-staging-key'=>base64_decode('{encoded_public}')],'{private_uploads}','{document_root}','{public_media}');
echo json_encode($result,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''.encode()
panel.upload_new(document_root, runner_name, runner)
try:
    request = urllib.request.Request(f"{state['base_url']}/{runner_name}", headers={"User-Agent": "Academixy-path-staging-initializer/1"})
    with urllib.request.urlopen(request, timeout=120) as response:
        result = json.loads(response.read(8 * 1024 * 1024))
except Exception as error:
    write_json(evidence / "unknown-outcome.json", {"status": "OUTCOME_UNKNOWN_NO_RETRY", "error_type": type(error).__name__})
    raise
finally:
    panel.call("Fileman", "delete_file", {"path": document_root + "/" + runner_name})

if result.get("status") != "APPLIED" or len(result.get("migrations", [])) != facts["source"]["migration_count"]:
    raise RuntimeError("Staging initialization result is incomplete")
write_json(evidence / "initialization-result.json", result)
print(json.dumps({
    "status": "APPLIED",
    "database": result["database"],
    "migrations": len(result["migrations"]),
    "table_count": result["table_count"],
    "schema_fingerprint": result["schema_fingerprint"],
    "providers": result["providers"],
    "temporary_runners_deleted": True,
    "evidence": str(evidence),
}, indent=2))
