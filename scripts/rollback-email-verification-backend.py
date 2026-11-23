"""Restore every backend file touched by the halted 20261123T134531Z release."""
import hashlib
import json
import argparse
from pathlib import Path
import sys
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cpanel_deployment import CPanel, ROOT

parser = argparse.ArgumentParser()
parser.add_argument("evidence_name", nargs="?", default="20261123T134531Z-email-verification")
args = parser.parse_args()
if "/" in args.evidence_name or "\\" in args.evidence_name or ".." in args.evidence_name:
    raise RuntimeError("Evidence directory name required")
evidence = ROOT / "storage/deployments" / args.evidence_name
deployment = json.loads((evidence / "deployment-state.json").read_text(encoding="utf-8"))
manifest = json.loads((evidence / "manifest.json").read_text(encoding="utf-8"))
targets = [item for item in deployment.get("uploaded", []) if item.startswith("api/")]
panel = CPanel()
state = {"status": "STARTED", "restored": [], "health": None}
try:
    for relative in reversed(targets):
        remote_dir, filename = ("/home/sxndfomx/public_html/" + relative).rsplit("/", 1)
        if manifest.get(relative, {}).get("preexisting") is False:
            panel.call("Fileman", "delete_file", {"path": remote_dir + "/" + filename})
            if filename in {item.get("file") for item in panel.listing(remote_dir)}:
                raise RuntimeError(f"New dependency rollback deletion failed: {relative}")
            state["restored"].append(relative + " (removed new file)")
            continue
        rollback = evidence / ("rollback-" + relative.replace("/", "__"))
        content = rollback.read_bytes()
        panel.upload_new(remote_dir, filename, content, overwrite=True)
        remote = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": filename})["content"].encode()
        if hashlib.sha256(remote).digest() != hashlib.sha256(content).digest():
            raise RuntimeError(f"Rollback byte verification failed: {relative}")
        state["restored"].append(relative)
    with urllib.request.urlopen("https://academixy.com/api/health", timeout=30) as response:
        state["health"] = response.status
    if state["health"] != 200:
        raise RuntimeError("API health did not recover after rollback")
    state["status"] = "HALTED_BACKEND_RELEASE_ROLLED_BACK_AND_HEALTH_VERIFIED"
except BaseException as error:
    state.update({"status": "ROLLBACK_STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    (evidence / "rollback-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
    print(json.dumps(state, indent=2), flush=True)
