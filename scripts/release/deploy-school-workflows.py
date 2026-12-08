"""Publish the reviewed school workflow backend without changing provider flags."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
LIVE = "/home/sxndfomx/public_html/api"
PRIVATE = "/home/sxndfomx/academixy-private-config"
ORIGIN = "https://academixy.com"
PREVIOUS_MANIFEST_SHA = "5cff4497bdfdb9f5dcd5588fab13283fe8ad4d1794e5a2e166eaeaa4fcf16bc4"
MANIFEST_SHA = "e192708c06adebc1780242c9ea123dbbc01b5a64d4657945f21c92dff2ca93a6"
FILES = (
    "services/DomainEventService.php", "services/MessageTemplateValidator.php",
    "services/ProviderDisableGuard.php", "middleware/RBACMiddleware.php",
    "controllers/OpportunityController.php", "controllers/CommunicationController.php", "routes/api.php",
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--resume-verified-stage", action="store_true")
    args = parser.parse_args()
    candidate = ROOT / "storage/deployments/school-workflows-candidate-7a3d22e6231a"
    raw = (candidate / "manifest.json").read_bytes()
    if sha(raw) != MANIFEST_SHA:
        raise RuntimeError("reviewed_manifest_changed")
    manifest = json.loads(raw)["files"]
    if set(manifest) != set(FILES):
        raise RuntimeError("file_allowlist_changed")
    payloads = {path: (candidate / path).read_bytes() for path in FILES}
    if any(sha(data) != manifest[path]["candidate"] for path, data in payloads.items()):
        raise RuntimeError("candidate_bytes_changed")
    panel = CPanel(args.config)
    if panel.base != ORIGIN + ":2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("wrong_hosting_account")

    def read(parent, name):
        return panel.call("Fileman", "get_file_content", {"dir": parent, "file": name})["content"].encode()

    def current(path, absent=False):
        parent, name = path.rsplit("/", 1)
        directory = LIVE + "/" + parent
        if absent and not any(row.get("file") == name for row in panel.listing(directory)):
            return None
        return read(directory, name)

    def probe(path, post=False):
        request = Request(ORIGIN + path, data=b"{}" if post else None,
                          headers={"Content-Type": "application/json", "Cache-Control": "no-cache"})
        try:
            response = panel.opener.open(request, timeout=15)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read(32768)

    def disabled():
        result = {}
        for route in ("messaging/send", "communication/bulk-send", "campaigns/0/send", "credits/purchase"):
            status, body = probe("/api/" + route, post=True)
            result[route] = status == 503 and json.loads(body).get("code") == "MODULE_DISABLED"
        return result

    nonce = uuid.uuid4().hex[:14]
    run = ROOT / "storage/deployments" / ("school-workflows-release-" + nonce)
    run.mkdir()
    backup_dir = "school-workflows-before-" + nonce

    def record(name, value):
        with (run / name).open("x", encoding="utf-8") as stream:
            json.dump(value, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())

    attempted = []
    original = {}
    diagnostics = {}
    try:
        guard_before = disabled()
        if not all(guard_before.values()):
            raise RuntimeError("sending_preflight_failed")
        if args.resume_verified_stage:
            previous = ROOT / "storage/deployments/school-workflows-release-ffc1991311bf47"
            prior = json.loads((previous / "result.json").read_text())
            prior_intent = json.loads((previous / "intent.json").read_text())
            backup_dir = prior["private_rollback"]
            recovery = json.loads((previous / "targeted-recovery.json").read_text())
            if (prior_intent["candidate_manifest"] != PREVIOUS_MANIFEST_SHA or not prior.get("route_rollback_verified")
                    or recovery != {"rollback_files": ["controllers/CommunicationController.php"], "ping_http": 200}
                    or backup_dir != "school-workflows-before-ffc1991311bf47"):
                raise RuntimeError("unverified_previous_stage")
        for path in FILES:
            expected = manifest[path]["live_before"]
            value = current(path, absent=expected is None)
            if args.resume_verified_stage and path not in ("routes/api.php", "controllers/CommunicationController.php"):
                if value != payloads[path]:
                    raise RuntimeError("staged_file_drift")
                if expected is not None:
                    name = path.replace("/", "--") + ".b64"
                    backup = base64.b64decode(read(PRIVATE + "/" + backup_dir, name).strip(), validate=True)
                    if sha(backup) != expected:
                        raise RuntimeError("rollback_readback_failed")
                continue
            if (sha(value) if value is not None else None) != expected:
                raise RuntimeError("live_baseline_drift")
            original[path] = value
        record("intent.json", {"candidate_manifest": MANIFEST_SHA, "files": manifest,
                              "private_rollback": backup_dir, "sending_preflight": guard_before})
        if not args.resume_verified_stage:
            panel.mkdir(PRIVATE, backup_dir, permissions="0700")
        for path, value in original.items():
            if value is None:
                continue
            name = path.replace("/", "--") + ".b64"
            if not args.resume_verified_stage:
                panel.upload_new(PRIVATE + "/" + backup_dir, name, base64.b64encode(value), overwrite=False)
            if base64.b64decode(read(PRIVATE + "/" + backup_dir, name).strip(), validate=True) != value:
                raise RuntimeError("rollback_readback_failed")
        print(json.dumps({"status": "PRIVATE_ROLLBACK_VERIFIED", "evidence": str(run)}), flush=True)

        for path, value in payloads.items():
            if path not in original:
                continue
            if current(path, absent=original[path] is None) != original[path]:
                raise RuntimeError("live_baseline_changed_during_publish")
            parent, name = path.rsplit("/", 1)
            attempted.append(path)
            panel.upload_new(LIVE + "/" + parent, name, value, overwrite=original[path] is not None)
            if current(path) != value:
                raise RuntimeError("uploaded_bytes_not_verified")
            if probe("/api/ping")[0] != 200:
                raise RuntimeError("api_ping_failed_after_publish")
        guard_after = disabled()
        apis = {}
        for endpoint in ("templates", "templates/placeholders", "communication/delivery-status",
                         "communication/recipients/options", "logs/sms?limit=100", "logs/email?limit=100",
                         "opportunities?limit=50&page=1"):
            for attempt in range(3):
                status, body = probe("/api/" + endpoint)
                try:
                    response = json.loads(body)
                except ValueError:
                    response = {}
                apis[endpoint] = status == 401 and response.get("success") is False
                diagnostics[endpoint] = {"http": status, "json_object": bool(response),
                                         "module_disabled": response.get("code") == "MODULE_DISABLED"}
                if apis[endpoint] or status == 500:
                    break
                time.sleep(1)
        pages = {}
        for page in ("templates", "bulk-messaging", "notification-logs", "opportunities"):
            status, body = probe("/dashboard/" + page)
            pages[page] = status == 200 and b'id="root"' in body
            diagnostics[page] = {"page_http": status, "root": b'id="root"' in body}
        diagnostics["sending_blocked"] = guard_after
        if not all([*guard_after.values(), *apis.values(), *pages.values()]):
            raise RuntimeError("live_workflow_smoke_failed")
        result = {"status": "DEPLOYED_VERIFIED", "files_verified": list(FILES), "files_uploaded": attempted, "anonymous_api_authentication": apis,
                  "public_page_shells": pages, "sending_blocked": guard_after, "private_rollback": backup_dir}
    except Exception as error:
        result = {"status": "STOPPED_RECONCILE", "attempted": attempted,
                  "error_type": type(error).__name__, "private_rollback": backup_dir, "diagnostics": diagnostics}
        if isinstance(error, RuntimeError) and str(error) in {
            "sending_preflight_failed", "live_baseline_drift", "rollback_readback_failed",
            "live_baseline_changed_during_publish", "uploaded_bytes_not_verified", "live_workflow_smoke_failed",
            "unverified_previous_stage", "staged_file_drift", "api_ping_failed_after_publish",
        }:
            result["failure"] = str(error)
        if attempted:
            result["readback"] = {}
            for path in attempted:
                try:
                    value = current(path, absent=True)
                    result["readback"][path] = "candidate" if value == payloads[path] else (
                        "original" if value == original[path] else "unexpected")
                except Exception:
                    result["readback"][path] = "unavailable"
            result["restored"] = {}
            for path in reversed(attempted):
                if original[path] is None or result["readback"].get(path) != "candidate":
                    continue
                try:
                    parent, name = path.rsplit("/", 1)
                    previous = original[path]
                    panel.upload_new(LIVE + "/" + parent, name, previous, overwrite=True)
                    result["restored"][path] = current(path) == previous
                except Exception:
                    result["restored"][path] = False
    record("result.json", result)
    print(json.dumps({"evidence": str(run), **result}), flush=True)
    return 0 if result["status"] == "DEPLOYED_VERIFIED" else 1


if __name__ == "__main__":
    raise SystemExit(main())
