"""Provision and deploy an isolated Academixy cPanel staging target.

This command refuses the production domain, document root and database. Secrets
are generated locally in an ignored ``config/staging.local.json`` file and are
never written to release evidence or stdout.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel  # noqa: E402

DOMAIN = "staging.academixy.com"
PRODUCTION_DOMAIN = "academixy.com"
PRODUCTION_ROOT = "/home/sxndfomx/public_html"
PRODUCTION_DATABASE = "sxndfomx_academixy"
STAGING_BASE_RELATIVE = "public_html/staging-candidate"
STAGING_DOCROOT_RELATIVE = f"{STAGING_BASE_RELATIVE}/public_html"
STATE_PATH = ROOT / "config" / "staging.local.json"


def stamp() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def sha256(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def api2(panel: CPanel, module: str, function: str, params: dict[str, object]) -> list[dict]:
    query = {
        "cpanel_jsonapi_user": panel.config["username"],
        "cpanel_jsonapi_apiversion": 2,
        "cpanel_jsonapi_module": module,
        "cpanel_jsonapi_func": function,
        **params,
    }
    request = urllib.request.Request(
        panel.base + "/json-api/cpanel?" + urllib.parse.urlencode(query),
        headers={"Authorization": panel.auth},
    )
    with panel.opener.open(request, timeout=45) as response:
        result = json.loads(response.read(2 * 1024 * 1024))["cpanelresult"]
    data = result.get("data") or []
    if result.get("event", {}).get("result") != 1 or result.get("error") or any(item.get("result") == 0 for item in data):
        raise RuntimeError(f"{module}/{function} API refused request")
    return data


def inventory(panel: CPanel) -> dict:
    domains = panel.call("DomainInfo", "list_domains")
    databases = panel.call("Mysql", "list_databases") or []
    users = panel.call("Mysql", "list_users") or []
    return {
        "domains": domains,
        "database_names": sorted(item.get("database") for item in databases if item.get("database")),
        "database_users": sorted(item.get("user") for item in users if item.get("user")),
    }


def domain_names(facts: dict) -> set[str]:
    domains = facts["domains"]
    values = {domains.get("main_domain")}
    for key in ("addon_domains", "parked_domains", "sub_domains"):
        values.update(domains.get(key) or [])
    return {value for value in values if value}


def create_state(panel: CPanel) -> dict:
    if STATE_PATH.exists():
        return json.loads(STATE_PATH.read_text(encoding="utf-8-sig"))
    username = panel.config["username"]
    state = {
        "format": 1,
        "domain": DOMAIN,
        "document_root": f"/home/{username}/{STAGING_DOCROOT_RELATIVE}",
        "staging_base": f"/home/{username}/{STAGING_BASE_RELATIVE}",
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
        "domain": DOMAIN,
        "document_root": f"/home/{username}/{STAGING_DOCROOT_RELATIVE}",
        "staging_base": f"/home/{username}/{STAGING_BASE_RELATIVE}",
        "private_root": f"/home/{username}/academixy-staging-private",
        "database": f"{username}_acadstg",
        "database_user": f"{username}_acadstg",
    }
    if any(state.get(key) != value for key, value in expected.items()):
        raise RuntimeError("Staging state identity is not the allowlisted target")
    if state["domain"] in (PRODUCTION_DOMAIN, "www." + PRODUCTION_DOMAIN):
        raise RuntimeError("Production domain is forbidden")
    if state["document_root"] == PRODUCTION_ROOT or state["database"] == PRODUCTION_DATABASE:
        raise RuntimeError("Production target is forbidden")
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
    if DOMAIN not in domain_names(before):
        api2(panel, "SubDomain", "addsubdomain", {
            "domain": "staging",
            "rootdomain": PRODUCTION_DOMAIN,
            "dir": "/" + STAGING_DOCROOT_RELATIVE,
            "disallowdot": 1,
        })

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
        f"APP_URL=https://{DOMAIN}",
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
        "domain_present": DOMAIN in domain_names(after),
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
        "target": {key: state[key] for key in ("domain", "document_root", "private_root", "database", "database_user")},
        "verified": verified,
        "secrets_written_to_ignored_state": True,
        "production_changed": False,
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
        panel.extract_zip(f"{STAGING_BASE_RELATIVE}/{remote_name}", state["staging_base"])
    finally:
        panel.call("Fileman", "delete_file", {"path": f"{state['staging_base']}/{remote_name}"})

    root_htaccess = file_content(panel, state["document_root"], ".htaccess").decode()
    host_guard = (
        "\n# Staging host isolation\n"
        "RewriteCond %{HTTP_HOST} !^staging\\.academixy\\.com$ [NC]\n"
        "RewriteRule ^ - [R=404,L]\n"
    )
    if "# Staging host isolation" not in root_htaccess:
        root_htaccess = host_guard + root_htaccess
        panel.upload_new(state["document_root"], ".htaccess", root_htaccess.encode(), overwrite=True)

    api_dir = state["document_root"] + "/api"
    api_htaccess = file_content(panel, api_dir, ".htaccess").decode()
    env_directive = f"SetEnv ACADEMIXY_ENV_FILE {state['private_root']}/api.env"
    if env_directive not in api_htaccess:
        api_htaccess = env_directive + "\n" + api_htaccess
        panel.upload_new(api_dir, ".htaccess", api_htaccess.encode(), overwrite=True)

    index = file_content(panel, state["document_root"], "index.html")
    remote_root = file_content(panel, state["document_root"], ".htaccess")
    remote_api = file_content(panel, api_dir, ".htaccess")
    receipt = {
        "status": "DEPLOYED_TO_ISOLATED_STAGING_NOT_PRODUCTION",
        "at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "domain": DOMAIN,
        "document_root": state["document_root"],
        "archive": {"name": archive.name, "bytes": archive.stat().st_size, "sha256": sha256(archive.read_bytes())},
        "readback": {
            "index_bytes": len(index), "index_sha256": sha256(index),
            "root_htaccess_sha256": sha256(remote_root),
            "api_htaccess_sha256": sha256(remote_api),
            "host_guard_present": b"Staging host isolation" in remote_root,
            "private_env_directive_present": state["private_root"].encode() in remote_api,
        },
        "production_changed": False,
    }
    if not all((receipt["readback"]["host_guard_present"], receipt["readback"]["private_env_directive_present"], receipt["readback"]["index_bytes"] > 0)):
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
    print(json.dumps({"status": args.action.upper(), "domain": DOMAIN, "evidence": str(evidence), "production_changed": False}, indent=2))


if __name__ == "__main__":
    main()
