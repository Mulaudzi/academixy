"""Deploy the reviewed Academixy Central Auth backend and canonical DB prefix.

The public frontend is deliberately released by deploy-current-release-cpanel.py
only after this script verifies the new start route. No secret value is written
to the local evidence directory or printed.
"""
from __future__ import annotations

import argparse
import base64
import datetime
import hashlib
import hmac
import json
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from cpanel_deployment import CPanel, ROOT


FRONTEND_ROOT = "/home/sxndfomx/public_html"
API_ROOT = FRONTEND_ROOT + "/api"
PRIVATE_ENV_DIR = "/home/sxndfomx/academixy-private-config"
PRIVATE_ENV_FILE = "api.env"
PRIVATE_RECEIPT_DIR = "/home/sxndfomx/academixy-central-auth-upgrade-receipts"
TARGET_VERSION = "20261124_central_identity"
FROM_COUNT = 12
EXPECTED_AUTH = {
    "AUTH_ISSUER": "https://auth.ieosuia.com",
    "AUTH_CLIENT_ID": "academixy-web",
    "AUTH_REDIRECT_URI": "https://academixy.com/api/auth/ieosuia/callback",
}
BACKEND_FILES = {
    "controllers/CentralAuthController.php": ROOT / "api/controllers/CentralAuthController.php",
    "controllers/RegistrationController.php": ROOT / "api/controllers/RegistrationController.php",
    "services/CentralIdentityService.php": ROOT / "api/services/CentralIdentityService.php",
    "services/CentralIdentityLinkService.php": ROOT / "api/services/CentralIdentityLinkService.php",
    "services/RegistrationValidator.php": ROOT / "api/services/RegistrationValidator.php",
}


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def canonical_json(value: object) -> bytes:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()


def iso_seconds(value: datetime.datetime) -> str:
    return value.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_file(panel: CPanel, directory: str, filename: str) -> bytes:
    value = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})
    if not isinstance(value, dict) or not isinstance(value.get("content"), str):
        raise RuntimeError(f"Remote file readback failed: {directory}/{filename}")
    return value["content"].encode()


def api2_fileop(panel: CPanel, operation: str, source: str) -> None:
    params = {
        "cpanel_jsonapi_user": panel.config["username"],
        "cpanel_jsonapi_apiversion": 2,
        "cpanel_jsonapi_module": "Fileman",
        "cpanel_jsonapi_func": "fileop",
        "op": operation,
        "sourcefiles": source,
        "doubledecode": 1,
    }
    url = panel.base + "/json-api/cpanel?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"Authorization": panel.auth})
    with panel.opener.open(request, timeout=30) as response:
        result = json.loads(response.read(1024 * 1024))["cpanelresult"]
    if result.get("event", {}).get("result") != 1 or result.get("error") or any(
        item.get("result") != 1 for item in result.get("data", [])
    ):
        raise RuntimeError(f"Exact temporary file {operation} was not confirmed")


def ensure_dir(panel: CPanel, parent: str, name: str, permissions: str) -> str:
    target = parent.rstrip("/") + "/" + name
    names = {str(item.get("file")) for item in panel.listing(parent)}
    if name not in names:
        panel.mkdir(parent, name, permissions=permissions)
    panel.chmod(target.removeprefix("/home/sxndfomx/"), permissions)
    return target


def parse_env(content: bytes) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw in content.decode("utf-8-sig").splitlines():
        match = re.match(r"^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$", raw)
        if not match:
            continue
        value = match.group(2).strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        values[match.group(1)] = value
    return values


def updated_env(original: bytes) -> tuple[bytes, str, bool]:
    values = parse_env(original)
    if not values.get("DB_NAME"):
        raise RuntimeError("Private production environment does not explicitly name its database")
    for key, expected in EXPECTED_AUTH.items():
        if key in values and values[key] != expected:
            raise RuntimeError(f"Existing {key} conflicts with the reviewed production contract")
    if "AUTH_FLOW_SECRET" in values and len(values["AUTH_FLOW_SECRET"]) < 32:
        raise RuntimeError("Existing AUTH_FLOW_SECRET is too short")
    additions: list[str] = []
    for key, expected in EXPECTED_AUTH.items():
        if key not in values:
            additions.append(f"{key}={expected}")
    if "AUTH_FLOW_SECRET" not in values:
        additions.append("AUTH_FLOW_SECRET=" + secrets.token_hex(32))
    if not additions:
        return original, values["DB_NAME"], False
    separator = b"" if original.endswith(b"\n") else b"\n"
    return original + separator + ("\n".join(additions) + "\n").encode(), values["DB_NAME"], True


def patch_routes(original: bytes) -> bytes:
    text = original.decode("utf-8")
    required_routes = [
        "GET:auth/ieosuia/start",
        "GET:auth/ieosuia/callback",
        "GET:auth/ieosuia/signup-profile",
        "POST:auth/ieosuia/link-start",
        "GET:auth/ieosuia/status",
    ]
    present = [route in text for route in required_routes]
    require_line = "require_once __DIR__ . '/../controllers/CentralAuthController.php';"
    if all(present) and require_line in text:
        return original
    if any(present) or require_line in text:
        raise RuntimeError("Production route file contains a partial Central Auth installation")
    require_anchor = "require_once __DIR__ . '/../controllers/AuthController.php';"
    route_anchor = "        'POST:auth/register' => fn($p) => (new RegistrationController())->register($p),"
    if text.count(require_anchor) != 1 or text.count(route_anchor) != 1:
        raise RuntimeError("Production route anchors do not match the reviewed patch")
    text = text.replace(require_anchor, require_anchor + "\n" + require_line, 1)
    additions = "\n".join([
        "        'GET:auth/ieosuia/start' => fn($p) => (new CentralAuthController())->start($p),",
        "        'GET:auth/ieosuia/callback' => fn($p) => (new CentralAuthController())->callback($p),",
        "        'GET:auth/ieosuia/signup-profile' => fn($p) => (new CentralAuthController())->signupProfile(),",
        "        'POST:auth/ieosuia/link-start' => fn($p) => (new CentralAuthController())->linkStart(),",
        "        'GET:auth/ieosuia/status' => fn($p) => (new CentralAuthController())->status(),",
    ])
    text = text.replace(route_anchor, route_anchor + "\n" + additions, 1)
    return text.encode()


def migration_files() -> dict[str, Path]:
    database = ROOT / "api/database"
    manifest = json.loads((database / "canonical-manifest.json").read_text(encoding="utf-8"))
    entries = manifest["migrations"]
    selected = entries[FROM_COUNT : next(i for i, entry in enumerate(entries) if entry["version"] == TARGET_VERSION) + 1]
    files: dict[str, Path] = {
        "HostedCanonicalUpgrade.php": database / "HostedCanonicalUpgrade.php",
        "CanonicalMigrator.php": database / "CanonicalMigrator.php",
        "MigrationDefinition.php": database / "MigrationDefinition.php",
        "canonical-manifest.php": database / "canonical-manifest.php",
        "canonical-manifest.json": database / "canonical-manifest.json",
    }
    for entry in selected:
        files[entry["file"]] = database / entry["file"]
        for dependency in entry.get("dependencies", {}):
            files[dependency] = database / dependency
    for relative, path in files.items():
        if not path.is_file():
            raise RuntimeError(f"Release migration source is missing: {relative}")
    return files


def patch_front_controller(original: bytes, upgrade_path: str) -> bytes:
    if not re.fullmatch(r"/api/internal/central-auth-upgrade-[0-9a-f]{16}", upgrade_path):
        raise RuntimeError("Invalid temporary upgrade path")
    receipt = PRIVATE_RECEIPT_DIR.replace("'", "\\'")
    anchor = "require_once __DIR__ . '/config/environment.php';"
    text = original.decode("utf-8")
    if text.count(anchor) != 1 or "academixy-hosted-canonical-prefix-upgrade-v1" in text:
        raise RuntimeError("Production front-controller anchor is unexpected")
    branch = ("""

// Temporary one-use canonical upgrade transport. The release operator restores
// the exact original front controller immediately after this admitted request.
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'
    && parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH) === 'UPGRADE_PATH') {
    header('Cache-Control: no-store');
    header('Content-Type: application/json; charset=UTF-8');
    require_once __DIR__.'/config/db.php';
    require_once __DIR__.'/database/HostedCanonicalUpgrade.php';
    try {
        $input=json_decode((string)file_get_contents('php://input'),true,512,JSON_THROW_ON_ERROR);
        $result=HostedCanonicalUpgrade::execute(getDB(),$input,(string)getenv('AUTH_FLOW_SECRET'),'RECEIPT_PATH');
        echo json_encode(['status'=>$result['status'],'admission_id'=>$result['admission_id'],'through_version'=>$result['through_version'],'private_backup'=>$result['private_backup']],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        http_response_code(409);
        echo json_encode(['status'=>'stopped_review_required','error_class'=>get_class($error)],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    }
    exit;
}
""").replace("UPGRADE_PATH", upgrade_path).replace("RECEIPT_PATH", receipt)
    return text.replace(anchor, anchor + branch, 1).encode()


def request_no_redirect(url: str, method: str = "GET", body: bytes | None = None, headers: dict[str, str] | None = None) -> tuple[int, bytes, dict[str, str]]:
    opener = urllib.request.build_opener(type("NoRedirect", (urllib.request.HTTPRedirectHandler,), {"redirect_request": lambda self, *args, **kwargs: None})())
    request = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        response = opener.open(request, timeout=45)
    except urllib.error.HTTPError as error:
        response = error
    data = response.read(8 * 1024 * 1024)
    return int(response.status), data, {key.lower(): value for key, value in response.headers.items()}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    evidence = ROOT / "storage/deployments" / f"{stamp}-central-auth-backend"
    evidence.mkdir(parents=True, exist_ok=False)
    state: dict[str, object] = {"status": "STARTED", "apply": args.apply, "production_mutated": False, "uploaded": [], "verified": []}

    def save() -> None:
        (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")

    save()
    panel = CPanel()
    upgrade_path = "/api/internal/central-auth-upgrade-" + secrets.token_hex(8)
    original_index: bytes | None = None
    index_patched = False
    try:
        if panel.config["frontend_remote_directory"].rstrip("/") != FRONTEND_ROOT or panel.config["backend_remote_directory"].rstrip("/") != API_ROOT:
            raise RuntimeError("Configured cPanel target is not Academixy production")
        source_commit = __import__("subprocess").check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        if not re.fullmatch(r"[0-9a-f]{40}", source_commit):
            raise RuntimeError("Release source commit is unavailable")
        local_manifest = migration_files()
        route_original = get_file(panel, API_ROOT + "/routes", "api.php")
        route_updated = patch_routes(route_original)
        env_original = get_file(panel, PRIVATE_ENV_DIR, PRIVATE_ENV_FILE)
        env_updated, database_name, env_changed = updated_env(env_original)
        migration_manifest_hash = sha((ROOT / "api/database/canonical-manifest.json").read_bytes())
        package = {"source_commit": source_commit, "routes_before_sha256": sha(route_original), "routes_after_sha256": sha(route_updated), "env_before_sha256": sha(env_original), "env_after_sha256": sha(env_updated), "env_changed": env_changed, "database_name_sha256": sha(database_name.encode()), "migration_manifest_sha256": migration_manifest_hash, "backend": {remote: sha(path.read_bytes()) for remote, path in BACKEND_FILES.items()}, "migrations": {remote: sha(path.read_bytes()) for remote, path in local_manifest.items()}}
        (evidence / "release-manifest.json").write_text(json.dumps(package, indent=2), encoding="utf-8")
        (evidence / "rollback-routes-api.php").write_bytes(route_original)
        for relative in BACKEND_FILES:
            directory, filename = relative.rsplit("/", 1)
            try:
                original = get_file(panel, API_ROOT + "/" + directory, filename)
            except Exception:
                original = b""
            (evidence / ("rollback-" + relative.replace("/", "--"))).write_bytes(original)
        if not args.apply:
            state.update({"status": "PREFLIGHT_PASSED", "production_mutated": False, "release_manifest_sha256": sha((evidence / "release-manifest.json").read_bytes())})
            return 0

        ensure_dir(panel, "/home/sxndfomx", "academixy-central-auth-upgrade-receipts", "0700")
        backup_name = f"api.env.pre-central-auth-{stamp}.bak"
        panel.upload_new(PRIVATE_RECEIPT_DIR, backup_name, env_original, overwrite=False)
        panel.chmod("academixy-central-auth-upgrade-receipts/" + backup_name, "0600")
        if sha(get_file(panel, PRIVATE_RECEIPT_DIR, backup_name)) != sha(env_original):
            raise RuntimeError("Private environment rollback backup readback failed")
        if env_changed:
            panel.upload_new(PRIVATE_ENV_DIR, PRIVATE_ENV_FILE, env_updated, overwrite=True)
            panel.chmod("academixy-private-config/api.env", "0600")
            if sha(get_file(panel, PRIVATE_ENV_DIR, PRIVATE_ENV_FILE)) != sha(env_updated):
                raise RuntimeError("Private environment update readback failed")
        state["production_mutated"] = True
        state["private_env_backup"] = backup_name
        save()

        ensure_dir(panel, API_ROOT, "database", "0755")
        ensure_dir(panel, API_ROOT + "/database", "migrations", "0755")
        for relative, path in sorted(local_manifest.items()):
            directory = API_ROOT + "/database"
            filename = relative
            if "/" in relative:
                child, filename = relative.rsplit("/", 1)
                if child != "migrations":
                    raise RuntimeError("Unexpected migration package directory")
                directory += "/migrations"
            content = path.read_bytes()
            panel.upload_new(directory, filename, content, overwrite=True)
            if sha(get_file(panel, directory, filename)) != sha(content):
                raise RuntimeError(f"Migration package readback failed: {relative}")
            state["uploaded"].append("api/database/" + relative)
        save()

        original_index = get_file(panel, API_ROOT, "index.php")
        patched_index = patch_front_controller(original_index, upgrade_path)
        (evidence / "rollback-api-index.php").write_bytes(original_index)
        panel.upload_new(API_ROOT, "index.php", patched_index, overwrite=True)
        if sha(get_file(panel, API_ROOT, "index.php")) != sha(patched_index):
            raise RuntimeError("Temporary front-controller transport readback failed")
        index_patched = True
        admission_id = str(uuid.uuid4())
        now = datetime.datetime.now(datetime.timezone.utc)
        payload = {
            "operation": "academixy-hosted-canonical-prefix-upgrade-v1",
            "admission_id": admission_id,
            "issued_at": iso_seconds(now),
            "not_before": iso_seconds(now - datetime.timedelta(seconds=60)),
            "expires_at": iso_seconds(now + datetime.timedelta(minutes=5)),
            "database_sha256": sha(database_name.encode()),
            "manifest_sha256": migration_manifest_hash,
            "source_commit": source_commit,
            "from_count": FROM_COUNT,
            "through_version": TARGET_VERSION,
        }
        flow_secret = parse_env(env_updated)["AUTH_FLOW_SECRET"].encode()
        envelope = {"payload": payload, "signature": base64.urlsafe_b64encode(hmac.new(flow_secret, canonical_json(payload), hashlib.sha256).digest()).decode().rstrip("=")}
        status, body, response_headers = request_no_redirect("https://academixy.com" + upgrade_path, "POST", json.dumps(envelope).encode(), {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Academixy-reviewed-upgrade/1"})
        state["migration_transport"] = {"http_status": status, "body_sha256": sha(body), "content_type": response_headers.get("content-type", "")}
        save()
        try:
            result = json.loads(body)
        except json.JSONDecodeError as error:
            raise RuntimeError(f"Hosted migration transport returned non-JSON HTTP {status}") from error
        if status != 200 or result.get("status") != "APPLIED_AND_VERIFIED" or result.get("admission_id") != admission_id:
            raise RuntimeError(f"Hosted migration stopped with HTTP {status} and status {result.get('status')}")
        state["migration"] = {"status": result["status"], "admission_id": admission_id, "through_version": result["through_version"], "private_backup": result["private_backup"]}
        save()

        panel.upload_new(API_ROOT, "index.php", original_index, overwrite=True)
        if sha(get_file(panel, API_ROOT, "index.php")) != sha(original_index):
            raise RuntimeError("Production front controller restoration failed")
        index_patched = False
        state["temporary_front_controller_restored"] = True
        save()

        for relative, path in BACKEND_FILES.items():
            directory, filename = relative.rsplit("/", 1)
            content = path.read_bytes()
            panel.upload_new(API_ROOT + "/" + directory, filename, content, overwrite=True)
            if sha(get_file(panel, API_ROOT + "/" + directory, filename)) != sha(content):
                raise RuntimeError(f"Backend readback failed: {relative}")
            state["uploaded"].append("api/" + relative)
        panel.upload_new(API_ROOT + "/routes", "api.php", route_updated, overwrite=True)
        if sha(get_file(panel, API_ROOT + "/routes", "api.php")) != sha(route_updated):
            raise RuntimeError("Production route readback failed")
        state["uploaded"].append("api/routes/api.php")

        route_status, _, route_headers = request_no_redirect("https://academixy.com/api/auth/ieosuia/start?screen_hint=signup", headers={"Cache-Control": "no-cache", "User-Agent": "Academixy-release-verifier/1"})
        location = route_headers.get("location", "")
        parsed = urllib.parse.urlsplit(location)
        if route_status != 302 or parsed.scheme != "https" or parsed.netloc != "auth.ieosuia.com" or parsed.path != "/oauth/authorize":
            raise RuntimeError(f"Central Auth start route verification failed with HTTP {route_status}")
        state["verified"].extend(["private environment contract", "canonical migration 12-23", "Central Auth backend bytes", "Central Auth start 302"])
        state.update({"status": "BACKEND_DB_DEPLOYED_AND_VERIFIED", "release_manifest_sha256": sha((evidence / "release-manifest.json").read_bytes())})
        return 0
    except BaseException as error:
        state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
        raise
    finally:
        cleanup_problem: BaseException | None = None
        if index_patched and original_index is not None:
            try:
                panel.upload_new(API_ROOT, "index.php", original_index, overwrite=True)
                if sha(get_file(panel, API_ROOT, "index.php")) != sha(original_index):
                    raise RuntimeError("Production front controller restoration failed")
                state["temporary_front_controller_restored"] = True
            except BaseException as cleanup_error:
                state["temporary_front_controller_restored"] = False
                state["cleanup_error"] = type(cleanup_error).__name__
                cleanup_problem = cleanup_error
        save()
        print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
        if cleanup_problem is not None:
            raise cleanup_problem


if __name__ == "__main__":
    raise SystemExit(main())
