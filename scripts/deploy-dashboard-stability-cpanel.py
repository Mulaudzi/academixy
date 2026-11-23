"""Deploy the fatal-response guard to the proven hosted API entry point."""
from __future__ import annotations

import datetime as dt
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import urllib.error
import urllib.request

from cpanel_deployment import CPanel, ROOT


parser = argparse.ArgumentParser()
parser.add_argument("--prepare-only", action="store_true")
args = parser.parse_args()


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def public_json(path: str) -> tuple[int, object]:
    request = urllib.request.Request(
        "https://academixy.com" + path,
        headers={"Accept": "application/json", "Cache-Control": "no-cache", "User-Agent": "Academixy-dashboard-stability/1"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read(1024 * 1024))
    except urllib.error.HTTPError as error:
        body = error.read(1024 * 1024)
        return error.code, json.loads(body) if body else None


stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-dashboard-stability-api"
evidence.mkdir(parents=True, exist_ok=False)
state = {"status": "STARTED", "uploaded": [], "verified": [], "rolled_back": [], "public_checks": []}
panel = CPanel()
directory = "/home/sxndfomx/public_html/api"
filename = "index.php"
before = b""

guard = b"""// Dependency/startup fatals occur before the normal route-level Throwable catch.
// Always turn that failure class into a safe JSON response for the browser.
register_shutdown_function(static function (): void {
    $error = error_get_last();
    if (!$error || !in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) return;
    while (ob_get_level() > 0) ob_end_clean();
    if (!headers_sent()) header('Content-Type: application/json; charset=UTF-8');
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'The service could not complete this request. Please try again.',
        'data' => null,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
});
"""

try:
    pre_status, pre_body = public_json("/api/health")
    if pre_status != 200 or not isinstance(pre_body, dict):
        raise RuntimeError("Hosted API was not healthy before the stability delta")
    state["public_checks"].append({"check": "pre_health", "status": pre_status})

    before = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})["content"].encode()
    (evidence / "rollback-api-index.php").write_bytes(before)
    newline = b"\r\n" if b"\r\n" in before else b"\n"
    anchor = b"ob_start();" + newline
    if before.count(anchor) != 1 or b"register_shutdown_function(static function" in before:
        raise RuntimeError("Hosted API entry-point anchor changed or guard already exists")
    candidate = before.replace(anchor, anchor + guard.replace(b"\n", newline), 1)
    candidate_path = evidence / "candidate-api-index.php"
    candidate_path.write_bytes(candidate)
    lint = subprocess.run(["php", "-l", str(candidate_path)], capture_output=True, text=True)
    if lint.returncode != 0:
        raise RuntimeError("Hosted API candidate failed PHP syntax validation")
    manifest = {
        "api/index.php": {
            "before_sha256": digest(before),
            "candidate_sha256": digest(candidate),
            "bytes": len(candidate),
        }
    }
    (evidence / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    if args.prepare_only:
        state.update({"status": "PREPARED_NOT_DEPLOYED", "manifest_sha256": digest((evidence / "manifest.json").read_bytes())})
        raise SystemExit(0)

    panel.upload_new(directory, filename, candidate, overwrite=True)
    state["uploaded"].append("api/index.php")
    after = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})["content"].encode()
    if digest(after) != digest(candidate):
        raise RuntimeError("Hosted API entry point failed byte verification")
    state["verified"].append("api/index.php")

    health_status, health_body = public_json("/api/health")
    if health_status != 200 or not isinstance(health_body, dict):
        raise RuntimeError("Hosted API health verification failed")
    state["public_checks"].append({"check": "post_health", "status": health_status})
    for path in ("/api/reports/core", "/api/classes?limit=50&page=1", "/api/attendance?limit=50&page=1&date=", "/api/parents?limit=50&page=1"):
        status, body = public_json(path)
        if status != 401 or not isinstance(body, dict) or body.get("success") is not False:
            raise RuntimeError(f"Unauthenticated JSON contract failed: {path}")
        state["public_checks"].append({"check": path, "status": status, "json": True})
    state.update({"status": "DASHBOARD_STABILITY_API_DEPLOYED_AND_VERIFIED", "manifest_sha256": digest((evidence / "manifest.json").read_bytes())})
except BaseException as error:
    if not isinstance(error, SystemExit) and state["uploaded"] and before:
        try:
            panel.upload_new(directory, filename, before, overwrite=True)
            restored = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})["content"].encode()
            if digest(restored) != digest(before):
                raise RuntimeError("Rollback byte verification failed")
            state["rolled_back"].append("api/index.php")
        except BaseException as rollback_error:
            state["rollback_error"] = str(rollback_error)
    if not isinstance(error, SystemExit):
        state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
