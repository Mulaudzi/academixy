"""Deploy the locked API dependency tree and verify every remote file hash."""
import base64
import datetime
import hashlib
import json
from pathlib import Path
import urllib.request
import uuid
import zipfile

from cpanel_deployment import CPanel, ROOT


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-api-dependencies"
evidence.mkdir(parents=True, exist_ok=False)
api_root = ROOT / "api"
files = [api_root / "composer.json", api_root / "composer.lock"]
files.extend(path for path in (api_root / "vendor").rglob("*") if path.is_file())
files = sorted(set(files))
if not (api_root / "vendor" / "autoload.php").is_file():
    raise RuntimeError("Composer autoloader is absent")

manifest = {
    path.relative_to(ROOT).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
    for path in files
}
(evidence / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
archive = evidence / "api-dependencies.zip"
with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
    for path in files:
        bundle.write(path, path.relative_to(ROOT).as_posix())

panel = CPanel()
document_root = "/home/sxndfomx/public_html"
remote_archive = f".academixy-dependencies-{uuid.uuid4().hex}.zip"
probe_name = f".academixy-dependency-readback-{uuid.uuid4().hex}.php"
state = {"status": "STARTED", "files": len(files)}


def save():
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


save()
try:
    panel.upload_new(document_root, remote_archive, archive.read_bytes())
    panel.extract_zip("public_html/" + remote_archive, document_root)
    encoded = base64.b64encode(json.dumps(manifest, separators=(",", ":")).encode()).decode()
    probe = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
$manifest=json_decode(base64_decode('{encoded}'),true,512,JSON_THROW_ON_ERROR);
$root='/home/sxndfomx/public_html/';$mismatches=[];
foreach($manifest as $relative=>$expected){{$path=$root.$relative;$actual=is_file($path)?hash_file('sha256',$path):null;if($actual!==$expected)$mismatches[$relative]=['expected'=>$expected,'actual'=>$actual];}}
require_once $root.'api/vendor/autoload.php';
echo json_encode(['checked'=>count($manifest),'mismatches'=>$mismatches,'phpmailer'=>class_exists('PHPMailer\\\\PHPMailer\\\\PHPMailer')],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''.encode()
    panel.upload_new(document_root, probe_name, probe)
    request = urllib.request.Request(
        "https://academixy.com/" + probe_name,
        headers={"User-Agent": "Academixy-dependency-verifier/1", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(request, timeout=45) as response:
        readback = json.loads(response.read(16 * 1024 * 1024))
    if readback.get("checked") != len(manifest) or readback.get("mismatches") or not readback.get("phpmailer"):
        raise RuntimeError("Remote dependency readback or autoload verification failed")
    state.update({
        "status": "API_DEPENDENCIES_DEPLOYED_AND_BYTE_VERIFIED",
        "archive_sha256": hashlib.sha256(archive.read_bytes()).hexdigest(),
        "manifest_sha256": hashlib.sha256((evidence / "manifest.json").read_bytes()).hexdigest(),
        "remote_readback": readback,
    })
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    deleted = []
    for remote in (document_root + "/" + probe_name, document_root + "/" + remote_archive):
        try:
            panel.call("Fileman", "delete_file", {"path": remote})
            deleted.append(remote.rsplit("/", 1)[-1])
        except BaseException:
            pass
    state["temporary_remote_files_deleted"] = deleted
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
