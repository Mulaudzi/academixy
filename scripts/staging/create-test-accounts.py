"""Create one synthetic staging school and role accounts through the public API."""
from __future__ import annotations

import datetime as dt
import importlib.util
import json
from pathlib import Path
import secrets
import string
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
stage_spec = importlib.util.spec_from_file_location("academixy_cpanel_stage", Path(__file__).with_name("cpanel-stage.py"))
if stage_spec is None or stage_spec.loader is None:
    raise RuntimeError("Staging definition is unavailable")
stage = importlib.util.module_from_spec(stage_spec)
stage_spec.loader.exec_module(stage)
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel  # noqa: E402


def password() -> str:
    alphabet = string.ascii_letters + string.digits + "-_"
    return "Stg9-" + "".join(secrets.choice(alphabet) for _ in range(24))


def request(base: str, path: str, payload: dict, token: str | None = None) -> dict:
    headers = {"Content-Type": "application/json", "User-Agent": "Academixy-staging-fixtures/1"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + "/api" + path, data=json.dumps(payload).encode(), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=45) as response:
            result = json.loads(response.read(2 * 1024 * 1024))
    except urllib.error.HTTPError as error:
        body = error.read(2 * 1024 * 1024)
        try:
            detail = json.loads(body)
        except Exception:
            detail = {"message": "Non-JSON staging API error"}
        raise RuntimeError(f"Staging API refused {path} with HTTP {error.code}: {detail.get('message', 'request failed')}") from None
    if not result.get("success"):
        raise RuntimeError(f"Staging API refused {path}: {result.get('message', 'request failed')}")
    return result


panel = CPanel()
state = stage.create_state(panel)
stage.validate_state(panel, state)
if state.get("test_accounts"):
    raise RuntimeError("Staging test accounts already exist; refusing duplicate fixture creation")

suffix = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d%H%M%S")
admin = {
    "role": "admin",
    "email": f"staging-admin-{suffix}@example.invalid",
    "password": password(),
}
registration = request(state["base_url"], "/auth/register", {
    "subscription_tier": "essential",
    "email": admin["email"],
    "password": admin["password"],
    "first_name": "Staging",
    "last_name": "Administrator",
    "phone": "+27110000001",
    "school_name": "Academixy Synthetic Staging School",
    "school_type": "combined",
    "school_email": admin["email"],
    "province": "Gauteng",
    "city": "Johannesburg",
    "address": "1 Synthetic Test Avenue",
    "school_phone": "+27110000002",
    "principal_name": "Staging Principal",
    "student_count": "1-100",
    "year_founded": 2026,
})
admin["user_id"] = registration["data"]["user_id"]
admin["school_id"] = registration["data"]["school_id"]
state["test_accounts"] = [admin]
stage.write_json(stage.STATE_PATH, state)

login = request(state["base_url"], "/auth/login", {"email": admin["email"], "password": admin["password"]})
token = login["data"]["token"]
created = []
for index, role in enumerate(("teacher", "student", "parent", "staff", "driver"), start=3):
    account = {
        "role": role,
        "email": f"staging-{role}-{suffix}@example.invalid",
        "password": password(),
    }
    response = request(state["base_url"], "/users", {
        "first_name": "Staging",
        "last_name": role.title(),
        "email": account["email"],
        "password": account["password"],
        "phone": f"+271100000{index}",
        "role": role,
    }, token)
    data = response.get("data") or {}
    rows = data.get("users") if isinstance(data, dict) else None
    user = rows[0] if isinstance(rows, list) and rows else data
    account["user_code"] = user.get("user_code") if isinstance(user, dict) else None
    account["school_id"] = admin["school_id"]
    state["test_accounts"].append(account)
    stage.write_json(stage.STATE_PATH, state)
    created.append({"role": role, "email": account["email"], "user_code": account["user_code"]})

evidence = ROOT / "storage" / "deployments" / f"{suffix}Z-path-staging-test-accounts"
evidence.mkdir(parents=True, exist_ok=False)
receipt = {
    "status": "SYNTHETIC_TEST_ACCOUNTS_CREATED",
    "base_url": state["base_url"],
    "school_id": admin["school_id"],
    "accounts": [{"role": "admin", "email": admin["email"], "user_id": admin["user_id"]}, *created],
    "credentials_location": "ignored config/staging.local.json",
    "real_email_delivery": False,
    "production_database_changed": False,
}
(evidence / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
print(json.dumps({**receipt, "evidence": str(evidence)}, indent=2))
