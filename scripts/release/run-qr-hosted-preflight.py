"""Run only the pinned read-only Academixy preflight using a bounded cPanel job."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import secrets
import sys
import time
from urllib.parse import urlencode
from urllib.request import Request
import uuid
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

PRIVATE = "/home/sxndfomx/academixy-private-config"
SOURCE_SHA = "2a174852c92ec1d41e36d4697f718f050408d46a4d7f9c241bb2c89dd5c4021a"
SOURCE = "qr-hosted-preflight-" + SOURCE_SHA[:16] + ".php"


def cron(panel, function, **values):
    query = urlencode(dict(cpanel_jsonapi_user="sxndfomx", cpanel_jsonapi_apiversion=2,
                           cpanel_jsonapi_module="Cron", cpanel_jsonapi_func=function, **values))
    request = Request(panel.base + "/json-api/cpanel?" + query, headers={"Authorization": panel.auth})
    with panel.opener.open(request, timeout=18) as response:
        result = json.loads(response.read(524288))["cpanelresult"]
    if result.get("event", {}).get("result") != 1 or result.get("error"):
        raise RuntimeError(f"cron_{function}_refused")
    rows = result.get("data") or []
    if function != "listcron" and (len(rows) != 1 or rows[0].get("status") != 1):
        raise RuntimeError(f"cron_{function}_not_confirmed")
    return rows


def jobs(panel):
    return [job for job in cron(panel, "listcron") if isinstance(job.get("command"), str)]


def signature(items):
    fields = ("linekey", "command", "minute", "hour", "day", "month", "weekday")
    return sorted(tuple(str(item.get(field)) for field in fields) for item in items)


def readback(panel, name):
    result = panel.call("Fileman", "get_file_content", {"dir": PRIVATE, "file": name})
    value = result.get("content") if isinstance(result, dict) else None
    if not isinstance(value, str):
        raise RuntimeError("unexpected_file_readback")
    return value.encode()


def uapi_post(panel, function, **params):
    request = Request(panel.base + "/execute/Mysql/" + function, data=urlencode(params).encode(),
                      method="POST", headers={"Authorization": panel.auth,
                                              "Content-Type": "application/x-www-form-urlencoded"})
    with panel.opener.open(request, timeout=25) as response:
        result = json.loads(response.read(524288))
    if result.get("status") != 1 or result.get("errors"):
        raise RuntimeError("mysql_" + function + "_not_confirmed")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--backup", action="store_true")
    modes.add_argument("--restore", action="store_true")
    modes.add_argument("--release", action="store_true")
    modes.add_argument("--qr-issue", metavar="SCHOOL")
    modes.add_argument("--qr-verify-revoked", nargs=2, metavar=("SCHOOL", "GRANT"))
    modes.add_argument("--qr-find-owner-school", metavar="EMAIL")
    modes.add_argument("--school-demo-seed", metavar="SCHOOL_CODE")
    modes.add_argument("--guymhan-file-proof", action="store_true")
    modes.add_argument("--billing-schema", action="store_true")
    modes.add_argument("--billing-pilot-readiness", action="store_true")
    parser.add_argument("--reuse-owned-empty-restore", action="store_true")
    args = parser.parse_args()
    live = ["issue", args.qr_issue] if args.qr_issue else None
    if args.qr_verify_revoked:
        live = ["verify-revoked", *args.qr_verify_revoked]
    if live and (not re.fullmatch(r"school_[A-Za-z0-9]{13}", live[1])
                 or (len(live) == 3 and not re.fullmatch(r"[a-f0-9]{32}", live[2]))):
        parser.error("expected an exact school code and, for revocation, an exact grant ID")
    if args.qr_find_owner_school:
        owner_email = args.qr_find_owner_school
        if len(owner_email) > 254 or not re.fullmatch(r"[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+", owner_email):
            parser.error("expected an email address for the active school owner")
        live = ["find-owner-school", owner_email]
    if args.school_demo_seed:
        if args.school_demo_seed != "cdb8e45382e08":
            parser.error("the seed release is pinned to the verified school")
        live = ["seed-demo", args.school_demo_seed]
    if args.guymhan_file_proof:
        live = ["guymhan-file-proof"]
    if args.billing_schema:
        live = ["billing-schema"]
    if args.billing_pilot_readiness:
        live = ["billing-pilot-readiness"]
    panel = CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("unexpected_account")
    source, source_sha, arguments = SOURCE, SOURCE_SHA, ""
    restore_user = None
    restore_db = None
    nonce = secrets.token_hex(8)
    run = Path(__file__).resolve().parents[2] / "storage" / "deployments" / (
        ("qr-hosted-lifecycle-" if live else "qr-hosted-release-" if args.release else "qr-hosted-restore-" if args.restore else "qr-hosted-backup-" if args.backup else "qr-hosted-preflight-") + nonce)
    run.mkdir(parents=False)

    def save(name, obj):
        with (run / name).open("x", encoding="utf-8") as handle:
            json.dump(obj, handle, indent=2)
            handle.flush()
            os.fsync(handle.fileno())

    before = jobs(panel)
    if any(any(prefix in row["command"] for prefix in ("qr-hosted-preflight-", "qr-hosted-backup-", "qr-hosted-restore-", "qr-hosted-release-", "qr-hosted-lifecycle-"))
           for row in before):
        raise RuntimeError("prior_qr_job_requires_reconciliation")
    if args.release:
        base = run.parent
        restore_dir = base / "qr-hosted-restore-b32e7e37998ee24c"
        restored = json.loads((restore_dir / "restore.json").read_text(encoding="utf-8"))
        restore_result = json.loads((restore_dir / "result.json").read_text(encoding="utf-8"))
        restore_intent = json.loads((restore_dir / "intent.json").read_text(encoding="utf-8"))
        if (restored.get("status") != "PRODUCTION_SNAPSHOT_RESTORED_ISOLATED" or restored.get("tables") != 126
                or restore_result.get("cleanup") != "verified" or restore_result.get("failure") is not None
                or restored.get("production_changed") is not False or restored.get("applied_count") != 23):
            raise RuntimeError("release_requires_verified_isolated_restore")
        restore_name = restore_intent["result_filename"]
        restore_bytes = readback(panel, restore_name)
        if json.loads(restore_bytes) != restored:
            raise RuntimeError("restore_receipt_remote_mismatch")
        preflight = base / "qr-hosted-preflight-4889d07b9491a642"
        live = json.loads((preflight / "ledger.json").read_text(encoding="utf-8"))
        overlay = preflight / "disabled-overlay-491a0cc8"
        plan = json.loads((overlay / "manifest.json").read_text(encoding="utf-8"))
        if (plan.get("status") != "LOCAL_OVERLAY_PREPARED" or plan.get("from") != 23
                or plan.get("through") != 29 or len(plan["files"]) != 13):
            raise RuntimeError("release_overlay_not_verified")
        package = "qr-release-" + nonce
        plan.update({"admission_id": str(uuid.uuid4()), "restore_file": restore_name,
                     "restore_receipt_sha256": hashlib.sha256(restore_bytes).hexdigest(),
                     "backup_sha256": restored["backup_sha256"], "database_sha256": live["database_scope_sha256"],
                     "source_base": "c0e5695555fbc7008e54ab3e3233f5aad602303f", "executor": {}})
        archive = io.BytesIO()
        project = Path(__file__).resolve().parents[2]
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
            for path, hashes in plan["files"].items():
                value = (overlay / "candidate" / path).read_bytes()
                if hashlib.sha256(value).hexdigest() != hashes["candidate"]:
                    raise RuntimeError("staged_local_bytes_drift")
                bundle.writestr(path, value)
            for name in ("HostedCanonicalUpgrade.php", "CanonicalMigrator.php", "MigrationDefinition.php", "canonical-manifest.php"):
                value = (project / "api" / "database" / name).read_bytes()
                plan["executor"][name] = hashlib.sha256(value).hexdigest()
                bundle.writestr("database/" + name, value)
            plan_bytes = json.dumps(plan, indent=2).encode()
            bundle.writestr("release.json", plan_bytes)
        plan_hash = hashlib.sha256(plan_bytes).hexdigest()
        save("release-plan.json", plan)
        print(json.dumps({"status": "RELEASE_PLAN_RECORDED", "evidence": str(run), "package": package}), flush=True)
        panel.mkdir(PRIVATE, package, permissions="0700")
        panel.upload_new(PRIVATE + "/" + package, "payload.zip", archive.getvalue(), overwrite=False)
        panel.extract_zip(f"academixy-private-config/{package}/payload.zip", PRIVATE + "/" + package)
        candidate = Path(__file__).with_name("academixy-qr-hosted-release.php").read_bytes()
        source_sha = hashlib.sha256(candidate).hexdigest()
        source = "qr-hosted-release-" + source_sha[:16] + ".php"
        if not any(row.get("file") == source for row in panel.listing(PRIVATE)):
            panel.upload_new(PRIVATE, source, candidate, overwrite=False)
        arguments = " " + package + " " + plan_hash
    if args.restore:
        base = run.parent
        prior = json.loads((base / "qr-hosted-backup-75b0a01fb3da26ca/backup.json").read_text(encoding="utf-8"))
        original = json.loads((base / "qr-hosted-preflight-4889d07b9491a642/ledger.json").read_text(encoding="utf-8"))
        if prior["status"] != "PRODUCTION_BACKUP_BYTE_VERIFIED" or prior["database_changed"] or len(original["applied"]) != 23:
            raise RuntimeError("restore_requires_verified_live_backup")
        suffix = nonce[:8]
        restore_db = "sxndfomx_acxrs" + suffix
        restore_user = "sxndfomx_acxru" + suffix
        databases = panel.call("Mysql", "list_databases")
        if args.reuse_owned_empty_restore:
            old = base / "qr-hosted-restore-c83576ce11b7a618"
            stopped = json.loads((old / "restore.json").read_text(encoding="utf-8"))
            record = json.loads((old / "restore-scope.json").read_text(encoding="utf-8"))
            restore_db = record["database"]
            matches = [row for row in databases if row.get("database") == restore_db]
            if (restore_db != "sxndfomx_acxrsc83576ce" or stopped != {"status":"RESTORE_STOPPED","stage":"scope"}
                    or len(matches) != 1 or matches[0].get("users") != []):
                raise RuntimeError("existing_owned_restore_scope_changed")
        elif any(row.get("database") == restore_db for row in databases):
            raise RuntimeError("restore_database_already_exists")
        if any(row.get("user") == restore_user for row in panel.call("Mysql", "list_users")):
            raise RuntimeError("restore_user_already_exists")
        save("restore-scope.json", {"database": restore_db, "username": restore_user, "backup_sha256": prior["sha256"]})
        print(json.dumps({"status": "RESTORE_SCOPE_RECORDED", "evidence": str(run)}), flush=True)
        password = secrets.token_hex(32)
        if not args.reuse_owned_empty_restore:
            uapi_post(panel, "create_database", name=restore_db)
        uapi_post(panel, "create_user", name=restore_user, password=password)
        uapi_post(panel, "set_privileges_on_database", user=restore_user, database=restore_db, privileges="ALL PRIVILEGES")
        candidate = Path(__file__).with_name("academixy-qr-hosted-restore.php").read_bytes()
        source_sha = hashlib.sha256(candidate).hexdigest()
        source = "qr-hosted-restore-" + source_sha[:16] + ".php"
        if not any(row.get("file") == source for row in panel.listing(PRIVATE)):
            panel.upload_new(PRIVATE, source, candidate, overwrite=False)
        config = "qr-restore-" + nonce + ".json"
        config_bytes = json.dumps({"database": restore_db, "username": restore_user, "password": password,
            "backup_dir": prior["backup_dir"], "sha256": prior["sha256"],
            "tables": sum(int(row["total"]) for row in prior["table_inventory"]), "applied": original["applied"]}).encode()
        panel.upload_new(PRIVATE, config, config_bytes, overwrite=False)
        panel.chmod("academixy-private-config/" + config, "0600")
        if not secrets.compare_digest(readback(panel, config), config_bytes):
            raise RuntimeError("private_restore_config_readback_mismatch")
        arguments = " " + config
    if args.backup:
        ledger = Path(__file__).resolve().parents[2] / "storage/deployments/qr-hosted-preflight-4889d07b9491a642/ledger.json"
        scope = json.loads(ledger.read_text(encoding="utf-8"))
        expected = scope.get("database_scope_sha256", "")
        if (scope.get("status") != "READ_ONLY_PREFLIGHT_COMPLETE" or len(scope.get("applied", [])) != 23
                or len(expected) != 64 or any(ch not in "0123456789abcdef" for ch in expected)):
            raise RuntimeError("backup_requires_verified_live_ledger")
        candidate = Path(__file__).with_name("academixy-qr-hosted-backup.php").read_bytes()
        source_sha = hashlib.sha256(candidate).hexdigest()
        source = "qr-hosted-backup-" + source_sha[:16] + ".php"
        if not any(row.get("file") == source for row in panel.listing(PRIVATE)):
            panel.upload_new(PRIVATE, source, candidate, overwrite=False)
        arguments = " " + expected
    if live:
        filenames = {"seed-demo": "academixy-school-demo-seed.php", "guymhan-file-proof": "guymhan-hosted-proof.php",
                     "billing-schema": "academixy-billing-schema-release.php",
                     "billing-pilot-readiness": "academixy-billing-pilot-readiness.php"}
        if args.billing_schema:
            migration = Path(__file__).resolve().parents[2] / "api/database/migrations/20261128_billing_identifiers.php"
            data = migration.read_bytes()
            pin = hashlib.sha256(data).hexdigest()
            if pin != "1dc8e46ba6822c43cba4a7d451d156a25328391dd2bf634041b383bc6494d9b5":
                raise RuntimeError("billing_migration_pin_changed")
            remote = "billing-identifiers-" + pin[:16] + ".php"
            if not any(row.get("file") == remote for row in panel.listing(PRIVATE)):
                panel.upload_new(PRIVATE, remote, data, overwrite=False)
            panel.chmod("academixy-private-config/" + remote, "0600")
            if readback(panel, remote) != data:
                raise RuntimeError("billing_migration_readback_mismatch")
        filename = filenames.get(live[0], "academixy-qr-live-test.php")
        candidate = Path(__file__).with_name(filename).read_bytes()
        source_sha = hashlib.sha256(candidate).hexdigest()
        source = "qr-hosted-lifecycle-" + source_sha[:16] + ".php"
        if not any(row.get("file") == source for row in panel.listing(PRIVATE)):
            panel.upload_new(PRIVATE, source, candidate, overwrite=False)
        panel.chmod("academixy-private-config/" + source, "0600")
        arguments = " " + " ".join(live[1:] if live[0] in filenames else live)
    if hashlib.sha256(readback(panel, source)).hexdigest() != source_sha:
        raise RuntimeError("preflight_source_drift")
    lock = f"{PRIVATE}/qr-preflight-{nonce}.lock"
    filename = f"qr-preflight-{nonce}.json"
    deadline = int(time.time()) + 140
    runtime = (
        "for runner in /opt/cpanel/ea-php83/root/usr/bin/php /opt/cpanel/ea-php82/root/usr/bin/php "
        "/opt/cpanel/ea-php84/root/usr/bin/php /usr/local/bin/php /usr/bin/php; do "
        "[ -x \"$runner\" ] && [ \"$(\"$runner\" -n -r 'echo PHP_SAPI;' 2>/dev/null)\" = cli ] && "
        f'{{ "$runner" -d display_errors=0 -d log_errors=0 {PRIVATE}/{source}{arguments}; exit; }}; '
        'done; printf \'{"status":"PREFLIGHT_STOPPED","stage":"require_php_cli"}\\n\''
    )
    command = (
        f'(umask 077; cd {PRIVATE} && [ "$(date +\\%s)" -lt {deadline} ]'
        f' && mkdir {lock} && {{ ({runtime})'
        f' > {filename}.partial 2>&1; mv {filename}.partial {filename}; }}) >/dev/null 2>&1'
    )
    save("intent.json", {"nonce": nonce, "source_sha256": source_sha, "deadline_epoch": deadline,
                         "result_filename": filename, "existing_job_count": len(before)})
    print(json.dumps({"status": "INTENT_RECORDED", "evidence": str(run)}), flush=True)
    failure = None
    receipt = None
    try:
        cron(panel, "add_line", command=command, minute="*", hour="*", day="*", month="*", weekday="*")
        while time.time() < deadline:
            try:
                available = any(row.get("file") == filename for row in panel.listing(PRIVATE))
            except (OSError, RuntimeError):
                time.sleep(5)
                continue
            if available:
                raw = readback(panel, filename)
                try:
                    receipt = json.loads(raw)
                except ValueError:
                    save("non_json.json", {"length": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
                                           "cgi_headers": raw.startswith(b"Status:") and b"Content-type:" in raw})
                    raise
                save("lifecycle.json" if live else "release.json" if args.release else "restore.json" if args.restore else "backup.json" if args.backup else "ledger.json", receipt)
                break
            time.sleep(5)
        if receipt is None:
            failure = "no_completed_result"
    except Exception as error:
        failure = type(error).__name__
    finally:
        cleanup = "unverified"
        try:
            after = jobs(panel)
            own = [row for row in after if nonce in row["command"]]
            other = [row for row in after if nonce not in row["command"]]
            if signature(other) != signature(before):
                raise RuntimeError("unrelated_cron_state_changed")
            if own:
                if len(own) != 1 or own[0]["command"] != command or int(own[0]["count"]) < 1:
                    raise RuntimeError("own_job_identity_unverified")
                cron(panel, "remove_line", line=int(own[0]["count"]))
            if signature(jobs(panel)) != signature(before):
                raise RuntimeError("cron_cleanup_readback_failed")
            cleanup = "verified"
        except Exception as error:
            failure = failure or type(error).__name__
        if args.restore and receipt is not None and cleanup == "verified":
            try:
                uapi_post(panel, "delete_user", name=restore_user)
                if any(row.get("user") == restore_user for row in panel.call("Mysql", "list_users")):
                    raise RuntimeError("restore_account_removal_unverified")
            except Exception as error:
                failure = failure or type(error).__name__
        save("result.json", {"status": receipt and receipt.get("status"), "cleanup": cleanup, "failure": failure})
    print(json.dumps({"status": receipt and receipt.get("status"), "cleanup": cleanup, "failure": failure,
                      "applied_count": len((receipt or {}).get("applied", [])), "evidence": str(run)}), flush=True)
    expected_status = ("MIGRATIONS_AND_DISABLED_BACKEND_VERIFIED" if args.release else
                       "PRODUCTION_SNAPSHOT_RESTORED_ISOLATED" if args.restore else
                       "PRODUCTION_BACKUP_BYTE_VERIFIED" if args.backup else "READ_ONLY_PREFLIGHT_COMPLETE")
    if live:
        expected_status = {"issue": "ISSUE_AND_READ_VERIFIED", "verify-revoked": "REVOCATION_VERIFIED",
                           "find-owner-school": "OWNER_SCHOOL_FOUND", "seed-demo": "SCHOOL_DEMO_SEED_VERIFIED",
                           "guymhan-file-proof": "GUYMHAN_SOURCE_HASH_READ",
                           "billing-schema": "BILLING_SCHEMA_VERIFIED",
                           "billing-pilot-readiness": "BILLING_PILOT_IDENTIFIED"}[live[0]]
    return 0 if not failure and receipt and receipt.get("status") == expected_status else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        print(json.dumps({"status": "STOPPED", "error_type": type(error).__name__}), file=sys.stderr)
        sys.exit(1)
