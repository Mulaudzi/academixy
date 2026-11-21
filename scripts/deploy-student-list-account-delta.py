"""Deploy the school-scoped student list account projection with rollback evidence."""
import datetime
import hashlib
import json
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data):
    return hashlib.sha256(data).hexdigest()


before_hash = "66f76d8fdfdfe218399c3b9e11a806db7128a1e97a1da2fae54c401c9d9c852c"
candidate_hash = "f78eb6c7838b852e456ad2b9fa695fbc4a1275ccda62bc57610342c9e07b1610"
stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/deployments" / f"{stamp}-student-list-account-delta"
evidence.mkdir(parents=True, exist_ok=False)
state = {"status": "STARTED", "scope": "Student list email/phone projection only", "uploaded": [], "verified": []}


def save():
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


save()
panel = CPanel()
remote_dir = "/home/sxndfomx/public_html/api/controllers"
source = ROOT / "api/controllers/StudentController.php"
candidate = source.read_bytes()
try:
    if digest(candidate) != candidate_hash:
        raise RuntimeError("Local StudentController drifted before upload")
    before = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": source.name})["content"].encode()
    if digest(before) != before_hash:
        raise RuntimeError("Hosted StudentController drifted before upload")
    (evidence / "rollback-StudentController.php").write_bytes(before)
    (evidence / "manifest.json").write_text(json.dumps({
        "api/controllers/StudentController.php": {"before_sha256": before_hash, "after_sha256": candidate_hash, "bytes": len(candidate)}
    }, indent=2), encoding="utf-8")
    panel.upload_new(remote_dir, source.name, candidate, overwrite=True)
    state["uploaded"].append("api/controllers/StudentController.php")
    save()
    after = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": source.name})["content"].encode()
    if digest(after) != candidate_hash:
        raise RuntimeError("Remote StudentController byte verification failed")
    state["verified"].append("api/controllers/StudentController.php")
    with urllib.request.urlopen("https://academixy.com/api/health", timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"Hosted API health returned {response.status}")
    state["verified"].append("api_health_200")
    state.update({
        "status": "STUDENT_LIST_ACCOUNT_DELTA_DEPLOYED_AND_BYTE_VERIFIED",
        "completed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "manifest_sha256": digest((evidence / "manifest.json").read_bytes()),
    })
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    if hasattr(error, "api_response"):
        state["api_response"] = error.api_response
    raise
finally:
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
