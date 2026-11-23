"""Read-only inspection of the hosted avatar and school-logo API contract."""
from __future__ import annotations

import hashlib
import json
import posixpath

from cpanel_deployment import CPanel


FILES = {
    "routes": ("/home/sxndfomx/public_html/api/routes", "api.php"),
    "upload_controller": ("/home/sxndfomx/public_html/api/controllers", "UploadController.php"),
    "settings_controller": ("/home/sxndfomx/public_html/api/controllers", "CoreSettingsController.php"),
    "upload_paths": ("/home/sxndfomx/public_html/api/services", "UploadPathService.php"),
    "logo_policy": ("/home/sxndfomx/public_html/api/services", "SchoolLogoPolicy.php"),
}

MARKERS = {
    "routes": [
        "POST:users/{id}/avatar",
        "GET:users/{id}/avatar/{fileId}",
        "POST:settings/school/{id}/logo",
        "DELETE:settings/school/{id}/logo",
        "GET:branding/schools/{id}/logo/{fileId}",
    ],
    "upload_controller": ["function uploadAvatar", "function downloadAvatar"],
    "settings_controller": ["function uploadLogo", "function deleteLogo", "function logo"],
    "upload_paths": ["class UploadPathService"],
    "logo_policy": ["class SchoolLogoPolicy"],
}


def main() -> None:
    panel = CPanel()
    result: dict[str, object] = {"operation": "READ_ONLY_HOSTED_MEDIA_CONTRACT"}
    for label, (directory, filename) in FILES.items():
        try:
            raw = panel.call("Fileman", "get_file_content", {"dir": directory, "file": filename})["content"].encode()
            text = raw.decode("utf-8", errors="replace")
            result[label] = {
                "exists": True,
                "bytes": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest(),
                "markers": {marker: marker in text for marker in MARKERS[label]},
            }
        except Exception as error:  # cPanel deliberately hides low-level provider details here.
            result[label] = {"exists": False, "error_type": type(error).__name__}
    error_logs = []
    for directory in ("/home/sxndfomx/public_html", "/home/sxndfomx/public_html/api"):
        try:
            for item in panel.listing(directory):
                name = str(item.get("file") or item.get("name") or "")
                if name in {"error_log", "php_errorlog"}:
                    raw = panel.call("Fileman", "get_file_content", {"dir": directory, "file": name})["content"]
                    error_logs.append({"path": directory + "/" + name, "tail": raw.splitlines()[-30:]})
        except Exception as error:
            error_logs.append({"path": directory, "listing_error": type(error).__name__})
    result["error_logs"] = error_logs
    try:
        pointer = panel.call("Fileman", "get_file_content", {"dir": "/home/sxndfomx/public_html/api/config", "file": "environment.path"})["content"].strip()
        env_text = panel.call("Fileman", "get_file_content", {"dir": posixpath.dirname(pointer), "file": posixpath.basename(pointer)})["content"]
        configured = None
        for line in env_text.splitlines():
            if line.strip().startswith("PRIVATE_UPLOAD_PATH="):
                configured = line.split("=", 1)[1].strip().strip('"').strip("'")
                break
        result["private_upload_configuration"] = {
            "declared": configured is not None,
            "non_empty": bool(configured),
            "absolute": bool(configured and configured.startswith("/")),
            "inside_public_html": bool(configured and (configured == "/home/sxndfomx/public_html" or configured.startswith("/home/sxndfomx/public_html/"))),
        }
    except Exception as error:
        result["private_upload_configuration"] = {"read_error": type(error).__name__}
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
