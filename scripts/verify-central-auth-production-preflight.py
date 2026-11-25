"""Read-only cPanel preflight for the Academixy Central Auth release."""
from __future__ import annotations

import hashlib
import json
import re
import urllib.error
import urllib.request
from pathlib import Path

from cpanel_deployment import CPanel, ROOT


def sha(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def get_file(panel: CPanel, directory: str, filename: str) -> bytes:
    result = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})
    if not isinstance(result, dict) or not isinstance(result.get("content"), str):
        raise RuntimeError("Remote file readback failed")
    return result["content"].encode()


def env_keys(value: bytes) -> tuple[set[str], dict[str, str]]:
    keys: set[str] = set()
    safe: dict[str, str] = {}
    for line in value.decode("utf-8-sig").splitlines():
        match = re.match(r"^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$", line)
        if not match:
            continue
        key, raw = match.groups()
        keys.add(key)
        cleaned = raw.strip().strip("\"'")
        if key in {"APP_ENV", "AUTH_ISSUER", "AUTH_CLIENT_ID", "AUTH_REDIRECT_URI"}:
            safe[key] = cleaned
        if key == "AUTH_FLOW_SECRET":
            safe["AUTH_FLOW_SECRET_LENGTH"] = str(len(cleaned))
        if key == "DB_NAME":
            safe["DB_NAME_SHA256"] = sha(cleaned.encode())
    return keys, safe


def request_status(url: str) -> int:
    request = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "Academixy-readonly-preflight/1"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return int(response.status)
    except urllib.error.HTTPError as error:
        return int(error.code)


def main() -> int:
    panel = CPanel()
    expected_frontend = "/home/sxndfomx/public_html"
    expected_api = expected_frontend + "/api"
    if panel.config["frontend_remote_directory"].rstrip("/") != expected_frontend or panel.config["backend_remote_directory"].rstrip("/") != expected_api:
        raise RuntimeError("Configured host target is not Academixy production")
    routes = get_file(panel, expected_api + "/routes", "api.php")
    private_env = get_file(panel, "/home/sxndfomx/academixy-private-config", "api.env")
    keys, safe = env_keys(private_env)
    if "DB_NAME" not in keys:
        raise RuntimeError("Production private environment has no explicit DB_NAME")
    local_required = [
        ROOT / "api/controllers/CentralAuthController.php",
        ROOT / "api/controllers/RegistrationController.php",
        ROOT / "api/services/CentralIdentityService.php",
        ROOT / "api/services/CentralIdentityLinkService.php",
        ROOT / "api/services/RegistrationValidator.php",
        ROOT / "api/database/HostedCanonicalUpgrade.php",
        ROOT / "api/database/canonical-manifest.json",
        ROOT / "dist/index.html",
        ROOT / "dist/.htaccess",
    ]
    missing = [str(path.relative_to(ROOT)) for path in local_required if not path.is_file()]
    if missing:
        raise RuntimeError("Local verified release package is incomplete: " + ", ".join(missing))
    route_text = routes.decode("utf-8")
    central_routes = [
        "GET:auth/ieosuia/start", "GET:auth/ieosuia/callback", "GET:auth/ieosuia/signup-profile",
        "POST:auth/ieosuia/link-start", "GET:auth/ieosuia/status",
    ]
    result = {
        "status": "READ_ONLY_PREFLIGHT_PASSED",
        "production_mutated": False,
        "target": {"frontend": expected_frontend, "api": expected_api},
        "routes_sha256": sha(routes),
        "central_routes_present": {route: route in route_text for route in central_routes},
        "private_env_sha256": sha(private_env),
        "private_env_key_count": len(keys),
        "private_env_contract": safe,
        "required_auth_keys_present": {key: key in keys for key in ["AUTH_ISSUER", "AUTH_CLIENT_ID", "AUTH_REDIRECT_URI", "AUTH_FLOW_SECRET"]},
        "live_start_status": request_status("https://academixy.com/api/auth/ieosuia/start?screen_hint=signup"),
        "live_register_status": request_status("https://academixy.com/register"),
        "local_release": {str(path.relative_to(ROOT)).replace("\\", "/"): sha(path.read_bytes()) for path in local_required},
    }
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
