"""Restore the two files touched by the halted 20261123T134112Z release."""
import hashlib
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cpanel_deployment import CPanel, ROOT

evidence = ROOT / "storage/deployments/20261123T134112Z-email-verification"
targets = {
    "api/middleware/AuthMiddleware.php": evidence / "rollback-api__middleware__AuthMiddleware.php",
    "api/config/email.php": evidence / "rollback-api__config__email.php",
}
panel = CPanel()
state = {"status": "STARTED", "restored": []}
try:
    for relative, rollback in targets.items():
        content = rollback.read_bytes()
        remote_dir, filename = ("/home/sxndfomx/public_html/" + relative).rsplit("/", 1)
        panel.upload_new(remote_dir, filename, content, overwrite=True)
        remote = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": filename})["content"].encode()
        if hashlib.sha256(remote).digest() != hashlib.sha256(content).digest():
            raise RuntimeError(f"Rollback byte verification failed: {relative}")
        state["restored"].append(relative)
    state["status"] = "PARTIAL_RELEASE_ROLLED_BACK_AND_BYTE_VERIFIED"
except BaseException as error:
    state.update({"status": "ROLLBACK_STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    (evidence / "rollback-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
    print(json.dumps(state, indent=2), flush=True)
