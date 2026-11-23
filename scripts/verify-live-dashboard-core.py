"""Activate one synthetic signup in-memory and verify live dashboard API contracts."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import secrets
import string
import os
import subprocess
import urllib.error
import urllib.request
import uuid

from cpanel_deployment import CPanel, ROOT


def post(path: str, payload: dict, token: str | None = None) -> tuple[int, object]:
    headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Academixy-live-dashboard-core/1"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request("https://academixy.com/api" + path, data=json.dumps(payload).encode(), method="POST", headers=headers)
    return send(request)


def get(path: str, token: str) -> tuple[int, object]:
    request = urllib.request.Request(
        "https://academixy.com/api" + path,
        headers={"Authorization": "Bearer " + token, "Accept": "application/json", "Cache-Control": "no-cache", "User-Agent": "Academixy-live-dashboard-core/1"},
    )
    return send(request)


def send(request: urllib.request.Request) -> tuple[int, object]:
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return response.status, json.loads(response.read(2 * 1024 * 1024))
    except urllib.error.HTTPError as error:
        body = error.read(2 * 1024 * 1024)
        return error.code, json.loads(body) if body else None


stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "checkpoints" / f"{stamp}-live-dashboard-core"
evidence.mkdir(parents=True, exist_ok=False)
suffix = stamp.replace("T", "").replace("Z", "") + secrets.token_hex(3)
email = f"dashboard-core-{suffix}@example.test"
password = "D9!" + "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(29))
panel = CPanel()
runner_name = f".academixy-dashboard-verify-{uuid.uuid4().hex}.php"
runner_token = secrets.token_urlsafe(48)
runner_hash = hashlib.sha256(runner_token.encode()).hexdigest()
runner_deleted = False
result = {"status": "STARTED", "synthetic_email": email, "checks": [], "temporary_runner_deleted": False, "password_persisted": False, "tokens_persisted": False}

try:
    registration = {
        "subscription_tier": "essential", "first_name": "Synthetic", "last_name": "Dashboard Core",
        "email": email, "password": password, "phone": "+27820000000",
        "school_name": f"Dashboard Core {suffix}", "school_type": "primary", "province": "Gauteng",
        "city": "Synthetic City", "address": "Synthetic dashboard verification record",
        "school_phone": "+27820000000", "principal_name": "Synthetic Principal", "student_count": "1-100",
    }
    register_status, register_body = post("/auth/register", registration)
    if register_status != 201 or not isinstance(register_body, dict) or register_body.get("success") is not True:
        raise RuntimeError(f"Synthetic registration failed: {register_status}")
    user_id = int(register_body["data"]["user_id"])
    school_id = int(register_body["data"]["school_id"])
    result.update({"user_id": user_id, "school_id": school_id})
    result["checks"].append({"check": "registration_pending", "status": register_status})

    runner = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
if(!hash_equals('{runner_hash}',hash('sha256',$_SERVER['HTTP_X_ACADEMIXY_TEST_TOKEN']??''))){{http_response_code(404);exit;}}
require_once '/home/sxndfomx/public_html/api/config/environment.php';require_once '/home/sxndfomx/public_html/api/config/db.php';require_once '/home/sxndfomx/public_html/api/middleware/AuthMiddleware.php';
$q=getDB()->prepare("SELECT id,email,status FROM users WHERE id=? AND email=? AND school_id=?");$q->execute([{user_id},{json.dumps(email)},{school_id}]);$user=$q->fetch(PDO::FETCH_ASSOC);
if(!$user||$user['status']!=='pending'){{http_response_code(409);echo json_encode(['success'=>false]);exit;}}
echo json_encode(['success'=>true,'token'=>AuthMiddleware::generateEmailVerificationToken($user['id'],$user['email'])]);
'''.encode()
    root = "/home/sxndfomx/public_html"
    panel.upload_new(root, runner_name, runner)
    runner_request = urllib.request.Request("https://academixy.com/" + runner_name, headers={"X-Academixy-Test-Token": runner_token, "Accept": "application/json"})
    with urllib.request.urlopen(runner_request, timeout=30) as response:
        runner_body = json.loads(response.read(1024 * 1024))
    verification_token = runner_body.get("token") if isinstance(runner_body, dict) else None
    if not isinstance(verification_token, str) or not verification_token:
        raise RuntimeError("Synthetic verification token was not generated")
    panel.call("Fileman", "delete_file", {"path": root + "/" + runner_name})
    runner_deleted = True
    result["temporary_runner_deleted"] = True

    verify_status, verify_body = post("/auth/verify-email", {"token": verification_token})
    verification_token = None
    if verify_status != 200 or not isinstance(verify_body, dict) or verify_body.get("success") is not True:
        raise RuntimeError(f"Synthetic verification failed: {verify_status}")
    result["checks"].append({"check": "email_verification", "status": verify_status})

    login_status, login_body = post("/auth/login", {"email": email, "password": password})
    if login_status != 200 or not isinstance(login_body, dict) or login_body.get("success") is not True:
        raise RuntimeError(f"Synthetic login failed: {login_status}")
    access_token = login_body.get("data", {}).get("token")
    if not isinstance(access_token, str) or not access_token:
        raise RuntimeError("Synthetic login returned no access token")
    result["checks"].append({"check": "verified_login", "status": login_status})

    for path in ("/reports/core", "/classes?limit=50&page=1", "/attendance?limit=50&page=1&date=", "/parents?limit=50&page=1"):
        status, body = get(path, access_token)
        if status != 200 or not isinstance(body, dict) or body.get("success") is not True:
            raise RuntimeError(f"Authenticated dashboard contract failed: {path} ({status})")
        result["checks"].append({"check": path, "status": status, "json": True})
    browser_environment = os.environ.copy()
    browser_environment["ACADEMIXY_TEST_ACCESS_TOKEN"] = access_token
    browser = subprocess.run(
        ["node", "scripts/verify-live-dashboard-browser.mjs", str(evidence)],
        cwd=ROOT,
        env=browser_environment,
        capture_output=True,
        text=True,
    )
    browser_environment.pop("ACADEMIXY_TEST_ACCESS_TOKEN", None)
    if browser.returncode != 0:
        raise RuntimeError("Live dashboard browser verification failed")
    browser_result = json.loads((evidence / "browser-result.json").read_text(encoding="utf-8"))
    result["browser"] = {
        "status": browser_result.get("status"),
        "pages": browser_result.get("pages", []),
        "api_response_count": len(browser_result.get("apiResponses", [])),
        "console_error_count": len(browser_result.get("consoleErrors", [])),
        "failed_request_count": len(browser_result.get("failedRequests", [])),
    }
    access_token = None
    result["status"] = "PASS"
finally:
    if not runner_deleted:
        try:
            panel.call("Fileman", "delete_file", {"path": "/home/sxndfomx/public_html/" + runner_name})
            result["temporary_runner_deleted"] = True
        except BaseException as cleanup_error:
            result["cleanup_error"] = str(cleanup_error)
    (evidence / "result.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"evidence": str(evidence), **result}, indent=2), flush=True)
