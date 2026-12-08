"""Prepare a non-published hosted Academixy connector overlay."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
HOST = "/home/sxndfomx/public_html"
CONTROLLER = "api/controllers/InvoicesIntegrationController.php"
ROUTES = "api/routes/api.php"
SCHEMA = "api/database/canonical-manifest.json"
COMPONENTS = (CONTROLLER, "api/services/InvoicesIntegrationClient.php", "api/services/IntegrationCipher.php")


def sha(body):
    return hashlib.sha256(body).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    args = parser.parse_args()
    panel = CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("Wrong staging target for overlay preparation")

    def remote(path):
        directory, filename = path.rsplit("/", 1)
        return panel.call("Fileman", "get_file_content", {
            "dir": HOST + "/" + directory, "file": filename,
        })["content"].encode()

    routes = remote(ROUTES)
    manifest = json.loads(remote(SCHEMA))
    version = "20261124_invoice_integration"
    migration = next((entry for entry in manifest["migrations"] if entry["version"] == version), None)
    if migration is None:
        raise RuntimeError("Hosted canonical manifest is missing the connector schema")
    migration_body = remote("api/database/" + migration["file"])
    if sha(migration_body) != migration["sha256"]:
        raise RuntimeError("Hosted migration source drift")

    route_lines = [line for line in (ROOT / ROUTES).read_bytes().replace(b"\r\n", b"\n").splitlines()
                   if b"'integrations/invoices/" in line or b":integrations/invoices/" in line]
    if len(route_lines) != 5 or b":integrations/invoices/" in routes:
        raise RuntimeError("Existing route registrations require reconciliation")
    marker = b"require_once __DIR__ . '/../controllers/CentralAuthController.php';"
    route_marker = b"'GET:auth/ieosuia/status'"
    if routes.count(marker) != 1 or routes.count(route_marker) != 1:
        raise RuntimeError("Unexpected production routes baseline")
    newline = b"\r\n" if b"\r\n" in routes else b"\n"
    after_routes = routes.replace(marker, marker + newline +
                                b"require_once __DIR__ . '/../controllers/InvoicesIntegrationController.php';", 1)
    anchor = next(line for line in after_routes.splitlines() if route_marker in line)
    after_routes = after_routes.replace(anchor, anchor + newline + newline.join(route_lines), 1)

    run = ROOT / "storage/deployments" / ("invoices-pilot-prepared-" + uuid4().hex[:14])
    before_path = run / "before" / ROUTES
    before_path.parent.mkdir(parents=True)
    before_path.write_bytes(routes)
    after = {ROUTES: after_routes, **{path: (ROOT / path).read_bytes() for path in COMPONENTS}}
    for path, body in after.items():
        file = run / "after" / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(body)
        subprocess.run(["php", "-l", str(file)], check=True, capture_output=True)
    receipt = {
        "status": "LOCAL_OVERLAY_PREPARED",
        "published": False,
        "school": "school_cdb8e45382e08",
        "callback": "https://academixy.com/api/integrations/invoices/callback",
        "before_routes_sha256": sha(routes),
        "after": {path: sha(body) for path, body in after.items()},
        "hosted_migration_manifest_and_source_sha256": migration["sha256"],
        "hosted_migration_ledger_verified": False,
    }
    (run / "manifest.json").write_text(json.dumps(receipt, indent=2))
    print(json.dumps({"status": receipt["status"], "evidence": str(run)}))


if __name__ == "__main__":
    main()
