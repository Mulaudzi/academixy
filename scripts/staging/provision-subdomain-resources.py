"""Create closed-ingress Academixy staging resources and nothing else.

The operator never uploads application code, runs SQL, creates application
accounts, registers OAuth clients, or opens public ingress. An uncertain API
outcome stops the run and requires a read-only reconcile; it is never retried.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel  # noqa: E402

DOMAIN = "staging.academixy.com"
MAIN_DOMAIN = "academixy.com"
ACCOUNT = "sxndfomx"
HOME = f"/home/{ACCOUNT}"
DOCUMENT_ROOT_PARENT = PRODUCTION_ROOT = f"{HOME}/public_html"
DOCUMENT_ROOT_NAME = "_academixy_stage_v1"
DOCUMENT_ROOT = f"{DOCUMENT_ROOT_PARENT}/{DOCUMENT_ROOT_NAME}"
DOCUMENT_ROOT_RELATIVE = f"public_html/{DOCUMENT_ROOT_NAME}"
PRIVATE_ROOT = f"{HOME}/academixy-staging-private-v1"
PRODUCTION_DATABASE = f"{ACCOUNT}_academixy"
LEGACY_STATE = ROOT / "config" / "staging-subdomain.local.json"
STATE = ROOT / "config" / "staging-nested-subdomain.local.json"
LOCK = ROOT / "storage" / "local" / "staging-subdomain.apply.lock"
DENY_RULE = b"Options -Indexes\nDirectoryIndex disabled\n<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n"
PLACEHOLDER = b"Academixy staging is closed.\n"


def canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    with temporary.open("w", encoding="utf-8") as stream:
        stream.write(json.dumps(value, indent=2, sort_keys=True) + "\n")
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)


def protect_secret(value: str) -> str:
    if os.name != "nt":
        raise RuntimeError("This credential-custody operator currently requires Windows DPAPI")
    command = (
        "Add-Type -AssemblyName System.Security;"
        "$value=[Console]::In.ReadToEnd();"
        "$bytes=[Text.Encoding]::UTF8.GetBytes($value);"
        "$protected=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);"
        "[Convert]::ToBase64String($protected)"
    )
    encoded = base64.b64encode(command.encode("utf-16le")).decode("ascii")
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        input=value,
        text=True,
        capture_output=True,
        timeout=30,
        check=True,
    )
    protected = result.stdout.strip()
    if len(protected) < 100:
        raise RuntimeError("DPAPI did not return a protected staging credential")
    return protected


def unprotect_secret(protected: str) -> str:
    command = (
        "Add-Type -AssemblyName System.Security;"
        "$protected=[Console]::In.ReadToEnd();"
        "$bytes=[Convert]::FromBase64String($protected);"
        "$plain=[Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);"
        "[Text.Encoding]::UTF8.GetString($plain)"
    )
    encoded = base64.b64encode(command.encode("utf-16le")).decode("ascii")
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        input=protected,
        text=True,
        capture_output=True,
        timeout=30,
        check=True,
    )
    value = result.stdout.rstrip("\r\n")
    if len(value) < 32:
        raise RuntimeError("Protected staging credential could not be recovered")
    return value


def new_state() -> dict[str, Any]:
    suffix = secrets.token_hex(4)
    user_suffix = secrets.token_hex(3)
    password = secrets.token_urlsafe(40)
    state = {
        "format": 1,
        "status": "PLANNED",
        "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "domain": DOMAIN,
        "document_root": DOCUMENT_ROOT,
        "private_root": PRIVATE_ROOT,
        "database": f"{ACCOUNT}_academixy_stage_{suffix}",
        "database_user": f"{ACCOUNT}_academixy_stage_{user_suffix}",
        "database_password_dpapi": protect_secret(password),
    }
    del password
    write_json(STATE, state)
    return state


def preserve_legacy_plan() -> None:
    if not LEGACY_STATE.exists():
        return
    state = json.loads(LEGACY_STATE.read_text(encoding="utf-8"))
    prior_external_root = f"{HOME}/{DOMAIN}"
    expected_hash = hashlib.sha256(prior_external_root.encode()).hexdigest()
    if (state.get("status") == "PLANNED" and state.get("document_root") == DOCUMENT_ROOT
            and state.get("superseded_document_root_sha256") == expected_hash):
        state["document_root"] = prior_external_root
        state.pop("superseded_document_root_sha256", None)
        state.pop("updated_at", None)
        write_json(LEGACY_STATE, state)


def load_state() -> dict[str, Any]:
    preserve_legacy_plan()
    return json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else new_state()


def validate_state(state: dict[str, Any]) -> None:
    exact = {"domain": DOMAIN, "document_root": DOCUMENT_ROOT, "private_root": PRIVATE_ROOT}
    if any(state.get(key) != value for key, value in exact.items()):
        raise RuntimeError("Staging state target drift")
    if not re.fullmatch(r"sxndfomx_academixy_stage_[a-f0-9]{8}", str(state.get("database", ""))):
        raise RuntimeError("Staging database identity is invalid")
    if not re.fullmatch(r"sxndfomx_academixy_stage_[a-f0-9]{6}", str(state.get("database_user", ""))):
        raise RuntimeError("Staging database user identity is invalid")
    if len(state["database"]) > 64 or len(state["database_user"]) > 47:
        raise RuntimeError("Staging database identity exceeds verified cPanel limits")
    if state["document_root"] == PRODUCTION_ROOT or state["database"] == PRODUCTION_DATABASE:
        raise RuntimeError("Production target collision")


def inventory(panel: CPanel, state: dict[str, Any]) -> dict[str, Any]:
    domains = panel.call("DomainInfo", "list_domains")
    server = panel.call("Variables", "get_server_information") or {}
    databases = panel.call("Mysql", "list_databases") or []
    users = panel.call("Mysql", "list_users") or []
    ssl = panel.call("SSL", "installed_hosts") or []
    exact_ssl = any(
        DOMAIN == row.get("servername")
        or DOMAIN in (row.get("domains") or [])
        or DOMAIN in (row.get("fqdns") or [])
        for row in ssl if isinstance(row, dict)
    )
    return {
        "main_domain": domains.get("main_domain"),
        "document_root_policy": str(server.get("docroots_in_public_html_only", "")),
        "subdomains": sorted(domains.get("sub_domains", [])),
        "target_database_present": any(row.get("database") == state["database"] for row in databases),
        "target_user_present": any(row.get("user") == state["database_user"] for row in users),
        "target_user_databases": sorted(next((row.get("databases", []) for row in users if row.get("user") == state["database_user"]), [])),
        "production_database_present": any(row.get("database") == PRODUCTION_DATABASE for row in databases),
        "target_ssl_present": exact_ssl,
    }


def dns_readback() -> list[str]:
    try:
        return sorted({row[4][0] for row in socket.getaddrinfo(DOMAIN, 443, type=socket.SOCK_STREAM)})
    except OSError:
        return []


class Ledger:
    def __init__(self, directory: Path):
        self.directory = directory
        directory.mkdir(parents=True, exist_ok=False)
        self.path = directory / "operations.jsonl"

    def record(self, value: dict[str, Any]) -> None:
        with self.path.open("a", encoding="utf-8") as stream:
            stream.write(canonical({"at": dt.datetime.now(dt.timezone.utc).isoformat(), **value}) + "\n")
            stream.flush()
            os.fsync(stream.fileno())

    def operation(self, name: str, action: Callable[[], Any]) -> Any:
        operation_id = secrets.token_hex(12)
        self.record({"operation_id": operation_id, "operation": name, "phase": "INTENT"})
        try:
            result = action()
        except Exception as error:
            self.record({"operation_id": operation_id, "operation": name, "phase": "OUTCOME_UNKNOWN_STOP", "error_type": type(error).__name__})
            raise
        self.record({"operation_id": operation_id, "operation": name, "phase": "CONFIRMED"})
        return result


class ProcessLock:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError as error:
            raise RuntimeError("Staging apply lock exists; reconcile the prior operation and do not resume automatically") from error
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            stream.write(canonical({"pid": os.getpid(), "created_at": dt.datetime.now(dt.timezone.utc).isoformat()}) + "\n")
            stream.flush()
            os.fsync(stream.fileno())
        self.completed = False

    def complete(self) -> None:
        self.completed = True

    def close(self) -> None:
        if self.completed:
            self.path.unlink(missing_ok=True)


class Api2Refusal(RuntimeError):
    def __init__(self, module: str, function: str, result: dict[str, Any]):
        safe_values: list[str] = []
        for value in [*(result.get("errors") or []), *(result.get("messages") or [])]:
            if isinstance(value, str):
                safe_values.append(value[:500])
        for row in result.get("data") or []:
            if isinstance(row, dict) and isinstance(row.get("reason"), str):
                safe_values.append(row["reason"][:500])
        self.safe_receipt = {
            "api": "cpanel-api2",
            "module": module,
            "function": function,
            "event_result": str(result.get("event", {}).get("result", ""))[:20],
            "sanitized_messages": safe_values[:5],
        }
        super().__init__(f"{module}/{function} API 2 refused request")


def post_call(panel: CPanel, module: str, function: str, params: dict[str, Any]) -> Any:
    """Mutation transport: secrets are form-encoded in the POST body, never the URL."""
    url = f"{panel.base}/execute/{module}/{function}"
    body = urllib.parse.urlencode(params).encode("utf-8")
    request = urllib.request.Request(url, data=body, headers={
        "Authorization": panel.auth,
        "Content-Type": "application/x-www-form-urlencoded",
    }, method="POST")
    with panel.opener.open(request, timeout=45) as response:
        result = json.loads(response.read(8 * 1024 * 1024))
    if result.get("status") != 1 or result.get("errors"):
        raise RuntimeError(f"{module}/{function} API refused request")
    return result.get("data")


def api2_post(panel: CPanel, module: str, function: str, params: dict[str, Any]) -> Any:
    """cPanel API 2 mutation transport with parameters in a POST body."""
    url = f"{panel.base}/json-api/cpanel"
    body = urllib.parse.urlencode({
        "cpanel_jsonapi_user": panel.config["username"],
        "cpanel_jsonapi_apiversion": 2,
        "cpanel_jsonapi_module": module,
        "cpanel_jsonapi_func": function,
        **params,
    }).encode("utf-8")
    request = urllib.request.Request(url, data=body, headers={
        "Authorization": panel.auth,
        "Content-Type": "application/x-www-form-urlencoded",
    }, method="POST")
    with panel.opener.open(request, timeout=45) as response:
        result = json.loads(response.read(8 * 1024 * 1024)).get("cpanelresult", {})
    rows = result.get("data") or []
    if str(result.get("event", {}).get("result")) != "1" or result.get("error") or any(str(row.get("result")) == "0" for row in rows if isinstance(row, dict)):
        raise Api2Refusal(module, function, result)
    return rows


def ensure_absent(before: dict[str, Any]) -> None:
    if before["main_domain"] != MAIN_DOMAIN:
        raise RuntimeError("cPanel account does not own the expected main domain")
    if DOMAIN in before["subdomains"] or before["target_database_present"] or before["target_user_present"]:
        raise RuntimeError("A proposed staging resource already exists; use read-only reconcile")
    if before["document_root_policy"] != "1":
        raise RuntimeError("The reviewed nested-root plan does not match the verified hosting policy")
    if not before["production_database_present"]:
        raise RuntimeError("Production database inventory changed; staging provisioning refused")


def ensure_directory(panel: CPanel, parent: str, name: str, permissions: str) -> None:
    existing = panel.listing_including_hidden(parent)
    if any(row.get("file") == name for row in existing):
        raise RuntimeError(f"Refusing to reuse existing hosted path: {parent}/{name}")
    panel.mkdir(parent, name, permissions=permissions)


def directory_metadata(panel: CPanel, parent: str, name: str, permissions: int, expected_uid: int) -> dict[str, Any]:
    rows = panel.listing_including_hidden(parent)
    row = next((item for item in rows if item.get("file") == name), None)
    if not row or row.get("type") != "dir" or int(row.get("mode", 0)) & 0o777 != permissions or int(row.get("uid", -1)) != expected_uid:
        raise RuntimeError(f"Hosted directory readback failed: {parent}/{name}")
    return {"file": name, "type": "dir", "mode": oct(int(row["mode"]) & 0o777), "uid": int(row["uid"])}


def file_content(panel: CPanel, directory: str, filename: str) -> bytes:
    data = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})
    content = data.get("content") if isinstance(data, dict) else None
    if not isinstance(content, str):
        raise RuntimeError("Hosted file readback was unavailable")
    return content.encode("utf-8")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None


def https_denial_readback(dns_addresses: list[str], opener: Any = None) -> str:
    if not dns_addresses:
        return "DNS_PENDING"
    url = f"https://{DOMAIN}/"
    selected_opener = opener or urllib.request.build_opener(NoRedirect)
    try:
        with selected_opener.open(urllib.request.Request(url), timeout=20) as response:
            if response.geturl() != url:
                return "UNEXPECTED_REDIRECT"
            return "UNEXPECTED_PUBLIC_SUCCESS"
    except urllib.error.HTTPError as error:
        if error.code == 403 and error.geturl() == url:
            return "TLS_VALID_INGRESS_DENIED"
        if 300 <= error.code < 400:
            return "UNEXPECTED_REDIRECT"
        return f"UNEXPECTED_HTTP_{error.code}"
    except Exception:
        return "TLS_OR_ROUTE_PENDING"


def closed_ingress_status(readback: str) -> str:
    if readback.startswith("UNEXPECTED_"):
        raise RuntimeError(f"Hosted ingress denial failed: {readback}")
    if readback == "TLS_VALID_INGRESS_DENIED":
        return "RESOURCES_CREATED_INGRESS_DENIED_VERIFIED"
    return "RESOURCES_CREATED_DENY_BYTES_INSTALLED_HTTP_UNVERIFIED"


def apply(panel: CPanel, state: dict[str, Any], ledger: Ledger) -> dict[str, Any]:
    before = inventory(panel, state)
    ensure_absent(before)
    write_json(ledger.directory / "before.json", before)
    state["status"] = "APPLYING"
    write_json(STATE, state)

    home_rows = panel.listing_including_hidden(HOME)
    public_row = next((row for row in home_rows if row.get("file") == "public_html" and row.get("type") == "dir"), None)
    if not public_row:
        raise RuntimeError("cPanel account owner UID could not be established")
    account_uid = int(public_row["uid"])

    ledger.operation("create-denied-document-root", lambda: ensure_directory(panel, DOCUMENT_ROOT_PARENT, DOCUMENT_ROOT_NAME, "0750"))
    directory_metadata(panel, DOCUMENT_ROOT_PARENT, DOCUMENT_ROOT_NAME, 0o750, account_uid)
    ledger.operation("install-deny-rule", lambda: panel.upload_new(DOCUMENT_ROOT, ".htaccess", DENY_RULE, overwrite=False))
    if file_content(panel, DOCUMENT_ROOT, ".htaccess") != DENY_RULE:
        raise RuntimeError("Deny rule byte readback failed")
    ledger.operation("install-nonexecuting-placeholder", lambda: panel.upload_new(DOCUMENT_ROOT, "index.html", PLACEHOLDER, overwrite=False))
    if file_content(panel, DOCUMENT_ROOT, "index.html") != PLACEHOLDER:
        raise RuntimeError("Closed placeholder byte readback failed")
    ledger.operation("create-private-root", lambda: ensure_directory(panel, HOME, "academixy-staging-private-v1", "0700"))
    directory_metadata(panel, HOME, "academixy-staging-private-v1", 0o700, account_uid)
    for child in ["uploads", "mail-capture", "logs", "rollback"]:
        ledger.operation(f"create-private-{child}", lambda child=child: ensure_directory(panel, PRIVATE_ROOT, child, "0700"))
        directory_metadata(panel, PRIVATE_ROOT, child, 0o700, account_uid)

    ledger.operation("create-staging-database", lambda: post_call(panel, "Mysql", "create_database", {"name": state["database"]}))
    password = unprotect_secret(state["database_password_dpapi"])
    try:
        ledger.operation("create-staging-database-user", lambda: post_call(panel, "Mysql", "create_user", {"name": state["database_user"], "password": password}))
    finally:
        password = ""
    ledger.operation("grant-user-only-staging-database", lambda: post_call(panel, "Mysql", "set_privileges_on_database", {
        "user": state["database_user"], "database": state["database"], "privileges": "ALL PRIVILEGES",
    }))

    database_readback = inventory(panel, state)
    if database_readback["target_user_databases"] != [state["database"]]:
        raise RuntimeError("Staging database user has unexpected database grants")
    write_json(ledger.directory / "database-readback.json", database_readback)

    ledger.operation("map-staging-subdomain", lambda: api2_post(panel, "SubDomain", "addsubdomain", {
        "domain": "staging", "rootdomain": MAIN_DOMAIN, "dir": "/" + DOCUMENT_ROOT_RELATIVE, "disallowdot": 1,
    }))
    domain_readback = inventory(panel, state)
    if DOMAIN not in domain_readback["subdomains"]:
        raise RuntimeError("Staging subdomain mapping was not confirmed")
    domain_data = panel.call("DomainInfo", "single_domain_data", {"domain": DOMAIN})
    if not isinstance(domain_data, dict) or domain_data.get("domain") != DOMAIN or domain_data.get("documentroot") != DOCUMENT_ROOT or domain_data.get("owner") != ACCOUNT:
        raise RuntimeError("Staging virtual-host document root was not confirmed")
    domain_readback["document_root"] = domain_data["documentroot"]
    domain_readback["owner"] = domain_data["owner"]
    domain_readback["dns_addresses"] = dns_readback()
    write_json(ledger.directory / "domain-readback.json", domain_readback)

    after = inventory(panel, state)
    after["dns_addresses"] = dns_readback()
    after["https_denial"] = https_denial_readback(after["dns_addresses"])
    final_status = closed_ingress_status(after["https_denial"])
    if after["target_user_databases"] != [state["database"]] or DOMAIN not in after["subdomains"]:
        raise RuntimeError("Final staging resource readback failed")
    write_json(ledger.directory / "after.json", after)
    state["status"] = final_status
    state["evidence"] = str(ledger.directory)
    write_json(STATE, state)
    return after


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--confirm", default="")
    parser.add_argument("--config", type=Path, default=None)
    arguments = parser.parse_args()
    state = load_state()
    validate_state(state)
    public = {key: value for key, value in state.items() if key != "database_password_dpapi"}
    if not arguments.apply:
        print(json.dumps({"status": "PLANNED_NOT_APPLIED", "state": public}, indent=2))
        return
    if arguments.confirm != DOMAIN:
        raise RuntimeError(f"Apply requires --confirm {DOMAIN}")
    if state["status"] != "PLANNED":
        raise RuntimeError("Existing staging operation requires read-only reconciliation; automatic resume is forbidden")
    process_lock = ProcessLock(LOCK)
    try:
        panel = CPanel(str(arguments.config) if arguments.config else None)
        if panel.config.get("username") != ACCOUNT:
            raise RuntimeError("Unexpected cPanel account")
        stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        ledger = Ledger(ROOT / "storage" / "deployments" / f"{stamp}-staging-subdomain-resources")
        try:
            result = apply(panel, state, ledger)
        except Exception:
            state["status"] = "OUTCOME_UNKNOWN_RECONCILE_ONLY"
            state["evidence"] = str(ledger.directory)
            write_json(STATE, state)
            raise
        manifest = {
            "status": state["status"],
            "domain": DOMAIN,
            "document_root": DOCUMENT_ROOT,
            "private_root": PRIVATE_ROOT,
            "database_name_sha256": hashlib.sha256(state["database"].encode()).hexdigest(),
            "database_user_sha256": hashlib.sha256(state["database_user"].encode()).hexdigest(),
            "hosting_resources_created": True,
            "empty_database_created": True,
            "application_tables_or_rows_changed": False,
            "ingress_open": False if result["https_denial"] == "TLS_VALID_INGRESS_DENIED" else None,
            "deny_rule_bytes_verified": True,
            "http_403_verified": result["https_denial"] == "TLS_VALID_INGRESS_DENIED",
            "application_uploaded": False,
            "oauth_clients_changed": False,
            "production_application_or_database_changed": False,
            "ssl_observed": result["target_ssl_present"],
            "dns_observed": bool(result["dns_addresses"]),
            "https_denial": result["https_denial"],
            "autossl_started": False,
        }
        write_json(ledger.directory / "receipt-manifest.json", manifest)
        process_lock.complete()
    finally:
        process_lock.close()
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
