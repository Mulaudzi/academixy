"""Publish the inert registration validator dependency before controller activation."""
import datetime
import hashlib
import json
import urllib.request

from cpanel_deployment import CPanel, ROOT

stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/deployments" / f"{stamp}-registration-validator"
evidence.mkdir(parents=True, exist_ok=False)
source = ROOT / "api/services/RegistrationValidator.php"
content = source.read_bytes()
expected = hashlib.sha256(content).hexdigest()
remote_dir = "/home/sxndfomx/public_html/api/services"
remote_path = remote_dir + "/RegistrationValidator.php"
panel = CPanel()
existing = {item.get("file") for item in panel.listing(remote_dir)}
state = {"status": "STARTED", "preexisting": "RegistrationValidator.php" in existing, "sha256": expected}
try:
    if state["preexisting"]:
        before = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": "RegistrationValidator.php"})["content"].encode()
        (evidence / "rollback-RegistrationValidator.php").write_bytes(before)
    panel.upload_new(remote_dir, "RegistrationValidator.php", content, overwrite=state["preexisting"])
    after = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": "RegistrationValidator.php"})["content"].encode()
    if hashlib.sha256(after).hexdigest() != expected:
        raise RuntimeError("Registration validator byte verification failed")
    with urllib.request.urlopen("https://academixy.com/api/health", timeout=30) as response:
        health = response.status
    if health != 200:
        raise RuntimeError("API health failed after inert dependency publication")
    state.update({"status": "REGISTRATION_VALIDATOR_DEPLOYED_AND_BYTE_VERIFIED", "health": health})
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
