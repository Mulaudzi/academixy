"""Deploy the reviewed student JSON-text and Classes-label release with byte verification."""
import datetime
import hashlib
import json
import time
import urllib.request

from cpanel_deployment import CPanel, ROOT


EXPECTED = {
    "hosted_controller": "a628bef921c1df48b03a1997d5317d36e3399687f8fadde69359454d5c67f83e",
    "hosted_index": "b7f8827cb45162ffe354168e8cc66a6d28dc6372d9042f0e474c1ef41b5664d3",
    "hosted_public_index": "e20b362516d51022b89cd36572ef08bd415058dd7f4615fe1a0b2f89ddfd4ed3",
    "controller": "66f76d8fdfdfe218399c3b9e11a806db7128a1e97a1da2fae54c401c9d9c852c",
    "json_service": "772714eff0c52175fcb92ab0e3f03379b8d01d645fcfb0b19b06328de1a35034",
    "index": "b1528b7ae472e652a72e647d732d3e0835ac58347b4b89a89097bde5bcd15c83",
    "asset": "0a09781282de4f330f87c95d09b1116da89cd6bd1cbe26c84d83ef4613d26331",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def public_bytes(url):
    request = urllib.request.Request(
        url,
        headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity", "User-Agent": "Academixy-student-release/1"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"Unexpected public response for {url}: {response.status}")
        return response.read(8 * 1024 * 1024)


def wait_public(url, expected):
    last = None
    for _ in range(10):
        try:
            last = digest(public_bytes(url))
            if last == expected:
                return
        except Exception as error:  # Retain final mismatch/error; bounded cache wait only.
            last = f"{type(error).__name__}: {error}"
        time.sleep(2)
    raise RuntimeError(f"Public byte verification failed for {url}; last={last}")


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-student-onboarding-delta"
evidence.mkdir(parents=True, exist_ok=False)
state = {
    "status": "STARTED",
    "scope": "Student medical-info JSON boundary and Classes label only",
    "uploaded": [],
    "verified": [],
    "rollback_files": [],
}


def save():
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


save()
panel = CPanel()
frontend_root = "/home/sxndfomx/public_html"
backend_root = frontend_root + "/api"
controller_path = ROOT / "api/controllers/StudentController.php"
service_path = ROOT / "api/services/JsonTextField.php"
index_path = ROOT / "dist/index.html"
asset_path = ROOT / "dist/assets/index-Cmsz2BQs.js"
local = {
    "controller": controller_path.read_bytes(),
    "json_service": service_path.read_bytes(),
    "index": index_path.read_bytes(),
    "asset": asset_path.read_bytes(),
}

try:
    if panel.config["frontend_remote_directory"].rstrip("/") != frontend_root:
        raise RuntimeError("Unexpected frontend target")
    if panel.config["backend_remote_directory"].rstrip("/") != backend_root:
        raise RuntimeError("Unexpected backend target")
    for name, content in local.items():
        if digest(content) != EXPECTED[name]:
            raise RuntimeError(f"Candidate drift detected before upload: {name}")

    hosted_controller = panel.call(
        "Fileman", "get_file_content", {"dir": backend_root + "/controllers", "file": controller_path.name}
    )["content"].encode()
    hosted_index = panel.call(
        "Fileman", "get_file_content", {"dir": frontend_root, "file": index_path.name}
    )["content"].encode()
    hosted_public_index = public_bytes("https://academixy.com/index.html")
    if digest(hosted_controller) != EXPECTED["hosted_controller"]:
        raise RuntimeError("Hosted StudentController drifted after preflight")
    if digest(hosted_index) != EXPECTED["hosted_index"]:
        raise RuntimeError("Hosted index drifted after preflight")
    if digest(hosted_public_index) != EXPECTED["hosted_public_index"]:
        raise RuntimeError("Public index drifted after preflight")
    services = panel.listing(backend_root + "/services")
    if any(item.get("file") == service_path.name for item in services):
        raise RuntimeError("JsonTextField.php unexpectedly exists; inspect before retry")

    (evidence / "rollback-StudentController.php").write_bytes(hosted_controller)
    (evidence / "rollback-index.html").write_bytes(hosted_index)
    (evidence / "rollback-public-index.html").write_bytes(hosted_public_index)
    state["rollback_files"] = ["rollback-StudentController.php", "rollback-index.html", "rollback-public-index.html"]
    manifest = {
        "api/services/JsonTextField.php": {"sha256": EXPECTED["json_service"], "bytes": len(local["json_service"]), "mode": "new"},
        "api/controllers/StudentController.php": {"sha256": EXPECTED["controller"], "bytes": len(local["controller"]), "mode": "overwrite"},
        f"assets/{asset_path.name}": {"sha256": EXPECTED["asset"], "bytes": len(local["asset"]), "mode": "new"},
        "index.html": {"sha256": EXPECTED["index"], "bytes": len(local["index"]), "mode": "overwrite"},
    }
    (evidence / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    save()

    panel.upload_new(backend_root + "/services", service_path.name, local["json_service"], overwrite=False)
    state["uploaded"].append("api/services/JsonTextField.php")
    save()
    panel.upload_new(backend_root + "/controllers", controller_path.name, local["controller"], overwrite=True)
    state["uploaded"].append("api/controllers/StudentController.php")
    save()
    panel.upload_new(frontend_root + "/assets", asset_path.name, local["asset"], overwrite=False)
    state["uploaded"].append(f"assets/{asset_path.name}")
    save()
    panel.upload_new(frontend_root, index_path.name, local["index"], overwrite=True)
    state["uploaded"].append("index.html")
    save()

    remote_service = panel.call(
        "Fileman", "get_file_content", {"dir": backend_root + "/services", "file": service_path.name}
    )["content"].encode()
    remote_controller = panel.call(
        "Fileman", "get_file_content", {"dir": backend_root + "/controllers", "file": controller_path.name}
    )["content"].encode()
    remote_index = panel.call(
        "Fileman", "get_file_content", {"dir": frontend_root, "file": index_path.name}
    )["content"].encode()
    for name, content in (("json_service", remote_service), ("controller", remote_controller), ("index", remote_index)):
        if digest(content) != EXPECTED[name]:
            raise RuntimeError(f"cPanel byte verification failed: {name}")
        state["verified"].append(name)
        save()

    wait_public(f"https://academixy.com/assets/{asset_path.name}", EXPECTED["asset"])
    state["verified"].append("public_asset")
    save()
    wait_public("https://academixy.com/index.html", EXPECTED["index"])
    state["verified"].append("public_index")
    save()
    for route in ("/", "/login", "/register", "/dashboard"):
        wait_public("https://academixy.com" + route, EXPECTED["index"])
        state["verified"].append("route:" + route)
        save()

    health = urllib.request.urlopen("https://academixy.com/api/health", timeout=30)
    if health.status != 200:
        raise RuntimeError(f"Hosted API health returned {health.status}")
    state["verified"].append("api_health_200")
    state.update({
        "status": "STUDENT_ONBOARDING_DELTA_DEPLOYED_AND_BYTE_VERIFIED",
        "manifest_sha256": digest((evidence / "manifest.json").read_bytes()),
        "completed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    })
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    if hasattr(error, "api_response"):
        state["api_response"] = error.api_response
    raise
finally:
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
