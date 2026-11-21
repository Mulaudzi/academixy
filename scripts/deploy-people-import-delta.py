"""Deploy reviewed people CSV import UI and role-contract repairs with rollback/readback evidence."""
import datetime
import hashlib
import json
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data):
    return hashlib.sha256(data).hexdigest()


def public_bytes(url):
    request = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity", "User-Agent": "Academixy-people-import-release/1"})
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"Unexpected public response for {url}: {response.status}")
        return response.read(8 * 1024 * 1024)


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-people-import-delta"
evidence.mkdir(parents=True, exist_ok=False)
state = {"status": "STARTED", "scope": "People CSV import UI, staff school authority, and visible role/menu contract repairs", "uploaded": [], "verified": [], "rollback_files": []}


def save():
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


save()
panel = CPanel()
frontend_root = "/home/sxndfomx/public_html"
backend_root = frontend_root + "/api"
asset = next((ROOT / "dist/assets").glob("index-*.js"))
local_paths = {
    "api/controllers/StaffController.php": ROOT / "api/controllers/StaffController.php",
    "api/middleware/RBACMiddleware.php": ROOT / "api/middleware/RBACMiddleware.php",
    f"assets/{asset.name}": asset,
    "index.html": ROOT / "dist/index.html",
}
local = {name: source.read_bytes() for name, source in local_paths.items()}

try:
    if panel.config["frontend_remote_directory"].rstrip("/") != frontend_root or panel.config["backend_remote_directory"].rstrip("/") != backend_root:
        raise RuntimeError("Unexpected cPanel deployment target")
    current = {}
    for relative in ("api/controllers/StaffController.php", "api/middleware/RBACMiddleware.php", "index.html"):
        remote_dir, filename = (relative.rsplit("/", 1) if "/" in relative else ("", relative))
        base = frontend_root + ("/" + remote_dir if remote_dir else "")
        current[relative] = panel.call("Fileman", "get_file_content", {"dir": base, "file": filename})["content"].encode()
        rollback_name = "rollback-" + relative.replace("/", "-")
        (evidence / rollback_name).write_bytes(current[relative])
        state["rollback_files"].append(rollback_name)
    current_public_index = public_bytes("https://academixy.com/index.html")
    (evidence / "rollback-public-index.html").write_bytes(current_public_index)
    state["rollback_files"].append("rollback-public-index.html")
    manifest = {name: {"before_sha256": digest(current[name]) if name in current else None, "after_sha256": digest(content), "bytes": len(content), "mode": "new" if name.startswith("assets/") else "overwrite"} for name, content in local.items()}
    (evidence / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    save()

    # Re-read immediately before the first write. Concurrent remote drift stops the release.
    for relative, before in current.items():
        remote_dir, filename = (relative.rsplit("/", 1) if "/" in relative else ("", relative))
        base = frontend_root + ("/" + remote_dir if remote_dir else "")
        reread = panel.call("Fileman", "get_file_content", {"dir": base, "file": filename})["content"].encode()
        if digest(reread) != digest(before):
            raise RuntimeError(f"Hosted file drifted during preflight: {relative}")

    panel.upload_new(backend_root + "/controllers", "StaffController.php", local["api/controllers/StaffController.php"], overwrite=True)
    state["uploaded"].append("api/controllers/StaffController.php"); save()
    panel.upload_new(backend_root + "/middleware", "RBACMiddleware.php", local["api/middleware/RBACMiddleware.php"], overwrite=True)
    state["uploaded"].append("api/middleware/RBACMiddleware.php"); save()
    panel.upload_new(frontend_root + "/assets", asset.name, local[f"assets/{asset.name}"], overwrite=False)
    state["uploaded"].append(f"assets/{asset.name}"); save()
    panel.upload_new(frontend_root, "index.html", local["index.html"], overwrite=True)
    state["uploaded"].append("index.html"); save()

    for relative in ("api/controllers/StaffController.php", "api/middleware/RBACMiddleware.php"):
        remote_dir, filename = relative.rsplit("/", 1)
        after = panel.call("Fileman", "get_file_content", {"dir": frontend_root + "/" + remote_dir, "file": filename})["content"].encode()
        if digest(after) != digest(local[relative]):
            raise RuntimeError(f"Remote byte verification failed: {relative}")
        state["verified"].append(relative); save()
    public_asset = public_bytes(f"https://academixy.com/assets/{asset.name}")
    if digest(public_asset) != digest(local[f"assets/{asset.name}"]):
        raise RuntimeError("Public asset byte verification failed")
    state["verified"].append(f"public:assets/{asset.name}"); save()
    hosted_index = panel.call("Fileman", "get_file_content", {"dir": frontend_root, "file": "index.html"})["content"].encode()
    public_index = public_bytes("https://academixy.com/index.html")
    if asset.name.encode() not in hosted_index or asset.name.encode() not in public_index:
        raise RuntimeError("Hosted/public index does not reference the release asset")
    if digest(hosted_index) != digest(public_index):
        raise RuntimeError("cPanel/public index bytes differ after normalization")
    state["verified"].extend(["cpanel_index_references_asset", "public_index_references_asset"]); save()
    with urllib.request.urlopen("https://academixy.com/api/health", timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"Hosted API health returned {response.status}")
    state["verified"].append("api_health_200")
    state.update({"status": "PEOPLE_IMPORT_DELTA_DEPLOYED_AND_BYTE_VERIFIED", "completed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(), "manifest_sha256": digest((evidence / "manifest.json").read_bytes())})
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    if hasattr(error, "api_response"):
        state["api_response"] = error.api_response
    raise
finally:
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
