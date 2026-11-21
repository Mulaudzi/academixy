"""Read-only hosted comparison for the bounded student-onboarding release."""
import datetime
import difflib
import hashlib
import json
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data):
    return hashlib.sha256(data).hexdigest()


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-student-onboarding-preflight"
evidence.mkdir(parents=True, exist_ok=False)
panel = CPanel()
backend_root = "/home/sxndfomx/public_html/api"

remote_controller = panel.call(
    "Fileman", "get_file_content", {"dir": backend_root + "/controllers", "file": "StudentController.php"}
)["content"].encode()
local_controller = (ROOT / "api/controllers/StudentController.php").read_bytes()
(evidence / "rollback-StudentController.php").write_bytes(remote_controller)
(evidence / "student-controller.diff").write_text(
    "".join(
        difflib.unified_diff(
            remote_controller.decode("utf-8").splitlines(keepends=True),
            local_controller.decode("utf-8").splitlines(keepends=True),
            fromfile="hosted/StudentController.php",
            tofile="candidate/StudentController.php",
        )
    ),
    encoding="utf-8",
)

services = panel.listing(backend_root + "/services")
json_service_present = any(item.get("file") == "JsonTextField.php" for item in services)
remote_json_service_hash = None
if json_service_present:
    remote_json_service = panel.call(
        "Fileman", "get_file_content", {"dir": backend_root + "/services", "file": "JsonTextField.php"}
    )["content"].encode()
    (evidence / "rollback-JsonTextField.php").write_bytes(remote_json_service)
    remote_json_service_hash = digest(remote_json_service)

latest_manifest = json.loads(
    (ROOT / "storage/deployments/20261119T132835Z-current-release/manifest.json").read_text(encoding="utf-8")
)
remote_index = urllib.request.urlopen("https://academixy.com/index.html", timeout=30).read()
(evidence / "rollback-index.html").write_bytes(remote_index)
cpanel_index = panel.call("Fileman", "get_file_content", {"dir": "/home/sxndfomx/public_html", "file": "index.html"})["content"].encode()
(evidence / "cpanel-index-content.html").write_bytes(cpanel_index)
current_index = (ROOT / "dist/index.html").read_bytes()
current_assets = sorted((ROOT / "dist/assets").glob("index-*.js"))
if len(current_assets) != 1:
    raise RuntimeError("Expected exactly one compiled application index asset")

state = {
    "status": "READ_ONLY_PREFLIGHT_COMPLETE",
    "scope": "Student JSON-text boundary and Classes label only; no writes",
    "evidence": str(evidence),
    "student_controller": {
        "hosted_sha256": digest(remote_controller),
        "candidate_sha256": digest(local_controller),
        "diff_lines": len((evidence / "student-controller.diff").read_text(encoding="utf-8").splitlines()),
    },
    "json_text_service": {
        "hosted_present": json_service_present,
        "hosted_sha256": remote_json_service_hash,
        "candidate_sha256": digest((ROOT / "api/services/JsonTextField.php").read_bytes()),
    },
    "frontend": {
        "hosted_index_sha256": digest(remote_index),
        "cpanel_index_sha256": digest(cpanel_index),
        "cpanel_and_public_equal": cpanel_index == remote_index,
        "previous_manifest_index_sha256": latest_manifest["index.html"]["sha256"],
        "candidate_index_sha256": digest(current_index),
        "candidate_asset": current_assets[0].name,
        "candidate_asset_sha256": digest(current_assets[0].read_bytes()),
    },
}
(evidence / "preflight.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
print(json.dumps(state, indent=2))
