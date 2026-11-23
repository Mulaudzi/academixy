"""Create one synthetic signup and prove live login is blocked before verification."""
import datetime
import json
import secrets
import string
import urllib.error
import urllib.request

from cpanel_deployment import ROOT

stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/checkpoints" / f"{stamp}-live-email-verification-gate"
evidence.mkdir(parents=True, exist_ok=False)
tag = "EmailGate" + stamp.replace("T", "").replace("Z", "")
email = tag.lower() + "@example.test"
password = "A9!" + "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(29))


def post(path, payload):
    request = urllib.request.Request(
        "https://academixy.com/api" + path,
        method="POST",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "Academixy-live-email-gate/1"},
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        body = error.read()
        return error.code, json.loads(body) if body else None


registration = {
    "subscription_tier": "essential",
    "first_name": "Synthetic",
    "last_name": "Email Gate",
    "email": email,
    "password": password,
    "phone": "+27820000000",
    "school_name": tag + " School",
    "school_type": "primary",
    "province": "Gauteng",
    "city": "Synthetic City",
    "address": "Synthetic test address",
    "school_phone": "+27820000000",
    "principal_name": "Synthetic Principal",
    "student_count": "1-100",
}
created_status, created = post("/auth/register", registration)
login_status, login = post("/auth/login", {"email": email, "password": password})
invalid_status, invalid = post("/auth/verify-email", {"token": "invalid-live-gate"})

if created_status != 201 or not created or not created.get("success"):
    raise RuntimeError(f"Synthetic registration failed with status {created_status}")
if login_status != 403 or not login or login.get("success") is not False or "verify" not in login.get("message", "").lower():
    raise RuntimeError(f"Unverified login was not blocked with verification guidance: {login_status}")
if (login.get("data") or {}).get("token"):
    raise RuntimeError("Unverified login returned a token")
if invalid_status != 400 or not invalid or invalid.get("success") is not False:
    raise RuntimeError("Invalid verification token was not rejected")

result = {
    "status": "PASS",
    "scope": "One clearly synthetic live signup; no real school/person, payment, payroll or messaging workflow",
    "synthetic_email": email,
    "user_id": created.get("data", {}).get("user_id"),
    "school_id": created.get("data", {}).get("school_id"),
    "verification_email_status": created.get("data", {}).get("verification_email"),
    "unverified_login_status": login_status,
    "unverified_login_token_returned": False,
    "invalid_token_status": invalid_status,
    "password_persisted": False,
}
(evidence / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
print(json.dumps({"evidence": str(evidence), **result}, indent=2))
