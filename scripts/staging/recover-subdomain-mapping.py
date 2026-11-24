"""One-time, evidence-bound recovery after the refused UAPI subdomain call."""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets

SOURCE = Path(__file__).with_name("provision-subdomain-resources.py")
spec = importlib.util.spec_from_file_location("academixy_stage_resources", SOURCE)
if spec is None or spec.loader is None:
    raise RuntimeError("Staging resource operator is unavailable")
operator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(operator)
RECOVERY_LOCK = operator.ROOT / "storage" / "local" / "staging-subdomain.recovery.lock"


def write_json(path: Path, value: object) -> None:
    operator.write_json(path, value)


def write_bytes(path: Path, value: bytes) -> None:
    with path.open("xb") as stream:
        stream.write(value)
        stream.flush()
        os.fsync(stream.fileno())


def write_exclusive_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError as error:
        raise RuntimeError("The one-shot staging mapping intent already exists; automatic retry is forbidden") from error
    with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
        stream.write(json.dumps(value, indent=2, sort_keys=True) + "\n")
        stream.flush()
        os.fsync(stream.fileno())


def production_hashes(panel) -> dict[str, str]:
    return {
        "htaccess_sha256": hashlib.sha256(operator.file_content(panel, operator.PRODUCTION_ROOT, ".htaccess")).hexdigest(),
        "index_sha256": hashlib.sha256(operator.file_content(panel, operator.PRODUCTION_ROOT, "index.html")).hexdigest(),
    }


def record(path: Path, value: dict[str, object]) -> None:
    with path.open("a", encoding="utf-8") as stream:
        stream.write(operator.canonical({"at": dt.datetime.now(dt.timezone.utc).isoformat(), **value}) + "\n")
        stream.flush()
        os.fsync(stream.fileno())


def operation(log: Path, name: str, action):
    operation_id = secrets.token_hex(12)
    record(log, {"operation_id": operation_id, "operation": name, "phase": "RECOVERY_INTENT"})
    try:
        result = action()
    except Exception as error:
        failure = {"operation_id": operation_id, "operation": name, "phase": "RECOVERY_OUTCOME_UNKNOWN_STOP", "error_type": type(error).__name__}
        safe_receipt = getattr(error, "safe_receipt", None)
        if isinstance(safe_receipt, dict):
            failure["sanitized_refusal"] = safe_receipt
        record(log, failure)
        raise
    record(log, {"operation_id": operation_id, "operation": name, "phase": "RECOVERY_CONFIRMED"})
    return result


def reconcile(panel, state: dict[str, object]) -> tuple[dict[str, object], int, int]:
    facts = operator.inventory(panel, state)
    if (facts["subdomains"] != ["media.academixy.com"] or not facts["target_database_present"]
            or not facts["target_user_present"] or facts["target_user_databases"] != [state["database"]]
            or not facts["production_database_present"] or facts["target_ssl_present"]):
        raise RuntimeError("Recovery resource inventory does not match the stopped operation")
    home = panel.listing_including_hidden(operator.HOME)
    public = next((row for row in home if row.get("file") == "public_html" and row.get("type") == "dir"), None)
    private = next((row for row in home if row.get("file") == "academixy-staging-private-v1" and row.get("type") == "dir"), None)
    if not public or not private or int(private.get("mode", 0)) & 0o777 != 0o700 or int(private.get("uid", -1)) != int(public.get("uid", -2)):
        raise RuntimeError("Recovery private-root boundary is not exact")
    account_uid = int(public["uid"])
    rows = panel.listing_including_hidden(operator.DOCUMENT_ROOT_PARENT)
    document = next((row for row in rows if row.get("file") == operator.DOCUMENT_ROOT_NAME and row.get("type") == "dir"), None)
    if not document or int(document.get("uid", -1)) != account_uid or int(document.get("mode", 0)) & 0o777 not in (0o750, 0o755):
        raise RuntimeError("Recovery document-root boundary is not exact")
    for child in ["uploads", "mail-capture", "logs", "rollback"]:
        operator.directory_metadata(panel, operator.PRIVATE_ROOT, child, 0o700, account_uid)
    if operator.file_content(panel, operator.DOCUMENT_ROOT, ".htaccess") != operator.DENY_RULE:
        raise RuntimeError("Recovery deny-rule bytes changed")
    if operator.file_content(panel, operator.DOCUMENT_ROOT, "index.html") != operator.PLACEHOLDER:
        raise RuntimeError("Recovery placeholder bytes changed")
    return facts, account_uid, int(document.get("mode", 0)) & 0o777


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--recover", action="store_true")
    parser.add_argument("--confirm", default="")
    parser.add_argument("--config", type=Path, required=True)
    arguments = parser.parse_args()
    if not arguments.recover or arguments.confirm != operator.DOMAIN:
        raise RuntimeError(f"Recovery requires --recover --confirm {operator.DOMAIN}")
    state = json.loads(operator.STATE.read_text(encoding="utf-8"))
    operator.validate_state(state)
    if state.get("status") != "OUTCOME_UNKNOWN_RECONCILE_ONLY" or not operator.LOCK.exists():
        raise RuntimeError("No stopped staging operation is eligible for recovery")
    evidence = Path(str(state.get("evidence", ""))).resolve()
    allowed = (operator.ROOT / "storage" / "deployments").resolve()
    if allowed not in evidence.parents or not evidence.is_dir() or not (evidence / "operations.jsonl").is_file():
        raise RuntimeError("Recovery evidence path is invalid")
    recovery_lock = operator.ProcessLock(RECOVERY_LOCK)
    try:
        panel = operator.CPanel(str(arguments.config))
        if panel.config.get("username") != operator.ACCOUNT:
            raise RuntimeError("Unexpected cPanel account")
        facts, account_uid, document_mode = reconcile(panel, state)
        production_before = production_hashes(panel)
        write_json(evidence / "recovery-before.json", {"resources": facts, "production_file_hashes": production_before})
        log = evidence / "operations.jsonl"
        original_incident_hash = hashlib.sha256(log.read_bytes()).hexdigest()
        mapping_intent = evidence / "recovery-mapping-intent.json"
        write_exclusive_json(mapping_intent, {
            "format": 1,
            "operation": "one-shot-cpanel-api2-subdomain-mapping",
            "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
            "domain": operator.DOMAIN,
            "document_root": operator.DOCUMENT_ROOT,
            "incident_operations_sha256": original_incident_hash,
            "database_name_sha256": hashlib.sha256(str(state["database"]).encode()).hexdigest(),
            "database_user_sha256": hashlib.sha256(str(state["database_user"]).encode()).hexdigest(),
        })
        if document_mode != 0o750:
            operation(log, "recovery-chmod-denied-document-root", lambda: panel.chmod(operator.DOCUMENT_ROOT_RELATIVE, "0750"))
            operator.directory_metadata(panel, operator.DOCUMENT_ROOT_PARENT, operator.DOCUMENT_ROOT_NAME, 0o750, account_uid)
        operation(log, "recovery-map-staging-subdomain-api2", lambda: operator.api2_post(panel, "SubDomain", "addsubdomain", {
            "domain": "staging", "rootdomain": operator.MAIN_DOMAIN,
            "dir": "/" + operator.DOCUMENT_ROOT_RELATIVE, "disallowdot": 1,
        }))
        domain = panel.call("DomainInfo", "single_domain_data", {"domain": operator.DOMAIN})
        if not isinstance(domain, dict) or domain.get("domain") != operator.DOMAIN or domain.get("documentroot") != operator.DOCUMENT_ROOT or domain.get("owner") != operator.ACCOUNT:
            raise RuntimeError("Recovered staging virtual host was not confirmed")
        rows = panel.listing_including_hidden(operator.DOCUMENT_ROOT_PARENT)
        document = next((row for row in rows if row.get("file") == operator.DOCUMENT_ROOT_NAME), None)
        if not document or int(document.get("mode", 0)) & 0o777 != 0o750:
            operation(log, "recovery-restore-document-root-mode", lambda: panel.chmod(operator.DOCUMENT_ROOT_RELATIVE, "0750"))
        operator.directory_metadata(panel, operator.DOCUMENT_ROOT_PARENT, operator.DOCUMENT_ROOT_NAME, 0o750, account_uid)
        after = operator.inventory(panel, state)
        after["dns_addresses"] = operator.dns_readback()
        after["owned_server_ip"] = str(domain.get("ip") or "")
        if after["dns_addresses"] and after["owned_server_ip"] not in after["dns_addresses"]:
            raise RuntimeError("Staging DNS does not resolve to the owned server IP")
        after["https_denial"] = operator.https_denial_readback(after["dns_addresses"])
        final_status = operator.closed_ingress_status(after["https_denial"])
        if operator.DOMAIN not in after["subdomains"] or after["target_user_databases"] != [state["database"]]:
            raise RuntimeError("Recovered staging resource readback failed")
        deny_after = operator.file_content(panel, operator.DOCUMENT_ROOT, ".htaccess")
        if deny_after != operator.DENY_RULE:
            write_bytes(evidence / "recovery-staging-deny-drift.bin", deny_after)
            raise RuntimeError("Staging deny-rule bytes drifted during domain mapping")
        production_after = production_hashes(panel)
        write_json(evidence / "recovery-production-after.json", production_after)
        if production_after != production_before:
            raise RuntimeError("Production public files changed during staging recovery")
        write_json(evidence / "recovery-after.json", {"resources": after, "production_file_hashes": production_after})
        state["status"] = final_status
        state["recovered_at"] = dt.datetime.now(dt.timezone.utc).isoformat()
        write_json(operator.STATE, state)
        receipt = {
            "status": final_status,
            "recovery": "documented-cpanel-api2-after-exact-read-only-reconciliation",
            "domain": operator.DOMAIN,
            "document_root": operator.DOCUMENT_ROOT,
            "database_name_sha256": hashlib.sha256(str(state["database"]).encode()).hexdigest(),
            "database_user_sha256": hashlib.sha256(str(state["database_user"]).encode()).hexdigest(),
            "application_uploaded": False,
            "application_tables_or_rows_changed": False,
            "oauth_clients_changed": False,
            "production_application_or_database_changed": False,
            "production_public_files_unchanged": True,
            "production_public_file_hashes": production_after,
            "deny_rule_bytes_verified": True,
            "ingress_open": False if after["https_denial"] == "TLS_VALID_INGRESS_DENIED" else None,
            "http_403_verified": after["https_denial"] == "TLS_VALID_INGRESS_DENIED",
            "autossl_started": False,
        }
        write_json(evidence / "recovery-receipt-manifest.json", receipt)
        write_json(evidence / "recovery-mapping-outcome.json", {
            "status": "CONFIRMED",
            "intent_sha256": hashlib.sha256(mapping_intent.read_bytes()).hexdigest(),
            "confirmed_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        })
        recovery_lock.complete()
    except Exception:
        state["status"] = "OUTCOME_UNKNOWN_RECONCILE_ONLY"
        write_json(operator.STATE, state)
        raise
    finally:
        recovery_lock.close()
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
