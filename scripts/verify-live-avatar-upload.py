"""Verify the hosted private avatar lifecycle with an isolated synthetic school."""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import json
import secrets
import string
import urllib.error
import urllib.request
import uuid

from cpanel_deployment import CPanel, ROOT


def send(request: urllib.request.Request, *, json_response: bool = True) -> tuple[int, object]:
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            body = response.read(2 * 1024 * 1024)
            return response.status, json.loads(body) if json_response else body
    except urllib.error.HTTPError as error:
        body = error.read(2 * 1024 * 1024)
        return error.code, (json.loads(body) if body and json_response else body)


def post_json(path: str, payload: dict, token: str | None = None) -> tuple[int, object]:
    headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Academixy-avatar-verifier/1"}
    if token:
        headers["Authorization"] = "Bearer " + token
    return send(urllib.request.Request("https://academixy.com/api" + path, data=json.dumps(payload).encode(), method="POST", headers=headers))


def delete_json(path: str, token: str) -> tuple[int, object]:
    return send(urllib.request.Request("https://academixy.com/api" + path, method="DELETE", headers={
        "Authorization": "Bearer " + token, "Accept": "application/json", "User-Agent": "Academixy-avatar-verifier/1",
    }))


def post_file(path: str, content: bytes, token: str) -> tuple[int, object]:
    boundary = "AcademixyAvatar" + uuid.uuid4().hex
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"avatar.png\"\r\n"
        "Content-Type: image/png\r\n\r\n"
    ).encode() + content + f"\r\n--{boundary}--\r\n".encode()
    return send(urllib.request.Request("https://academixy.com/api" + path, data=body, method="POST", headers={
        "Authorization": "Bearer " + token,
        "Accept": "application/json",
        "Content-Type": "multipart/form-data; boundary=" + boundary,
        "User-Agent": "Academixy-avatar-verifier/1",
    }))


stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "checkpoints" / f"{stamp}-live-avatar-upload"
evidence.mkdir(parents=True, exist_ok=False)
suffix = stamp.replace("T", "").replace("Z", "") + secrets.token_hex(3)
email = f"avatar-{suffix}@example.test"
password = "D9!" + "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(29))
panel = CPanel()
runner_name = f".academixy-avatar-verify-{uuid.uuid4().hex}.php"
runner_token = secrets.token_urlsafe(48)
runner_hash = hashlib.sha256(runner_token.encode()).hexdigest()
runner_deleted = False
result = {"status": "STARTED", "synthetic_email": email, "checks": [], "temporary_runner_deleted": False, "password_persisted": False, "tokens_persisted": False}

try:
    register_status, register_body = post_json("/auth/register", {
        "subscription_tier": "essential", "first_name": "Synthetic", "last_name": "Avatar",
        "email": email, "password": password, "phone": "+27820000000", "school_name": f"Avatar {suffix}",
        "school_type": "primary", "province": "Gauteng", "city": "Synthetic City",
        "address": "Synthetic avatar verification record", "school_phone": "+27820000000",
        "principal_name": "Synthetic Principal", "student_count": "1-100",
    })
    if register_status != 201 or not isinstance(register_body, dict) or register_body.get("success") is not True:
        raise RuntimeError(f"Synthetic registration failed: {register_status}")
    user_id = int(register_body["data"]["user_id"]); school_id = int(register_body["data"]["school_id"])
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
    with urllib.request.urlopen(urllib.request.Request("https://academixy.com/" + runner_name, headers={"X-Academixy-Test-Token": runner_token}), timeout=30) as response:
        verification_token = json.loads(response.read(1024 * 1024)).get("token")
    panel.call("Fileman", "delete_file", {"path": root + "/" + runner_name}); runner_deleted = True; result["temporary_runner_deleted"] = True
    if not isinstance(verification_token, str) or not verification_token:
        raise RuntimeError("Synthetic verification token was not generated")
    verify_status, verify_body = post_json("/auth/verify-email", {"token": verification_token}); verification_token = None
    if verify_status != 200 or not isinstance(verify_body, dict) or verify_body.get("success") is not True:
        raise RuntimeError(f"Synthetic verification failed: {verify_status}")
    login_status, login_body = post_json("/auth/login", {"email": email, "password": password})
    if login_status != 200 or not isinstance(login_body, dict) or login_body.get("success") is not True:
        raise RuntimeError(f"Synthetic login failed: {login_status}")
    access_token = login_body.get("data", {}).get("token")
    if not isinstance(access_token, str) or not access_token:
        raise RuntimeError("Synthetic login returned no access token")

    # A valid 1x1 RGBA PNG; its bytes are synthetic and contain no user data.
    image = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
    upload_status, upload_body = post_file(f"/users/{user_id}/avatar", image, access_token)
    result["checks"].append({"check": "avatar_upload", "status": upload_status, "json": isinstance(upload_body, dict)})
    if upload_status != 201 or not isinstance(upload_body, dict) or upload_body.get("success") is not True:
        result["failure_message"] = upload_body.get("message") if isinstance(upload_body, dict) else "Non-JSON response"
        raise RuntimeError(f"Hosted avatar upload failed: {upload_status}")
    avatar_url = upload_body.get("data", {}).get("url")
    if not isinstance(avatar_url, str) or avatar_url != f"/api/users/{user_id}/avatar/{upload_body['data'].get('id')}":
        raise RuntimeError("Avatar upload returned an invalid controlled URL")
    download_status, download_body = send(urllib.request.Request("https://academixy.com" + avatar_url, headers={"Authorization": "Bearer " + access_token}), json_response=False)
    if download_status != 200 or not isinstance(download_body, bytes) or not download_body.startswith(b"\x89PNG"):
        raise RuntimeError(f"Private avatar download failed: {download_status}")
    result["checks"].append({"check": "private_avatar_download", "status": download_status, "bytes": len(download_body), "sha256": hashlib.sha256(download_body).hexdigest()})

    logo_status, logo_body = post_file(f"/settings/school/{school_id}/logo", image, access_token)
    result["checks"].append({"check": "school_logo_upload", "status": logo_status, "json": isinstance(logo_body, dict)})
    if logo_status != 201 or not isinstance(logo_body, dict) or logo_body.get("success") is not True:
        result["failure_message"] = logo_body.get("message") if isinstance(logo_body, dict) else "Non-JSON response"
        raise RuntimeError(f"Hosted school logo upload failed: {logo_status}")
    logo_url = logo_body.get("data", {}).get("url")
    if not isinstance(logo_url, str) or not logo_url.startswith(f"/api/branding/schools/{school_id}/logo/"):
        raise RuntimeError("School logo returned an invalid controlled URL")
    public_status, public_body = send(urllib.request.Request("https://academixy.com" + logo_url), json_response=False)
    if public_status != 200 or not isinstance(public_body, bytes) or not public_body.startswith(b"\x89PNG"):
        raise RuntimeError(f"Public school logo read failed: {public_status}")
    result["checks"].append({"check": "public_school_logo", "status": public_status, "bytes": len(public_body), "sha256": hashlib.sha256(public_body).hexdigest()})
    delete_status, delete_body = delete_json(f"/settings/school/{school_id}/logo", access_token)
    if delete_status != 200 or not isinstance(delete_body, dict) or delete_body.get("success") is not True:
        raise RuntimeError(f"School logo removal failed: {delete_status}")
    missing_status, _ = send(urllib.request.Request("https://academixy.com" + logo_url), json_response=False)
    if missing_status != 404:
        raise RuntimeError(f"Removed school logo remained public: {missing_status}")
    result["checks"].append({"check": "school_logo_remove", "status": delete_status, "former_url_status": missing_status})
    access_token = None; result["status"] = "PASS"
finally:
    if not runner_deleted:
        try:
            panel.call("Fileman", "delete_file", {"path": "/home/sxndfomx/public_html/" + runner_name}); result["temporary_runner_deleted"] = True
        except BaseException as cleanup_error:
            result["cleanup_error"] = type(cleanup_error).__name__
    (evidence / "result.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"evidence": str(evidence), **result}, indent=2))
