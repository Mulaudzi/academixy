"""Deploy and verify the current registration controller as a one-file delta."""
import datetime
import hashlib
import json

from cpanel_deployment import CPanel, ROOT

stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-registration-controller"
evidence.mkdir(parents=True, exist_ok=False)
source = ROOT / "api" / "controllers" / "RegistrationController.php"
content = source.read_bytes()
expected = hashlib.sha256(content).hexdigest()
panel = CPanel()
remote_dir = "/home/sxndfomx/public_html/api/controllers"
before = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": source.name})["content"].encode()
(evidence / "rollback-RegistrationController.php").write_bytes(before)
state = {"status": "STARTED", "target": remote_dir + "/" + source.name, "sha256": expected}
try:
    panel.upload_new(remote_dir, source.name, content, overwrite=True)
    after = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": source.name})["content"].encode()
    if hashlib.sha256(after).hexdigest() != expected:
        raise RuntimeError("Remote registration controller byte verification failed")
    state["status"] = "REGISTRATION_CONTROLLER_DEPLOYED_AND_BYTE_VERIFIED"
    state["rollback_sha256"] = hashlib.sha256(before).hexdigest()
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
