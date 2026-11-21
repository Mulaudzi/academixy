"""Restore the one missing Academixy stylesheet and harden asset routing."""
import datetime
import hashlib
import importlib.util
import json
from pathlib import Path
import urllib.error
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
MAIN_ROOT = next(
    candidate for candidate in (ROOT, *ROOT.parents)
    if (candidate / "config" / "cpanel.local.json").is_file()
)
CSS_NAME = "index-Da-Z0qVf.css"
FRONTEND_ROOT = "/home/sxndfomx/public_html"
MARKER = b"\n# Academixy frontend release routing\n"


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def request(path: str):
    request_object = urllib.request.Request(
        "https://academixy.com" + path,
        headers={
            "Accept-Encoding": "identity",
            "Cache-Control": "no-cache",
            "User-Agent": "Academixy-css-repair/1",
        },
    )
    try:
        with urllib.request.urlopen(request_object, timeout=30) as response:
            return response.status, response.headers.get_content_type(), response.read(8 * 1024 * 1024)
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get_content_type(), error.read(8 * 1024 * 1024)


spec = importlib.util.spec_from_file_location("academixy_cpanel", MAIN_ROOT / "scripts" / "cpanel_deployment.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
panel = module.CPanel()

stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-css-repair"
evidence.mkdir(parents=True, exist_ok=False)
state = {"status": "STARTED", "files_authorized": [f"assets/{CSS_NAME}", ".htaccess"], "uploaded": [], "verified": []}


def save():
    (evidence / "repair-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


save()
if panel.config["frontend_remote_directory"].rstrip("/") != FRONTEND_ROOT:
    raise RuntimeError("Unexpected frontend target")

css_path = ROOT / "dist" / "assets" / CSS_NAME
htaccess_path = ROOT / "dist" / ".htaccess"
css_bytes = css_path.read_bytes()
local_rules = htaccess_path.read_bytes()
if len(css_bytes) < 100_000 or not css_bytes.startswith(b"*,:before,:after"):
    raise RuntimeError("Compiled stylesheet did not pass local identity checks")
if b"RewriteCond %{REQUEST_URI} ^/assets/ [NC]" not in local_rules or b"[R=404,L]" not in local_rules:
    raise RuntimeError("Asset fail-closed rule is missing from the compiled release")

before_status, before_type, before_bytes = request(f"/assets/{CSS_NAME}")
if before_status != 200 or before_type != "text/html":
    raise RuntimeError("Live stylesheet failure no longer matches the approved repair precondition")

remote_htaccess = panel.call("Fileman", "get_file_content", {"dir": FRONTEND_ROOT, "file": ".htaccess"})["content"].encode()
(evidence / "rollback-frontend.htaccess").write_bytes(remote_htaccess)
(evidence / "local-stylesheet.sha256").write_text(digest(css_bytes) + "\n", encoding="ascii")
provider_block = remote_htaccess.split(MARKER, 1)[0]
merged_htaccess = provider_block + MARKER + local_rules
(evidence / "replacement-frontend.htaccess").write_bytes(merged_htaccess)

try:
    panel.upload_new(FRONTEND_ROOT + "/assets", CSS_NAME, css_bytes, overwrite=True)
    state["uploaded"].append(f"assets/{CSS_NAME}")
    save()

    css_status, css_type, live_css = request(f"/assets/{CSS_NAME}?repair={stamp}")
    if css_status != 200 or css_type != "text/css" or digest(live_css) != digest(css_bytes):
        raise RuntimeError("Live stylesheet byte/MIME verification failed")
    state["verified"].append(f"assets/{CSS_NAME}")
    save()

    panel.upload_new(FRONTEND_ROOT, ".htaccess", merged_htaccess, overwrite=True)
    state["uploaded"].append(".htaccess")
    save()

    remote_after = panel.call("Fileman", "get_file_content", {"dir": FRONTEND_ROOT, "file": ".htaccess"})["content"].encode()
    if digest(remote_after) != digest(merged_htaccess):
        raise RuntimeError("Remote .htaccess byte verification failed")
    state["verified"].append(".htaccess")

    missing_status, missing_type, _ = request(f"/assets/academixy-missing-{stamp}.css")
    if missing_status != 404:
        raise RuntimeError("Missing compiled assets did not return HTTP 404")
    state["verified"].append("missing-assets-return-404")

    for route in ("/", "/dashboard"):
        route_status, route_type, route_bytes = request(route + ("?repair=" + stamp if route == "/" else ""))
        if route_status != 200 or route_type != "text/html" or CSS_NAME.encode() not in route_bytes:
            raise RuntimeError(f"SPA route verification failed: {route}")
        state["verified"].append(route)

    state.update({
        "status": "CSS_RESTORED_AND_ASSET_ROUTING_HARDENED",
        "stylesheet_bytes": len(css_bytes),
        "stylesheet_sha256": digest(css_bytes),
        "htaccess_sha256": digest(merged_htaccess),
        "precondition": {"status": before_status, "content_type": before_type, "bytes": len(before_bytes)},
        "rollback": "rollback-frontend.htaccess",
    })
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    raise
finally:
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
