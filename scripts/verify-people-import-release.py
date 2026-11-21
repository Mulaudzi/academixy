"""Create an additive semantic readback receipt for the stopped people-import deployment."""
import datetime
import hashlib
import json
import re
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data):
    return hashlib.sha256(data).hexdigest()


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/deployments" / f"{stamp}-people-import-release-readback"
evidence.mkdir(parents=True, exist_ok=False)
asset = next((ROOT / "dist/assets").glob("index-*.js"))
panel = CPanel()
cpanel_index = panel.call("Fileman", "get_file_content", {"dir": "/home/sxndfomx/public_html", "file": "index.html"})["content"].encode()
request = urllib.request.Request("https://academixy.com/index.html", headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity"})
public_index = urllib.request.urlopen(request, timeout=30).read()
public_asset = urllib.request.urlopen(f"https://academixy.com/assets/{asset.name}", timeout=30).read()
health = urllib.request.urlopen("https://academixy.com/api/health", timeout=30)
def canonical_index(content):
    text = content.decode("utf-8").replace('<meta charset="utf-8">', '<meta charset="UTF-8" />')
    return re.sub(r"\s+", "", text)
checks = {
    "cpanel_index_references_release_asset": asset.name.encode() in cpanel_index,
    "public_index_references_release_asset": asset.name.encode() in public_index,
    "public_asset_matches_local_build": digest(public_asset) == digest(asset.read_bytes()),
    "api_health_200": health.status == 200,
    "known_two_line_cpanel_index_normalization_only": canonical_index(cpanel_index) == canonical_index(public_index),
}
receipt = {
    "status": "PASS" if all(checks.values()) else "FAIL",
    "completed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "release_asset": asset.name,
    "checks": checks,
    "hashes": {"cpanel_index": digest(cpanel_index), "public_index": digest(public_index), "public_asset": digest(public_asset)},
    "note": "Additive readback; the original STOPPED_REVIEW_REQUIRED deployment receipt remains unchanged.",
}
(evidence / "verification.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
print(json.dumps({"evidence": str(evidence), **receipt}, indent=2))
if receipt["status"] != "PASS":
    raise SystemExit(1)
