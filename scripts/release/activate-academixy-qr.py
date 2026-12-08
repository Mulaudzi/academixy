"""Enable Academixy QR inspection and consent in separate, verified steps."""
import argparse
import importlib
import json
import re
import sys
import uuid
from urllib.error import HTTPError
from urllib.request import Request

installer = importlib.import_module("install-qr-pilot-academixy")
PRIVATE = installer.PRIVATE
INSPECTION, CONSENT = installer.FLAGS


def amended(before, phase):
    source = before.decode()
    expected = {INSPECTION: "false" if phase == "inspection" else "true", CONSENT: "false"}
    expected.update({
        "SCHOOL_AUTHORITY_QR_PILOT_SCHOOL_CODE": None,
        "SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID": "academixy-qr-pilot-v1",
        "SCHOOL_AUTHORITY_QR_TOKEN_SHA256": "[a-f0-9]{64}",
        "ACADEMIXY_QR_PILOT_SERVICE_TOKEN": "[a-f0-9]{64}",
    })
    for key, pattern in expected.items():
        values = re.findall(rf"(?m)^[ \t]*{key}=([^\r\n]*)", source)
        if pattern is None:
            if len(values) > 1 or any(value.strip() not in ("", "''", '""') for value in values):
                raise RuntimeError("school_allowlist_present")
        elif len(values) != 1 or not re.fullmatch(pattern, values[0]):
            raise RuntimeError("unexpected_qr_configuration")
    flag = INSPECTION if phase == "inspection" else CONSENT
    result, count = re.subn(rf"(?m)^([ \t]*{flag}=)false(?=\r?$)", r"\g<1>true", source)
    if count != 1:
        raise RuntimeError("ambiguous_flag")
    return result.encode()


def probe(panel, path):
    request = Request("https://academixy.com" + path, data=b"{}", headers={"Content-Type": "application/json"})
    try:
        response = panel.opener.open(request, timeout=20)
    except HTTPError as error:
        response = error
    with response:
        return response.code, response.headers.get("Cache-Control", ""), json.loads(response.read(16384))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--phase", choices=("inspection", "consent"), required=True)
    args = parser.parse_args()
    panel = installer.CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("wrong_account")
    before = installer.read_env(panel, "api.env")
    after = amended(before, args.phase)
    backup = "api-env-before-qr-" + args.phase + "-" + uuid.uuid4().hex + ".bak"
    panel.upload_new(PRIVATE, backup, before, overwrite=False)
    panel.chmod("academixy-private-config/" + backup, "0600")
    if installer.read_env(panel, backup) != before or installer.read_env(panel, "api.env") != before:
        raise RuntimeError("baseline_or_backup_drift")
    print(json.dumps({"status": "ROLLBACK_VERIFIED", "phase": args.phase, "backup_file": backup}), flush=True)
    panel.upload_new(PRIVATE, "api.env", after, overwrite=True)
    panel.chmod("academixy-private-config/api.env", "0600")
    if installer.read_env(panel, "api.env") != after:
        raise RuntimeError("private_config_readback_failed")
    print(json.dumps({"status": "FLAGS_VERIFIED", "inspection": True, "consent": args.phase == "consent"}), flush=True)
    status, cache, payload = probe(panel, "/api/internal/school-authority/inspect")
    if status != 401 or "no-store" not in cache or payload.get("error") != "workload_auth_required":
        raise RuntimeError("inspection_public_check_failed")
    status, cache, _ = probe(panel, "/api/integrations/qr/grants")
    if status != (401 if args.phase == "consent" else 503) or "no-store" not in cache:
        raise RuntimeError("consent_public_check_failed")
    print(json.dumps({"status": "PUBLIC_CHECKS_PASSED", "phase": args.phase}))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({"status": "STOPPED_RECONCILE", "error_type": type(error).__name__}), file=sys.stderr)
        sys.exit(1)
