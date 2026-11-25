"""Read-only reconciliation after a stopped Central Auth production release."""
from __future__ import annotations

import hashlib
import json
import re
import urllib.error
import urllib.request

from cpanel_deployment import CPanel


def sha(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def get_file(panel: CPanel, directory: str, filename: str) -> bytes:
    result = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})
    if not isinstance(result, dict) or not isinstance(result.get("content"), str):
        raise RuntimeError("Remote file readback failed")
    return result["content"].encode()


def request_status(url: str) -> int:
    request = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "Academixy-readonly-reconcile/1"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return int(response.status)
    except urllib.error.HTTPError as error:
        return int(error.code)


def main() -> int:
    panel = CPanel()
    private = "/home/sxndfomx/academixy-central-auth-upgrade-receipts"
    files = panel.listing(private)
    names = sorted(str(item.get("file")) for item in files)
    receipt_names = [name for name in names if re.fullmatch(r"[0-9a-f-]{36}\.json", name, re.I)]
    backups = [name for name in names if name.endswith(".affected-tables.json")]
    receipts = []
    for name in receipt_names:
        content = get_file(panel, private, name)
        parsed = json.loads(content)
        receipts.append({
            "filename": name,
            "sha256": sha(content),
            "status": parsed.get("status"),
            "admission_id": parsed.get("admission_id"),
            "from_count": parsed.get("from_count"),
            "through_version": parsed.get("through_version"),
            "migrations": parsed.get("migrations", []),
            "private_backup": parsed.get("private_backup"),
            "failed_version": parsed.get("failed_version"),
            "error_class": parsed.get("error_class"),
        })
    route = get_file(panel, "/home/sxndfomx/public_html/api/routes", "api.php")
    api_htaccess = get_file(panel, "/home/sxndfomx/public_html/api", ".htaccess")
    env = get_file(panel, "/home/sxndfomx/academixy-private-config", "api.env")
    keys = set(re.findall(rb"(?m)^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=", env))
    runner_names = [name for name in (str(item.get("file")) for item in panel.listing("/home/sxndfomx/public_html/api")) if name.startswith("central-auth-upgrade-")]
    api_names = {str(item.get("file")) for item in panel.listing("/home/sxndfomx/public_html/api")}
    error_summary: list[str] = []
    if "error_log" in api_names:
        raw_log = get_file(panel, "/home/sxndfomx/public_html/api", "error_log").decode("utf-8", errors="replace")
        selected = [line for line in raw_log.splitlines() if "central-auth-upgrade" in line or "Fatal error" in line]
        for line in selected[-12:]:
            line = line.replace("/home/sxndfomx/", "[HOME]/")
            line = re.sub(r"(?i)(password|secret|token)([=: ]+)[^\s,;]+", r"\1\2[REDACTED]", line)
            error_summary.append(line[:1200])
    result = {
        "status": "READ_ONLY_RECONCILIATION",
        "production_mutated_by_reconciliation": False,
        "private_receipts": receipts,
        "affected_table_backups": [{"filename": name, "sha256": sha(get_file(panel, private, name))} for name in backups],
        "temporary_runners_present": runner_names,
        "routes_sha256": sha(route),
        "api_htaccess_sha256": sha(api_htaccess),
        "api_htaccess_text": api_htaccess.decode("utf-8", errors="replace"),
        "central_start_route_present": b"GET:auth/ieosuia/start" in route,
        "auth_config_keys_present": {key: key.encode() in keys for key in ["AUTH_ISSUER", "AUTH_CLIENT_ID", "AUTH_REDIRECT_URI", "AUTH_FLOW_SECRET"]},
        "private_env_sha256": sha(env),
        "live_start_status": request_status("https://academixy.com/api/auth/ieosuia/start?screen_hint=signup"),
        "sanitized_api_error_summary": error_summary,
    }
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
