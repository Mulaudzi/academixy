"""Read the known hosted baseline and build the disabled QR overlay locally."""
import argparse
import hashlib
import json
from pathlib import Path
import secrets
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
API = ROOT / "api"
HOST_API = "/home/sxndfomx/public_html/api"
PREFLIGHT = ROOT / "storage/deployments/qr-hosted-preflight-4889d07b9491a642/ledger.json"


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def graft(raw, anchor, replacement):
    # Match original newline convention and fail closed if the insertion point is not unique.
    newline = b"\r\n" if b"\r\n" in raw else b"\n"
    anchor, replacement = (s.encode().replace(b"\n", newline) for s in (anchor, replacement))
    if raw.count(anchor) != 1:
        raise RuntimeError("live insertion point changed")
    return raw.replace(anchor, replacement, 1)


def overlay(name, raw):
    if name == "index.php":
        anchor = "$method = $_SERVER['REQUEST_METHOD'];\n"
        return graft(raw, anchor, anchor + """
require_once __DIR__ . '/services/SchoolAuthorityInspection.php';
if ($uri === SchoolAuthorityInspection::PATH) {
    SchoolAuthorityInspection::respond($method);
    exit;
}
""")
    if name == "routes/api.php":
        require = "require_once __DIR__ . '/../controllers/CentralAuthController.php';\n"
        route = "        'GET:auth/ieosuia/status' => fn($p) => (new CentralAuthController())->status(),\n"
        return graft(graft(raw, require, require +
                           "require_once __DIR__ . '/../services/SchoolAuthorityConsent.php';\n"),
                     route, route + "        'POST:integrations/qr/grants' => fn($p) => SchoolAuthorityConsent::handle(),\n")
    if name == "middleware/AuthMiddleware.php":
        declaration = "    public static function generateToken($userId, $email, $role, $schoolId = null) {"
        raw = graft(raw, declaration, declaration.replace("$schoolId = null", "$schoolId = null, ?array $centralProof = null"))
        start = raw.index(b"    public static function generateToken(")
        end = raw.index(b"    public static function generateRefreshToken(", start)
        body = graft(raw[start:end], "$payload = self::base64UrlEncode(json_encode([", "$claims = [")
        claim_start = body.index(b"$claims = [")
        body = body[:claim_start] + graft(body[claim_start:], "        ]));\n", """        ];
        if ($centralProof !== null) {
            $claims['central_login'] = ['issuer'=>$centralProof['issuer'], 'sub'=>$centralProof['sub'], 'at'=>time()];
        }
        $payload = self::base64UrlEncode(json_encode($claims));
""")
        return raw[:start] + body + raw[end:]
    return (API / name).read_bytes()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    args = parser.parse_args()
    panel = CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("unexpected hosting account")
    preflight = json.loads(PREFLIGHT.read_text(encoding="utf-8"))
    manifest = json.loads((API / "database/canonical-manifest.json").read_text(encoding="utf-8"))
    expected = {item["version"]: item["sha256"] for item in manifest["migrations"][:23]}
    if (preflight["status"] != "READ_ONLY_PREFLIGHT_COMPLETE" or preflight["qr_inspection_enabled"]
            or preflight["qr_consent_enabled"] or preflight["invoices_enabled"]
            or {item["version"]: item["sha256"] for item in preflight["applied"]} != expected
            or {item["version"]: item["sha256"] for item in preflight["runs"] if item["status"] == "APPLIED"} != expected
            or len(preflight["runs"]) != len(expected)):
        raise RuntimeError("preflight ledger or flag mismatch")
    package = PREFLIGHT.parent / ("disabled-overlay-" + secrets.token_hex(4))
    package.mkdir()
    prepared = {}
    for name, pinned in preflight["deployed_hashes"].items():
        if pinned is not None:
            subdirectory, _, filename = name.rpartition("/")
            read = panel.call("Fileman", "get_file_content",
                              {"dir": HOST_API + ("/" + subdirectory if subdirectory else ""), "file": filename})
            original = read["content"].encode()
            if sha(original) != pinned:
                raise RuntimeError("deployed baseline changed")
            path = package / "before" / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(original)
        else:
            original = b""
        target = package / "candidate" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        value = overlay(name, original)
        if target.suffix == ".php":
            target.write_bytes(value)
            subprocess.run(["php", "-l", str(target)], check=True, capture_output=True)
        else:
            target.write_bytes(value)
        prepared[name] = {"before": pinned, "candidate": sha(value)}
    for item in manifest["migrations"][23:]:
        name = "database/" + item["file"]
        value = (API / name).read_bytes()
        if sha(value) != item["sha256"]:
            raise RuntimeError("migration bytes changed")
        target = package / "candidate" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(value)
        subprocess.run(["php", "-l", str(target)], check=True, capture_output=True)
        prepared[name] = {"candidate": sha(value)}
    receipt = {"status": "LOCAL_OVERLAY_PREPARED", "live_writes": False, "from": 23, "through": 29,
               "files": prepared, "flags_required_off": ["SCHOOL_AUTHORITY_QR_ENABLED",
               "SCHOOL_AUTHORITY_QR_CONSENT_ENABLED", "INVOICES_INTEGRATION_ENABLED"]}
    (package / "manifest.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
    print(json.dumps({"status": receipt["status"], "files": len(prepared), "evidence": str(package)}))


if __name__ == "__main__":
    main()
