"""Run the hosted canonical upgrade preflight without changing database rows/schema."""
from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import json
import re
import secrets
import subprocess
import urllib.error
import urllib.request
import uuid

from cpanel_deployment import CPanel, ROOT


def sha(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def get_file(panel: CPanel, directory: str, filename: str) -> bytes:
    result = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})
    if not isinstance(result, dict) or not isinstance(result.get("content"), str):
        raise RuntimeError("Remote file readback failed")
    return result["content"].encode()


def parse_env(value: bytes) -> dict[str, str]:
    result = {}
    for line in value.decode("utf-8-sig").splitlines():
        match = re.match(r"^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$", line)
        if match:
            raw = match.group(2).strip()
            if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in "\"'":
                raw = raw[1:-1]
            result[match.group(1)] = raw
    return result


def canonical(value: object) -> bytes:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()


def iso_seconds(value: datetime.datetime) -> str:
    return value.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def patch_index(original: bytes, path: str) -> bytes:
    anchor = "require_once __DIR__ . '/config/environment.php';"
    text = original.decode("utf-8")
    if text.count(anchor) != 1 or not re.fullmatch(r"/api/internal/central-auth-inspect-[0-9a-f]{16}", path):
        raise RuntimeError("Production front-controller anchor is unexpected")
    branch = """

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'
    && parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH) === 'INSPECT_PATH') {
    header('Cache-Control: no-store'); header('Content-Type: application/json; charset=UTF-8');
    require_once __DIR__.'/config/db.php'; require_once __DIR__.'/database/HostedCanonicalUpgrade.php';
    try {
        $input=json_decode((string)file_get_contents('php://input'),true,512,JSON_THROW_ON_ERROR);
        $result=HostedCanonicalUpgrade::inspectAdmission(getDB(),$input,(string)getenv('AUTH_FLOW_SECRET'));
        echo json_encode($result,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        http_response_code(409);
        echo json_encode(['status'=>'PREFLIGHT_FAILED_NO_WRITES','error_class'=>get_class($error),'error_message'=>$error->getMessage(),'server_time'=>gmdate('c')],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    }
    exit;
}
""".replace("INSPECT_PATH", path)
    return text.replace(anchor, anchor + branch, 1).encode()


def post(url: str, body: bytes) -> tuple[int, bytes]:
    request = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Academixy-readonly-upgrade-inspector/1"})
    try:
        response = urllib.request.urlopen(request, timeout=60)
    except urllib.error.HTTPError as error:
        response = error
    return int(response.status), response.read(8 * 1024 * 1024)


def main() -> int:
    panel = CPanel()
    api = "/home/sxndfomx/public_html/api"
    env = parse_env(get_file(panel, "/home/sxndfomx/academixy-private-config", "api.env"))
    if not env.get("DB_NAME") or len(env.get("AUTH_FLOW_SECRET", "")) < 32:
        raise RuntimeError("Production inspection prerequisites are unavailable")
    hosted = (ROOT / "api/database/HostedCanonicalUpgrade.php").read_bytes()
    panel.upload_new(api + "/database", "HostedCanonicalUpgrade.php", hosted, overwrite=True)
    if sha(get_file(panel, api + "/database", "HostedCanonicalUpgrade.php")) != sha(hosted):
        raise RuntimeError("Inspection class readback failed")
    path = "/api/internal/central-auth-inspect-" + secrets.token_hex(8)
    original = get_file(panel, api, "index.php")
    patched = patch_index(original, path)
    restored = False
    try:
        panel.upload_new(api, "index.php", patched, overwrite=True)
        if sha(get_file(panel, api, "index.php")) != sha(patched):
            raise RuntimeError("Temporary inspection transport readback failed")
        now = datetime.datetime.now(datetime.timezone.utc)
        payload = {
            "operation": "academixy-hosted-canonical-prefix-upgrade-v1",
            "admission_id": str(uuid.uuid4()),
            "issued_at": iso_seconds(now), "not_before": iso_seconds(now - datetime.timedelta(seconds=60)), "expires_at": iso_seconds(now + datetime.timedelta(minutes=5)),
            "database_sha256": sha(env["DB_NAME"].encode()),
            "manifest_sha256": sha((ROOT / "api/database/canonical-manifest.json").read_bytes()),
            "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
            "from_count": 12, "through_version": "20261124_central_identity",
        }
        signature = base64.urlsafe_b64encode(hmac.new(env["AUTH_FLOW_SECRET"].encode(), canonical(payload), hashlib.sha256).digest()).decode().rstrip("=")
        status, body = post("https://academixy.com" + path, json.dumps({"payload": payload, "signature": signature}).encode())
        result = json.loads(body)
        print(json.dumps({"status": status, "response": result, "admission_window": {key: payload[key] for key in ("issued_at","not_before","expires_at")}, "database_mutated": False, "transport_body_sha256": sha(body)}, indent=2))
        return 0 if status in (200, 409) else 1
    finally:
        panel.upload_new(api, "index.php", original, overwrite=True)
        if sha(get_file(panel, api, "index.php")) != sha(original):
            raise RuntimeError("Production front controller restoration failed")
        restored = True
        if not restored:
            raise RuntimeError("Production front controller was not restored")


if __name__ == "__main__":
    raise SystemExit(main())
