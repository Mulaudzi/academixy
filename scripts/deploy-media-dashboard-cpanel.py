"""Prepare or deploy the narrow hosted image-upload compatibility delta."""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import subprocess

from cpanel_deployment import CPanel, ROOT


parser = argparse.ArgumentParser()
parser.add_argument("--deploy", action="store_true")
args = parser.parse_args()


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def remote(panel: CPanel, directory: str, filename: str) -> bytes:
    return panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})["content"].encode()


stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-media-dashboard-api"
evidence.mkdir(parents=True, exist_ok=False)
panel = CPanel()
targets = {
    "api/routes/api.php": ("/home/sxndfomx/public_html/api/routes", "api.php"),
    "api/controllers/UploadController.php": ("/home/sxndfomx/public_html/api/controllers", "UploadController.php"),
    "api/controllers/CoreSettingsController.php": ("/home/sxndfomx/public_html/api/controllers", "CoreSettingsController.php"),
}
before = {path: remote(panel, *location) for path, location in targets.items()}
for path, value in before.items():
    (evidence / ("rollback-" + path.replace("/", "__"))).write_bytes(value)

# Patch only the avatar image MIME decision in the established hosted controller.
avatar_old = b"""        $types=['image/png'=>['png'],'image/jpeg'=>['jpg','jpeg'],'image/gif'=>['gif'],'image/webp'=>['webp']];
        $mime=(new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        $extension=strtolower(pathinfo((string)$file['name'],PATHINFO_EXTENSION));
        if (!isset($types[$mime]) || !in_array($extension,$types[$mime],true)) return ApiResponse::error('Upload a PNG, JPEG, GIF or WebP photo',422);
        $dimensions=@getimagesize($file['tmp_name']);
"""
avatar_new = b"""        $types=['image/png'=>['png'],'image/jpeg'=>['jpg','jpeg'],'image/gif'=>['gif'],'image/webp'=>['webp']];
        // Image metadata is decoded directly; generic documents retain fileinfo validation.
        $dimensions=@getimagesize($file['tmp_name']);
        $mime=is_array($dimensions)&&is_string($dimensions['mime']??null)?$dimensions['mime']:null;
        $extension=strtolower(pathinfo((string)$file['name'],PATHINFO_EXTENSION));
        if (!isset($types[$mime]) || !in_array($extension,$types[$mime],true)) return ApiResponse::error('Upload a PNG, JPEG, GIF or WebP photo',422);
"""
upload = before["api/controllers/UploadController.php"]
upload_newline = b"\r\n" if b"\r\n" in upload else b"\n"
avatar_old = avatar_old.replace(b"\n", upload_newline)
avatar_new = avatar_new.replace(b"\n", upload_newline)
if upload.count(avatar_old) != 1:
    raise RuntimeError("Hosted avatar MIME anchor changed")
candidates = {"api/controllers/UploadController.php": upload.replace(avatar_old, avatar_new, 1)}

# Add only the tested logo methods to the smaller hosted settings controller.
source_settings = (ROOT / "api/controllers/CoreSettingsController.php").read_text(encoding="utf-8")
method_start = source_settings.index("    public function uploadLogo")
method_end = source_settings.index("    public function security", method_start)
logo_methods = source_settings[method_start:method_end].encode()
settings = before["api/controllers/CoreSettingsController.php"]
settings_newline = b"\r\n" if b"\r\n" in settings else b"\n"
logo_methods = logo_methods.replace(b"\n", settings_newline)
if b"function uploadLogo" in settings or not settings.rstrip().endswith(b"}"):
    raise RuntimeError("Hosted settings controller anchor changed")
for required in (b"require_once __DIR__.'/../services/SchoolLogoPolicy.php';\n", b"require_once __DIR__.'/../services/UploadPathService.php';\n"):
    required = required.replace(b"\n", settings_newline)
    if required not in settings:
        php_anchor = b"<?php" + settings_newline
        if settings.count(php_anchor) != 1:
            raise RuntimeError("Hosted settings require anchor changed")
        settings = settings.replace(php_anchor, php_anchor + required, 1)
settings = settings.rstrip()[:-1] + settings_newline + logo_methods + b"}" + settings_newline
candidates["api/controllers/CoreSettingsController.php"] = settings

routes = before["api/routes/api.php"]
routes_newline = b"\r\n" if b"\r\n" in routes else b"\n"
route_anchor = b"        'PUT:settings/school/{id}' => fn($p,$id) => (new CoreSettingsController())->school($id,$p),\n"
route_delta = (
    b"        'POST:settings/school/{id}/logo' => fn($p,$id) => (new CoreSettingsController())->uploadLogo($id,$p),\n"
    b"        'DELETE:settings/school/{id}/logo' => fn($p,$id) => (new CoreSettingsController())->deleteLogo($id),\n"
    b"        'GET:branding/schools/{id}/logo/{fileId}' => fn($p,$id,$fileId) => (new CoreSettingsController())->logo($id,$fileId),\n"
)
route_anchor = route_anchor.replace(b"\n", routes_newline)
route_delta = route_delta.replace(b"\n", routes_newline)
if routes.count(route_anchor) != 1 or b"POST:settings/school/{id}/logo" in routes:
    raise RuntimeError("Hosted school-logo route anchor changed")
candidates["api/routes/api.php"] = routes.replace(route_anchor, route_anchor + route_delta, 1)
candidates["api/services/SchoolLogoPolicy.php"] = (ROOT / "api/services/SchoolLogoPolicy.php").read_bytes()

manifest = {}
candidate_dir = evidence / "candidates"; candidate_dir.mkdir()
for path, value in candidates.items():
    local = candidate_dir / path.replace("/", "__"); local.write_bytes(value)
    lint = subprocess.run(["php", "-l", str(local)], capture_output=True, text=True)
    if lint.returncode != 0:
        raise RuntimeError(f"PHP syntax validation failed for {path}")
    manifest[path] = {"before_sha256": digest(before[path]) if path in before else None, "candidate_sha256": digest(value), "bytes": len(value)}
(evidence / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
state = {"status": "PREPARED_NOT_DEPLOYED", "uploaded": [], "verified": [], "rolled_back": [], "manifest_sha256": digest((evidence / "manifest.json").read_bytes())}

try:
    if args.deploy:
        deployment_order = [
            "api/services/SchoolLogoPolicy.php",
            "api/controllers/UploadController.php",
            "api/controllers/CoreSettingsController.php",
            "api/routes/api.php",
        ]
        for path in deployment_order:
            value = candidates[path]
            directory, filename = (targets[path] if path in targets else ("/home/sxndfomx/public_html/api/services", "SchoolLogoPolicy.php"))
            panel.upload_new(directory, filename, value, overwrite=path in before)
            state["uploaded"].append(path)
            if digest(remote(panel, directory, filename)) != digest(value):
                raise RuntimeError(f"Hosted byte verification failed for {path}")
            state["verified"].append(path)
        state["status"] = "DEPLOYED_BYTES_VERIFIED_RUNTIME_PENDING"
except BaseException:
    for path in reversed(state["uploaded"]):
        if path not in before:
            # Never delete an unverified new file automatically; preserve for review.
            continue
        directory, filename = targets[path]
        panel.upload_new(directory, filename, before[path], overwrite=True)
        if digest(remote(panel, directory, filename)) != digest(before[path]):
            raise RuntimeError(f"Rollback byte verification failed for {path}")
        state["rolled_back"].append(path)
    state["status"] = "STOPPED_REVIEW_REQUIRED"
    raise
finally:
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"evidence": str(evidence), **state}, indent=2))
