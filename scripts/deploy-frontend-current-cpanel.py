"""Deploy the clean, committed frontend build with rollback and byte readback."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def public_bytes(url: str) -> bytes:
    for attempt in range(3):
        request = urllib.request.Request(url, headers={
            "Cache-Control": "no-cache",
            "Pragma": "no-cache",
            "Accept-Encoding": "identity",
            "User-Agent": "Academixy-frontend-release-verifier/1",
        })
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                if response.status != 200:
                    raise RuntimeError(f"Unexpected public response for {url}: {response.status}")
                return response.read(8 * 1024 * 1024)
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)
    raise RuntimeError("Unreachable public read retry state")


def upload_with_retry(panel: CPanel, directory: str, filename: str, content: bytes) -> None:
    for attempt in range(3):
        try:
            panel.upload_new(directory, filename, content, overwrite=True)
            return
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


if subprocess.check_output(["git", "status", "--porcelain"], cwd=ROOT, text=True).strip():
    raise RuntimeError("A clean committed worktree is required")
commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-{commit[:8]}-frontend"
evidence.mkdir(parents=True, exist_ok=False)
state = {
    "status": "STARTED",
    "commit": commit,
    "scope": "Committed compiled frontend only; no API, database, credentials, providers or runtime uploads",
    "uploaded": [],
    "verified": [],
    "rollback": [],
}


def save() -> None:
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")


save()
panel = CPanel()
target = f"/home/{panel.config['username']}/public_html"
if panel.config["frontend_remote_directory"].rstrip("/") != target:
    raise RuntimeError("Unexpected production frontend target")

try:
    dist = ROOT / "dist"
    frontend_files = sorted(
        path for path in dist.rglob("*")
        if path.is_file() and path.relative_to(dist).parts[0] != "uploads"
    )
    if not frontend_files or not (dist / "index.html").is_file() or not (dist / ".htaccess").is_file():
        raise RuntimeError("Verified frontend build output is incomplete")

    before = panel.listing_including_hidden(target)
    state["top_level_before"] = before
    original_htaccess = panel.call("Fileman", "get_file_content", {"dir": target, "file": ".htaccess"})["content"].encode()
    original_index = public_bytes("https://academixy.com/index.html?rollback=1")
    (evidence / "rollback-frontend.htaccess").write_bytes(original_htaccess)
    (evidence / "rollback-index.html").write_bytes(original_index)
    state["rollback"].extend(["rollback-frontend.htaccess", "rollback-index.html"])

    marker = b"\n# Academixy frontend release routing\n"
    provider_block = original_htaccess.split(marker, 1)[0]
    merged_htaccess = provider_block + marker + (dist / ".htaccess").read_bytes()

    manifest: dict[str, dict[str, object]] = {}
    for path in frontend_files:
        relative = path.relative_to(dist).as_posix()
        posix = PurePosixPath(relative)
        allowed_nested = len(posix.parts) == 2 and posix.parts[0] in {"assets", "branding"}
        if posix.is_absolute() or ".." in posix.parts or len(posix.parts) > 2 or (len(posix.parts) == 2 and not allowed_nested):
            raise RuntimeError(f"Frontend file outside allowlist: {relative}")
        content = merged_htaccess if relative == ".htaccess" else path.read_bytes()
        manifest[relative] = {"bytes": len(content), "sha256": digest(content)}
    (evidence / "manifest.json").write_text(json.dumps({"commit": commit, "files": manifest}, indent=2) + "\n", encoding="utf-8")

    root_names = {item.get("file") for item in before}
    if "branding" not in root_names:
        panel.mkdir(target, "branding", permissions="0755")
        state["created_branding_directory"] = True
    else:
        state["created_branding_directory"] = False

    brand_listing = panel.listing_including_hidden(target + "/branding")
    brand_names = {item.get("file") for item in brand_listing}
    for name in sorted(path.name for path in (dist / "branding").iterdir() if path.is_file()):
        if name in brand_names:
            content = public_bytes("https://academixy.com/branding/" + urllib.parse.quote(name) + "?rollback=1")
            backup = evidence / f"rollback-branding-{name}"
            backup.write_bytes(content)
            state["rollback"].append(backup.name)

    ordered = sorted(frontend_files, key=lambda path: (path.name == "index.html", path.as_posix()))
    for path in ordered:
        relative = path.relative_to(dist).as_posix()
        posix = PurePosixPath(relative)
        directory = target if str(posix.parent) == "." else target + "/" + str(posix.parent)
        content = merged_htaccess if relative == ".htaccess" else path.read_bytes()
        upload_with_retry(panel, directory, posix.name, content)
        state["uploaded"].append(relative)
        save()

    cache_key = commit[:12]
    for relative, item in sorted(manifest.items()):
        if relative == ".htaccess":
            content = panel.call("Fileman", "get_file_content", {"dir": target, "file": ".htaccess"})["content"].encode()
        else:
            content = public_bytes(f"https://academixy.com/{relative}?release={cache_key}")
        if digest(content) != item["sha256"]:
            raise RuntimeError(f"Frontend byte verification failed: {relative}")
        state["verified"].append(relative)
        save()

    index_hash = manifest["index.html"]["sha256"]
    for route in ("/", "/login", "/register", "/dashboard"):
        separator = "&" if "?" in route else "?"
        if digest(public_bytes(f"https://academixy.com{route}{separator}release={cache_key}")) != index_hash:
            raise RuntimeError(f"SPA route verification failed: {route}")

    after = panel.listing_including_hidden(target)
    protected = {"api", "media", "staging", ".well-known", "php.ini", ".user.ini"}
    before_protected = {item.get("file"): item for item in before if item.get("file") in protected}
    after_protected = {item.get("file"): item for item in after if item.get("file") in protected}
    if set(before_protected) != set(after_protected):
        raise RuntimeError("A protected production-root entry changed")
    for name, item in before_protected.items():
        current = after_protected[name]
        if any(current.get(key) != item.get(key) for key in ("size", "nicemode", "type")):
            raise RuntimeError(f"Protected production-root entry changed: {name}")

    state.update({
        "status": "FRONTEND_DEPLOYED_AND_BYTE_VERIFIED",
        "frontend_files": len(frontend_files),
        "rollback_files": len(state["rollback"]),
        "manifest_sha256": digest((evidence / "manifest.json").read_bytes()),
        "production_api_changed": False,
        "production_database_changed": False,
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
