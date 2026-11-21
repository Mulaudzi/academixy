"""Read-only verification of the deployed student-onboarding release."""
import datetime
import difflib
import hashlib
import json
import urllib.request

from cpanel_deployment import CPanel, ROOT


EXPECTED = {
    "controller": "66f76d8fdfdfe218399c3b9e11a806db7128a1e97a1da2fae54c401c9d9c852c",
    "json_service": "772714eff0c52175fcb92ab0e3f03379b8d01d645fcfb0b19b06328de1a35034",
    "public_index": "b1528b7ae472e652a72e647d732d3e0835ac58347b4b89a89097bde5bcd15c83",
    "cpanel_index": "c6b39c5a8a4d9b9f08402c008cdd3cfc4d5863b820b752b824dffca086273dfb",
    "asset": "0a09781282de4f330f87c95d09b1116da89cd6bd1cbe26c84d83ef4613d26331",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def public(url):
    request = urllib.request.Request(
        url,
        headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity", "User-Agent": "Academixy-release-readback/1"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.status, response.read(8 * 1024 * 1024)


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/deployments" / f"{stamp}-student-onboarding-release-readback"
evidence.mkdir(parents=True, exist_ok=False)
panel = CPanel()
frontend_root = "/home/sxndfomx/public_html"
backend_root = frontend_root + "/api"

controller = panel.call("Fileman", "get_file_content", {"dir": backend_root + "/controllers", "file": "StudentController.php"})["content"].encode()
service = panel.call("Fileman", "get_file_content", {"dir": backend_root + "/services", "file": "JsonTextField.php"})["content"].encode()
cpanel_index = panel.call("Fileman", "get_file_content", {"dir": frontend_root, "file": "index.html"})["content"].encode()
status, public_index = public("https://academixy.com/index.html")
asset_status, asset = public("https://academixy.com/assets/index-Cmsz2BQs.js")

(evidence / "cpanel-index.html").write_bytes(cpanel_index)
(evidence / "public-index.html").write_bytes(public_index)
(evidence / "index-normalization.diff").write_text(
    "".join(
        difflib.unified_diff(
            public_index.decode("utf-8").splitlines(keepends=True),
            cpanel_index.decode("utf-8").splitlines(keepends=True),
            fromfile="public/index.html",
            tofile="cpanel/index.html",
        )
    ),
    encoding="utf-8",
)

checks = {
    "controller": digest(controller) == EXPECTED["controller"],
    "json_service": digest(service) == EXPECTED["json_service"],
    "cpanel_index_known_normalization": digest(cpanel_index) == EXPECTED["cpanel_index"],
    "public_index": status == 200 and digest(public_index) == EXPECTED["public_index"],
    "public_asset": asset_status == 200 and digest(asset) == EXPECTED["asset"],
}
route_status = {}
for route in ("/", "/login", "/register", "/dashboard"):
    route_code, route_bytes = public("https://academixy.com" + route)
    route_status[route] = {"status": route_code, "sha256": digest(route_bytes), "matches_index": digest(route_bytes) == EXPECTED["public_index"]}
    checks["route:" + route] = route_code == 200 and route_status[route]["matches_index"]
health_status, health_bytes = public("https://academixy.com/api/health")
checks["api_health"] = health_status == 200

result = {
    "status": "PASS" if all(checks.values()) else "FAIL",
    "scope": "Read-only hosted bytes/routes/health after the stopped deployment receipt; not browser workflow acceptance",
    "source_deployment_receipt": "storage/deployments/20261121T085022Z-student-onboarding-delta/deployment-state.json",
    "checks": checks,
    "hashes": {
        "controller": digest(controller),
        "json_service": digest(service),
        "cpanel_index": digest(cpanel_index),
        "public_index": digest(public_index),
        "public_asset": digest(asset),
    },
    "routes": route_status,
    "api_health": {"status": health_status, "response_sha256": digest(health_bytes)},
}
(evidence / "verification.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
print(json.dumps({"evidence": str(evidence), **result}, indent=2))
raise SystemExit(result["status"] != "PASS")
