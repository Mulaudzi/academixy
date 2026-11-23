"""Complete the synthetic staging role accounts with their domain profiles."""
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


def new_password() -> str:
    alphabet = string.ascii_letters + string.digits + "-_"
    return "Stg9-" + "".join(secrets.choice(alphabet) for _ in range(24))


def request(base: str, path: str, payload: dict, token: str | None = None) -> dict:
    headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Academixy-staging-profile-fixtures/1"}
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


def record_id(result: dict, role: str) -> int:
    data = result.get("data") or {}
    candidates = [data]
    if isinstance(data, dict):
        candidates += [data.get(role), data.get(role + "s")]
    for candidate in candidates:
        if isinstance(candidate, list) and candidate:
            candidate = candidate[0]
        if isinstance(candidate, dict):
            value = candidate.get("driver_id") if role == "driver" else candidate.get("id")
            if value:
                return int(value)
    raise RuntimeError(f"Staging {role} response did not include a profile identifier")


panel = CPanel()
state = stage.create_state(panel)
stage.validate_state(panel, state)
accounts = {account["role"]: account for account in state.get("test_accounts", [])}
if set(accounts) != {"admin", "teacher", "student", "parent", "staff", "driver"}:
    raise RuntimeError("The six staging role accounts must exist before profiles are completed")

admin_login = request(state["base_url"], "/auth/login", {"email": accounts["admin"]["email"], "password": accounts["admin"]["password"]})
token = admin_login["data"]["token"]
suffix = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d%H%M%S")
completed: list[dict] = []


def save() -> None:
    state["test_accounts"] = [accounts[role] for role in ("admin", "teacher", "student", "parent", "staff", "driver")]
    stage.write_json(stage.STATE_PATH, state)


if not accounts["parent"].get("profile_id"):
    result = request(state["base_url"], "/parents", {
        "first_name": "Staging", "last_name": "Parent", "email": accounts["parent"]["email"],
        "phone": "+27110000005", "occupation": "Synthetic tester", "city": "Johannesburg",
        "address": "1 Synthetic Test Avenue",
    }, token)
    accounts["parent"]["profile_id"] = record_id(result, "parent")
    completed.append({"role": "parent", "profile_id": accounts["parent"]["profile_id"]})
    save()

for role, endpoint, fields in (
    ("teacher", "/teachers", {"qualification": "Synthetic qualification", "specialization": "Staging QA", "experience_years": 2, "hire_date": "2026-01-01"}),
    ("student", "/students", {"date_of_birth": "2010-01-01", "gender": "other", "grade": "10", "address": "1 Synthetic Test Avenue", "medical_info": "Synthetic only", "emergency_contact": "+27110000009"}),
):
    if accounts[role].get("profile_id"):
        continue
    old_email = accounts[role]["email"]
    replacement = {
        "role": role,
        "email": f"staging-{role}-profile-{suffix}@example.invalid",
        "password": new_password(),
        "school_id": accounts["admin"]["school_id"],
        "superseded_account_email": old_email,
    }
    if role == "student":
        fields = {**fields, "parent_id": accounts["parent"]["profile_id"], "relationship": "guardian"}
    result = request(state["base_url"], endpoint, {
        "first_name": "Staging", "last_name": role.title(), "email": replacement["email"],
        "password": replacement["password"], "phone": "+27110000008", **fields,
    }, token)
    replacement["profile_id"] = record_id(result, role)
    accounts[role] = replacement
    completed.append({"role": role, "profile_id": replacement["profile_id"], "superseded_account_preserved": True})
    save()

if not accounts["staff"].get("profile_id"):
    result = request(state["base_url"], "/staff", {
        "first_name": "Staging", "last_name": "Staff", "email": accounts["staff"]["email"],
        "phone": "+27110000006", "department": "Operations", "position": "Synthetic Assistant",
        "hire_date": "2026-01-01", "address": "1 Synthetic Test Avenue",
    }, token)
    accounts["staff"]["profile_id"] = record_id(result, "staff")
    completed.append({"role": "staff", "profile_id": accounts["staff"]["profile_id"]})
    save()

if not accounts["driver"].get("profile_id"):
    driver_login = request(state["base_url"], "/auth/login", {"email": accounts["driver"]["email"], "password": accounts["driver"]["password"]})
    driver_user_id = int(driver_login["data"]["user"]["id"])
    result = request(state["base_url"], "/drivers", {
        "user_id": driver_user_id, "license_number": f"SYN-{suffix}", "license_expiry_date": "2030-12-31",
        "license_class": "C", "emergency_contact_name": "Synthetic Contact",
        "emergency_contact_phone": "+27110000010", "employment_date": "2026-01-01",
    }, token)
    accounts["driver"]["profile_id"] = record_id(result, "driver")
    accounts["driver"]["user_id"] = driver_user_id
    completed.append({"role": "driver", "profile_id": accounts["driver"]["profile_id"]})
    save()

state["test_profiles_completed_at"] = dt.datetime.now(dt.timezone.utc).isoformat()
save()
evidence = ROOT / "storage" / "deployments" / f"{suffix}Z-path-staging-test-profiles"
evidence.mkdir(parents=True, exist_ok=False)
receipt = {
    "status": "SYNTHETIC_TEST_PROFILES_COMPLETE",
    "base_url": state["base_url"],
    "school_id": accounts["admin"]["school_id"],
    "completed": completed,
    "credentials_location": "ignored config/staging.local.json",
    "superseded_users_deleted": False,
    "real_email_delivery": False,
    "production_database_changed": False,
}
(evidence / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
print(json.dumps({**receipt, "evidence": str(evidence)}, indent=2))
