"""Install only the read-only, CLI-only QR preflight into the existing private config root."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

HOME_PATH = "/home/sxndfomx"
DIRECTORY = "academixy-private-config"


def readback(panel, directory, name):
    response = panel.call("Fileman", "get_file_content", {"dir": directory, "file": name})
    if not isinstance(response, dict) or not isinstance(response.get("content"), str):
        raise RuntimeError("unexpected_readback")
    return response["content"].encode()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    panel = CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("unexpected_hosting_account")
    content = Path(__file__).with_name("academixy-qr-hosted-preflight.php").read_bytes()
    digest = hashlib.sha256(content).hexdigest()
    filename = f"qr-hosted-preflight-{digest[:16]}.php"
    target = HOME_PATH + "/" + DIRECTORY
    candidates = [item for item in panel.listing(HOME_PATH) if item.get("file") == DIRECTORY]
    if len(candidates) != 1 or candidates[0].get("type") != "dir":
        raise RuntimeError("private_root_not_verified")
    current = [item for item in panel.listing(target) if item.get("file") == filename]
    receipt = {"file": f"{target}/{filename}", "sha256": digest, "executed": False}
    if not args.apply:
        print(json.dumps(receipt | {"status": "TARGET_FOUND", "already_present": bool(current)}))
        return
    if not current:
        panel.upload_new(target, filename, content, overwrite=False)
    elif len(current) != 1 or current[0].get("type") != "file":
        raise RuntimeError("unexpected_existing_target")
    if readback(panel, target, filename) != content:
        raise RuntimeError("byte_readback_mismatch")
    print(json.dumps(receipt | {"status": "UPLOADED_AND_BYTE_VERIFIED" if not current else "EXISTING_BYTES_VERIFIED"}))


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        print(json.dumps({"status": "HOST_REFUSED", "http_status": error.code}), file=sys.stderr)
        sys.exit(1)
    except Exception as error:
        print(json.dumps({"status": "STOPPED_RECONCILE_BEFORE_RETRY", "error_type": type(error).__name__,
                          "reason": str(error) if str(error) in {
                              "unexpected_readback", "unexpected_hosting_account", "private_root_not_verified",
                              "unexpected_existing_target", "byte_readback_mismatch"
                          } else "hosting_or_local_error"}), file=sys.stderr)
        sys.exit(1)
