"""Provision and deploy an isolated Academixy cPanel path staging target.

This command refuses the production document root and database. Secrets
are generated locally in an ignored ``config/staging.local.json`` file and are
never written to release evidence or stdout.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import secrets
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel  # noqa: E402

PRODUCTION_DOMAIN = "academixy.com"
PRODUCTION_ROOT = "/home/sxndfomx/public_html"
PRODUCTION_DATABASE = "sxndfomx_academixy"
STAGING_URL = "https://academixy.com/staging"
STAGING_DOCROOT_RELATIVE = "public_html/staging"
STATE_PATH = ROOT / "config" / "staging.local.json"


def stamp() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def sha256(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def inventory(panel: CPanel) -> dict:
    domains = panel.call("DomainInfo", "list_domains")
    databases = panel.call("Mysql", "list_databases") or []
    users = panel.call("Mysql", "list_users") or []
    return {
        "domains": domains,
        "database_names": sorted(item.get("database") for item in databases if item.get("database")),
        "database_users": sorted(item.get("user") for item in users if item.get("user")),
    }


def create_state(panel: CPanel) -> dict:
    if STATE_PATH.exists():
        state = json.loads(STATE_PATH.read_text(encoding="utf-8-sig"))
        if state.get("format") == 1 and state.get("domain") == "staging.academixy.com":
            state.update({
                "format": 2,
                "base_url": STAGING_URL,
                "document_root": f"/home/{panel.config['username']}/{STAGING_DOCROOT_RELATIVE}",
                "staging_base": f"/home/{panel.config['username']}/{STAGING_DOCROOT_RELATIVE}",
            })
            state.pop("domain", None)
            write_json(STATE_PATH, state)
        return state
    username = panel.config["username"]
    state = {
        "format": 2,
        "base_url": STAGING_URL,
        "document_root": f"/home/{username}/{STAGING_DOCROOT_RELATIVE}",
        "staging_base": f"/home/{username}/{STAGING_DOCROOT_RELATIVE}",
        "private_root": f"/home/{username}/academixy-staging-private",
        "database": f"{username}_acadstg",
        "database_user": f"{username}_acadstg",
        "database_password": secrets.token_urlsafe(30),
        "jwt_secret": secrets.token_hex(48),
        "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }
    if state["document_root"] == PRODUCTION_ROOT or state["database"] == PRODUCTION_DATABASE:
        raise RuntimeError("Staging identity collides with production")
    write_json(STATE_PATH, state)
    return state


def validate_state(panel: CPanel, state: dict) -> None:
    username = panel.config["username"]
    expected = {
        "format": 2,
        "base_url": STAGING_URL,
        "document_root": f"/home/{username}/{STAGING_DOCROOT_RELATIVE}",
        "staging_base": f"/home/{username}/{STAGING_DOCROOT_RELATIVE}",
        "private_root": f"/home/{username}/academixy-staging-private",
        "database": f"{username}_acadstg",
        "database_user": f"{username}_acadstg",
    }
    if any(state.get(key) != value for key, value in expected.items()):
        raise RuntimeError("Staging state identity is not the allowlisted target")
    if state["document_root"] == PRODUCTION_ROOT or state["database"] == PRODUCTION_DATABASE:
        raise RuntimeError("Production target is forbidden")
    if not state["document_root"].startswith(PRODUCTION_ROOT + "/staging"):
        raise RuntimeError("Staging document root is outside the allowlisted path")
    if not state.get("database_password") or not state.get("jwt_secret"):
        raise RuntimeError("Staging secrets are incomplete")


def ensure_directory(panel: CPanel, parent: str, name: str, permissions: str = "0755") -> None:
    entries = panel.listing_including_hidden(parent)
    if any(item.get("file") == name and item.get("type") == "dir" for item in entries):
        return
    panel.mkdir(parent, name, permissions=permissions)


def provision(panel: CPanel, evidence: Path) -> dict:
    state = create_state(panel)
    validate_state(panel, state)
    before = inventory(panel)

    ensure_directory(panel, PRODUCTION_ROOT, "staging", "0755")

    current = inventory(panel)
    if state["database"] not in current["database_names"]:
        panel.call("Mysql", "create_database", {"name": state["database"]})
    current = inventory(panel)
    if state["database_user"] not in current["database_users"]:
        panel.call("Mysql", "create_user", {
            "name": state["database_user"],
            "password": state["database_password"],
        })
    panel.call("Mysql", "set_privileges_on_database", {
        "user": state["database_user"],
        "database": state["database"],
        "privileges": "ALL PRIVILEGES",
    })

    home = f"/home/{panel.config['username']}"
    ensure_directory(panel, home, "academixy-staging-private", "0700")
    ensure_directory(panel, state["private_root"], "uploads", "0700")
    ensure_directory(panel, state["document_root"], "media", "0755")

    env = "\n".join([
        "APP_ENV=staging",
        f"APP_URL={STAGING_URL}",
        "API_MOUNT_PATH=/staging/api",
        "DB_HOST=localhost",
        "DB_PORT=3306",
        f"DB_NAME={state['database']}",
        f"DB_USERNAME={state['database_user']}",
        f"DB_PASSWORD={state['database_password']}",
        f"JWT_SECRET={state['jwt_secret']}",
        f"PRIVATE_UPLOAD_PATH={state['private_root']}/uploads",
        f"PUBLIC_MEDIA_ROOT={state['document_root']}/media",
        "FINANCE_MODULE_ENABLED=false",
        "PAYROLL_MODULE_ENABLED=false",
        "MESSAGING_MODULE_ENABLED=false",
        "MAIL_TRANSPORT=disabled",
        "",
    ]).encode()
    panel.upload_new(state["private_root"], "api.env", env, overwrite=True)
    panel.chmod(f"academixy-staging-private/api.env", "0600")

    after = inventory(panel)
    verified = {
        "staging_directory_present": any(item.get("file") == "staging" and item.get("type") == "dir" for item in panel.listing_including_hidden(PRODUCTION_ROOT)),
        "database_present": state["database"] in after["database_names"],
        "database_user_present": state["database_user"] in after["database_users"],
        "production_domain_unchanged": before["domains"].get("main_domain") == after["domains"].get("main_domain") == PRODUCTION_DOMAIN,
        "production_database_present": PRODUCTION_DATABASE in after["database_names"],
    }
    if not all(verified.values()):
        raise RuntimeError("Staging provision readback was incomplete")
    receipt = {
        "status": "PROVISIONED",
        "at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "target": {key: state[key] for key in ("base_url", "document_root", "private_root", "database", "database_user")},
        "verified": verified,
        "secrets_written_to_ignored_state": True,
        "production_application_changed": False,
        "hosting_files_added": True,
    }
    write_json(evidence / "provision.json", receipt)
    return state


def file_content(panel: CPanel, directory: str, filename: str) -> bytes:
    data = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})
    content = data.get("content") if isinstance(data, dict) else None
    if not isinstance(content, str):
        raise RuntimeError("Remote file content was not returned")
    return content.encode()


def deploy(panel: CPanel, state: dict, archive: Path, evidence: Path) -> None:
    validate_state(panel, state)
    if not archive.is_file() or archive.suffix.lower() != ".zip":
        raise RuntimeError("A verified staging ZIP is required")
    verification = archive.parent / "package-verification.json"
    if not verification.is_file() or json.loads(verification.read_text(encoding="utf-8"))["status"] != "PASS":
        raise RuntimeError("Package verification receipt is missing")
    remote_name = f"academixy-staging-{secrets.token_hex(6)}.zip"
    panel.upload_new(state["staging_base"], remote_name, archive.read_bytes(), overwrite=False)
    try:
        panel.extract_zip(f"{STAGING_DOCROOT_RELATIVE}/{remote_name}", state["staging_base"])
    finally:
        panel.call("Fileman", "delete_file", {"path": f"{state['staging_base']}/{remote_name}"})

    root_htaccess = file_content(panel, state["document_root"], ".htaccess").decode()
    root_htaccess = root_htaccess.replace("RewriteBase /", "RewriteBase /staging/")
    root_htaccess = root_htaccess.replace("^/assets/", "^/staging/assets/")
    root_htaccess = root_htaccess.replace("!^/api [NC]", "!^/staging/api [NC]")
    panel.upload_new(state["document_root"], ".htaccess", root_htaccess.encode(), overwrite=True)

    api_dir = state["document_root"] + "/api"
    api_htaccess = file_content(panel, api_dir, ".htaccess").decode()
    api_htaccess = api_htaccess.replace("RewriteBase /api/", "RewriteBase /staging/api/")
    api_htaccess = "\n".join(line for line in api_htaccess.splitlines() if not line.startswith("SetEnv ACADEMIXY_ENV_FILE ")) + "\n"
    panel.upload_new(api_dir, ".htaccess", api_htaccess.encode(), overwrite=True)
    pointer = (state["private_root"] + "/api.env\n").encode()
    panel.upload_new(api_dir + "/config", "environment.path", pointer, overwrite=True)
    panel.chmod(f"{STAGING_DOCROOT_RELATIVE}/api/config/environment.path", "0640")

    index = file_content(panel, state["document_root"], "index.html")
    remote_root = file_content(panel, state["document_root"], ".htaccess")
    remote_api = file_content(panel, api_dir, ".htaccess")
    remote_pointer = file_content(panel, api_dir + "/config", "environment.path")
    receipt = {
        "status": "DEPLOYED_TO_ISOLATED_PATH_STAGING",
        "at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "base_url": STAGING_URL,
        "document_root": state["document_root"],
        "archive": {"name": archive.name, "bytes": archive.stat().st_size, "sha256": sha256(archive.read_bytes())},
        "readback": {
            "index_bytes": len(index), "index_sha256": sha256(index),
            "root_htaccess_sha256": sha256(remote_root),
            "api_htaccess_sha256": sha256(remote_api),
            "staging_rewrite_base_present": b"RewriteBase /staging/" in remote_root,
            "staging_api_exclusion_present": b"!^/staging/api [NC]" in remote_root,
            "staging_api_rewrite_base_present": b"RewriteBase /staging/api/" in remote_api,
            "private_env_pointer_present": remote_pointer == pointer,
            "unsupported_setenv_absent": b"SetEnv ACADEMIXY_ENV_FILE" not in remote_api,
        },
        "production_application_changed": False,
        "hosting_files_added": True,
    }
    if not all((receipt["readback"]["staging_rewrite_base_present"], receipt["readback"]["staging_api_exclusion_present"], receipt["readback"]["staging_api_rewrite_base_present"], receipt["readback"]["private_env_pointer_present"], receipt["readback"]["unsupported_setenv_absent"], receipt["readback"]["index_bytes"] > 0)):
        raise RuntimeError("Staging deployment readback failed")
    write_json(evidence / "deployment.json", receipt)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("inventory", "provision", "deploy", "all"))
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--evidence", type=Path)
    args = parser.parse_args()
    panel = CPanel()
    evidence = args.evidence or ROOT / "storage" / "deployments" / f"{stamp()}-staging"
    evidence.mkdir(parents=True, exist_ok=True)

    if args.action == "inventory":
        facts = inventory(panel)
        sanitized = {
            "domains": facts["domains"],
            "database_names": facts["database_names"],
            "database_user_count": len(facts["database_users"]),
        }
        write_json(evidence / "inventory.json", sanitized)
        print(json.dumps({"status": "INVENTORIED", "evidence": str(evidence)}, indent=2))
        return
    state = provision(panel, evidence) if args.action in ("provision", "all") else create_state(panel)
    if args.action in ("deploy", "all"):
        if not args.archive:
            raise RuntimeError("--archive is required")
        deploy(panel, state, args.archive.resolve(), evidence)
    print(json.dumps({"status": args.action.upper(), "base_url": STAGING_URL, "evidence": str(evidence), "production_application_changed": False, "hosting_files_added": True}, indent=2))


if __name__ == "__main__":
    main()
