"""Deploy the current verified frontend and registration controller with rollback evidence."""
import datetime
import hashlib
import json
from pathlib import Path, PurePosixPath
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data):
    return hashlib.sha256(data).hexdigest()


def public_bytes(url):
    request = urllib.request.Request(
        url,
        headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity", "User-Agent": "Academixy-release-verifier/1"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"Unexpected public response for {url}: {response.status}")
        return response.read(8 * 1024 * 1024)


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-current-release"
evidence.mkdir(parents=True, exist_ok=False)
state = {"status": "STARTED", "uploaded": [], "verified": []}


def save():
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


save()
panel = CPanel()
frontend_root = "/home/sxndfomx/public_html"
backend_root = frontend_root + "/api"
if panel.config["frontend_remote_directory"].rstrip("/") != frontend_root:
    raise RuntimeError("Unexpected frontend target")
if panel.config["backend_remote_directory"].rstrip("/") != backend_root:
    raise RuntimeError("Unexpected backend target")

try:
    dist = ROOT / "dist"
    # `public/uploads` is legacy runtime scaffolding copied by Vite. Production
    # uploads live on media.academixy.com or in the private sibling directory,
    # so it is deliberately outside this compiled-frontend release.
    frontend_files = sorted(
        path for path in dist.rglob("*")
        if path.is_file() and path.relative_to(dist).parts[0] != "uploads"
    )
    if not frontend_files or not (dist / "index.html").is_file() or not (dist / ".htaccess").is_file():
        raise RuntimeError("Verified frontend build output is incomplete")

    original_htaccess = panel.call("Fileman", "get_file_content", {"dir": frontend_root, "file": ".htaccess"})["content"].encode()
    original_index = public_bytes("https://academixy.com/index.html")
    original_controller = panel.call(
        "Fileman", "get_file_content", {"dir": backend_root + "/controllers", "file": "RegistrationController.php"}
    )["content"].encode()
    (evidence / "rollback-frontend.htaccess").write_bytes(original_htaccess)
    (evidence / "rollback-index.html").write_bytes(original_index)
    (evidence / "rollback-RegistrationController.php").write_bytes(original_controller)

    marker = b"\n# Academixy frontend release routing\n"
    provider_block = original_htaccess.split(marker, 1)[0]
    merged_htaccess = provider_block + marker + (dist / ".htaccess").read_bytes()

    manifest = {}
    for path in frontend_files:
        relative = path.relative_to(dist).as_posix()
        posix = PurePosixPath(relative)
        if posix.is_absolute() or ".." in posix.parts or len(posix.parts) > 2 or (len(posix.parts) == 2 and posix.parts[0] not in {"assets", "branding"}):
            raise RuntimeError(f"Frontend file outside allowlist: {relative}")
        content = merged_htaccess if relative == ".htaccess" else path.read_bytes()
        manifest[relative] = {"bytes": len(content), "sha256": digest(content)}

    controller = ROOT / "api" / "controllers" / "RegistrationController.php"
    controller_bytes = controller.read_bytes()
    manifest["api/controllers/RegistrationController.php"] = {
        "bytes": len(controller_bytes), "sha256": digest(controller_bytes)
    }
    (evidence / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    panel.upload_new(backend_root + "/controllers", "RegistrationController.php", controller_bytes, overwrite=True)
    state["uploaded"].append("api/controllers/RegistrationController.php")
    save()

    ordered = sorted(frontend_files, key=lambda path: (path.name == "index.html", path.as_posix()))
    for path in ordered:
        relative = path.relative_to(dist).as_posix()
        posix = PurePosixPath(relative)
        directory = frontend_root if str(posix.parent) == "." else frontend_root + "/" + str(posix.parent)
        content = merged_htaccess if relative == ".htaccess" else path.read_bytes()
        panel.upload_new(directory, posix.name, content, overwrite=True)
        state["uploaded"].append(relative)
        save()

    remote_controller = panel.call(
        "Fileman", "get_file_content", {"dir": backend_root + "/controllers", "file": "RegistrationController.php"}
    )["content"].encode()
    if digest(remote_controller) != manifest["api/controllers/RegistrationController.php"]["sha256"]:
        raise RuntimeError("Registration controller byte verification failed")
    state["verified"].append("api/controllers/RegistrationController.php")

    for relative, item in sorted(manifest.items()):
        if relative.startswith("api/"):
            continue
        if relative == ".htaccess":
            content = panel.call("Fileman", "get_file_content", {"dir": frontend_root, "file": ".htaccess"})["content"].encode()
        else:
            content = public_bytes("https://academixy.com/" + relative)
        if digest(content) != item["sha256"]:
            raise RuntimeError(f"Frontend byte verification failed: {relative}")
        state["verified"].append(relative)
        save()

    index_hash = manifest["index.html"]["sha256"]
    for route in ("/", "/login", "/register", "/dashboard"):
        if digest(public_bytes("https://academixy.com" + route)) != index_hash:
            raise RuntimeError(f"SPA route verification failed: {route}")

    state.update({
        "status": "CURRENT_RELEASE_DEPLOYED_AND_BYTE_VERIFIED",
        "frontend_files": len(frontend_files),
        "backend_files": 1,
        "rollback_files": 3,
        "manifest_sha256": digest((evidence / "manifest.json").read_bytes()),
    })
except BaseException as error:
    state["status"] = "STOPPED_REVIEW_REQUIRED"
    state["error_type"] = type(error).__name__
    state["error"] = str(error)
    if hasattr(error, "api_response"):
        state["api_response"] = error.api_response
    raise
finally:
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
