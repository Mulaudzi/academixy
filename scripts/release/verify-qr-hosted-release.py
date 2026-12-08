"""Read back the exact Academixy release and test the disabled public behavior."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--release-dir", required=True)
    args = parser.parse_args()
    release = Path(args.release_dir)
    plan = json.loads((release / "release-plan.json").read_text(encoding="utf-8"))
    receipt = json.loads((release / "release.json").read_text(encoding="utf-8"))
    if receipt.get("status") != "MIGRATIONS_AND_DISABLED_BACKEND_VERIFIED" or receipt.get("qr_enabled") is not False:
        raise RuntimeError("release status is not verified")
    panel = CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("unexpected hosting account")
    matched = {}
    for path, pinned in plan["files"].items():
        subdirectory, _, filename = path.rpartition("/")
        value = panel.call("Fileman", "get_file_content", {
            "dir": "/home/sxndfomx/public_html/api" + ("/" + subdirectory if subdirectory else ""), "file": filename,
        })
        matched[path] = hashlib.sha256(value["content"].encode()).hexdigest() == pinned["candidate"]

    def probe(path, post=False):
        req = Request("https://academixy.com"+path, data=b"{}" if post else None,
                      headers={"Cache-Control":"no-cache", "Content-Type":"application/json"})
        try:
            response = panel.opener.open(req, timeout=18)
        except HTTPError as error:
            response = error
        with response:
            return response.code, response.headers, response.read(16384)

    status, headers, body = probe("/api/internal/school-authority/inspect", True)
    authority_off = status == 503 and "no-store" in headers.get("Cache-Control", "") and json.loads(body).get("error") == "school_authority_unavailable"
    status, headers, body = probe("/api/integrations/qr/grants", True)
    consent_off = status == 503 and "no-store" in headers.get("Cache-Control", "") and "QR grant management is unavailable" in json.loads(body).get("message", "")
    status, headers, _ = probe("/api/auth/ieosuia/start")
    target = urlsplit(headers.get("Location", ""))
    auth_ok = status == 302 and target.scheme == "https" and target.netloc == "auth.ieosuia.com" and target.path == "/oauth/authorize"
    home_ok = probe("/")[0] == 200
    result = {"files_verified":sum(matched.values()),"expected_files":len(matched),"inspection_disabled":authority_off,
              "consent_disabled":consent_off,"central_start":auth_ok,"home":home_ok}
    with (release / "external-readback.json").open("x", encoding="utf-8") as out:
        json.dump(result, out, indent=2)
    print(json.dumps(result))
    return 0 if all(matched.values()) and authority_off and consent_off and auth_ok and home_ok else 1


if __name__ == "__main__":
    sys.exit(main())
