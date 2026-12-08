"""Install only the Academixy half of the QR pilot credentials over strict cPanel HTTPS."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

PRIVATE = "/home/sxndfomx/academixy-private-config"
FLAGS = ("SCHOOL_AUTHORITY_QR_ENABLED", "SCHOOL_AUTHORITY_QR_CONSENT_ENABLED")


def read_env(panel, name):
    value = panel.call("Fileman", "get_file_content", {"dir": PRIVATE, "file": name})
    if not isinstance(value, dict) or not isinstance(value.get("content"), str):
        raise RuntimeError("private_env_readback_failed")
    return value["content"].encode()


def amendments(raw, additions):
    text = raw.decode()
    seen = {}
    for line in text.splitlines():
        pair = re.fullmatch(r"([A-Z][A-Z0-9_]*)=(.*)", line.strip())
        if pair:
            key, value = pair.groups()
            if key in seen and key in {*FLAGS, *additions, "SCHOOL_AUTHORITY_QR_PILOT_SCHOOL_CODE"}:
                raise RuntimeError("duplicate_qr_config_key")
            seen[key] = value.strip().strip("'\"")
    if any(seen.get(flag, "false") != "false" for flag in FLAGS) or seen.get("SCHOOL_AUTHORITY_QR_PILOT_SCHOOL_CODE"):
        raise RuntimeError("qr_already_configured_or_enabled")
    changes = {key: val for key, val in additions.items() if seen.get(key) != val}
    if any(seen.get(key) for key in changes):
        raise RuntimeError("existing_credential_collision")
    newline = "\r\n" if "\r\n" in text else "\n"
    for key in list(changes):
        if key in seen:
            text, count = re.subn(rf"(?m)^[ \t]*{re.escape(key)}=[^\r\n]*", key + "=" + changes.pop(key), text)
            if count != 1:
                raise RuntimeError("ambiguous_qr_config_insertion")
    if changes:
        text = text.rstrip("\r\n") + newline + newline.join(f"{key}={value}" for key, value in changes.items()) + newline
    return text.encode()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--bundle", required=True)
    args = parser.parse_args()
    panel = CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("wrong_account")
    output = subprocess.run(["pwsh","-NoProfile","-File",str(Path(__file__).with_name("qr-pilot-custody.ps1")),
                             "-Mode","ReadForInstaller","-Bundle",str(Path(args.bundle).resolve(strict=True))],
                            stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True).stdout
    bundle = json.loads(output)
    if bundle["client"] != "academixy-qr-pilot-v1" or any(not re.fullmatch(r"[0-9a-f]{64}", bundle[k])
                                                         for k in ("to_qr","to_academixy")):
        raise RuntimeError("invalid_bundle")
    additions = {"SCHOOL_AUTHORITY_QR_ENABLED":"false","SCHOOL_AUTHORITY_QR_CONSENT_ENABLED":"false",
                 "SCHOOL_AUTHORITY_QR_TOKEN_SHA256":hashlib.sha256(bundle["to_academixy"].encode()).hexdigest(),
                 "SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID":bundle["client"],"ACADEMIXY_QR_PILOT_SERVICE_TOKEN":bundle["to_qr"]}
    before = read_env(panel, "api.env")
    after = amendments(before, additions)
    if after == before:
        print(json.dumps({"status":"ACADEMIXY_CREDENTIALS_ALREADY_VERIFIED","enabled":False}))
        return
    backup = "api-env-before-qr-credentials-" + uuid.uuid4().hex + ".bak"
    panel.upload_new(PRIVATE, backup, before, overwrite=False)
    panel.chmod("academixy-private-config/" + backup, "0600")
    if read_env(panel, backup) != before or read_env(panel, "api.env") != before:
        raise RuntimeError("baseline_or_private_backup_drift")
    panel.upload_new(PRIVATE, "api.env", after, overwrite=True)
    panel.chmod("academixy-private-config/api.env", "0600")
    if read_env(panel, "api.env") != after:
        raise RuntimeError("private_config_readback_failed")
    print(json.dumps({"status":"ACADEMIXY_CREDENTIALS_INSTALLED","enabled":False,"backup_file":backup,
                      "private_keys_updated":list(additions)}))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({"status":"STOPPED_RECONCILE","error_type":type(error).__name__}),file=sys.stderr)
        sys.exit(1)
