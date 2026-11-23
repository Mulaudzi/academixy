"""Deploy the verified email-activation repair with rollback and byte evidence."""
import datetime
import hashlib
import json
from pathlib import PurePosixPath
import urllib.error
import urllib.request

from cpanel_deployment import CPanel, ROOT


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def public_bytes(url: str, method: str = "GET", body: bytes | None = None) -> tuple[int, bytes]:
    request = urllib.request.Request(
        url,
        method=method,
        data=body,
        headers={
            "Cache-Control": "no-cache",
            "Accept-Encoding": "identity",
            "Content-Type": "application/json",
            "User-Agent": "Academixy-email-verification-release/1",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, response.read(8 * 1024 * 1024)
    except urllib.error.HTTPError as error:
        return error.code, error.read(8 * 1024 * 1024)


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-email-verification"
evidence.mkdir(parents=True, exist_ok=False)
state = {"status": "STARTED", "uploaded": [], "verified": [], "public_checks": []}


def save() -> None:
    (evidence / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")


panel = CPanel()
frontend_root = "/home/sxndfomx/public_html"
backend_root = frontend_root + "/api"
if panel.config["frontend_remote_directory"].rstrip("/") != frontend_root:
    raise RuntimeError("Unexpected frontend target")
if panel.config["backend_remote_directory"].rstrip("/") != backend_root:
    raise RuntimeError("Unexpected backend target")

backend_files = [
    "api/services/RegistrationValidator.php",
    "api/middleware/AuthMiddleware.php",
    "api/controllers/AuthController.php",
    "api/middleware/RateLimitMiddleware.php",
    "api/routes/api.php",
    "api/index.php",
    # Activation endpoints must be live before signup begins creating pending users.
    "api/controllers/RegistrationController.php",
]

save()
try:
    status, health = public_bytes("https://academixy.com/api/health")
    if status != 200:
        raise RuntimeError(f"Pre-deployment API health failed: {status}")
    state["public_checks"].append({"check": "pre_api_health", "status": status})

    manifest = {}
    release_contents = {}
    for relative in backend_files:
        path = ROOT / relative
        posix = PurePosixPath(relative)
        remote_dir = frontend_root + "/" + str(posix.parent)
        existing = {item.get("file") for item in panel.listing(remote_dir)}
        preexisting = posix.name in existing
        before = None
        if preexisting:
            before = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": posix.name})["content"].encode()
            rollback = evidence / ("rollback-" + relative.replace("/", "__"))
            rollback.write_bytes(before)
        content = path.read_bytes()
        # The hosted route/index/rate-limit files intentionally trail the full
        # local graph. Merge only this feature's lines into their current bytes
        # so unrelated unavailable controllers are never activated.
        if relative == "api/routes/api.php":
            text = before.decode("utf-8")
            newline = "\r\n" if "\r\n" in text else "\n"
            anchor = "        'POST:auth/register' => fn($p) => (new RegistrationController())->register($p),"
            addition = anchor + newline + "        'POST:auth/verify-email' => fn($p) => (new AuthController())->verifyEmail($p)," + newline + "        'POST:auth/resend-verification' => fn($p) => (new AuthController())->resendEmailVerification($p),"
            if text.count(anchor) != 1 or "POST:auth/verify-email" in text:
                raise RuntimeError("Hosted auth route merge anchor changed")
            content = text.replace(anchor, addition).encode()
        elif relative == "api/index.php":
            text = before.decode("utf-8")
            anchor = "$sensitiveEndpoints = ['auth/login', 'auth/register', 'auth/forgot-password'];"
            replacement = "$sensitiveEndpoints = ['auth/login', 'auth/register', 'auth/forgot-password', 'auth/resend-verification'];"
            if text.count(anchor) != 1:
                raise RuntimeError("Hosted sensitive-endpoint merge anchor changed")
            content = text.replace(anchor, replacement).encode()
        elif relative == "api/middleware/RateLimitMiddleware.php":
            text = before.decode("utf-8")
            newline = "\r\n" if "\r\n" in text else "\n"
            anchor = "        'auth/forgot-password' => ['limit' => 10, 'window' => 3600], // 10 per hour"
            addition = anchor + newline + "        'auth/resend-verification' => ['limit' => 5, 'window' => 3600], // 5 per hour"
            if text.count(anchor) != 1 or "auth/resend-verification" in text:
                raise RuntimeError("Hosted rate-limit merge anchor changed")
            content = text.replace(anchor, addition).encode()
        release_contents[relative] = content
        manifest[relative] = {"bytes": len(content), "sha256": digest(content), "preexisting": preexisting}

    dist = ROOT / "dist"
    frontend_files = sorted(
        path for path in dist.rglob("*")
        if path.is_file() and path.relative_to(dist).parts[0] != "uploads"
    )
    if not frontend_files or not (dist / "index.html").is_file() or not (dist / ".htaccess").is_file():
        raise RuntimeError("Verified frontend build output is incomplete")
    original_htaccess = panel.call("Fileman", "get_file_content", {"dir": frontend_root, "file": ".htaccess"})["content"].encode()
    index_status, original_index = public_bytes("https://academixy.com/index.html")
    if index_status != 200:
        raise RuntimeError(f"Unable to capture current public index: {index_status}")
    (evidence / "rollback-frontend.htaccess").write_bytes(original_htaccess)
    (evidence / "rollback-index.html").write_bytes(original_index)
    marker = b"\n# Academixy frontend release routing\n"
    merged_htaccess = original_htaccess.split(marker, 1)[0] + marker + (dist / ".htaccess").read_bytes()

    for path in frontend_files:
        relative = path.relative_to(dist).as_posix()
        posix = PurePosixPath(relative)
        if posix.is_absolute() or ".." in posix.parts or len(posix.parts) > 2 or (len(posix.parts) == 2 and posix.parts[0] not in {"assets", "branding"}):
            raise RuntimeError(f"Frontend file outside allowlist: {relative}")
        content = merged_htaccess if relative == ".htaccess" else path.read_bytes()
        manifest[relative] = {"bytes": len(content), "sha256": digest(content)}
    (evidence / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    for relative in backend_files:
        posix = PurePosixPath(relative)
        remote_dir = frontend_root + "/" + str(posix.parent)
        panel.upload_new(remote_dir, posix.name, release_contents[relative], overwrite=True)
        state["uploaded"].append(relative)
        save()
        after = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": posix.name})["content"].encode()
        if digest(after) != manifest[relative]["sha256"]:
            raise RuntimeError(f"Backend byte verification failed: {relative}")
        state["verified"].append(relative)
        save()

    invalid_status, invalid_body = public_bytes(
        "https://academixy.com/api/auth/verify-email",
        method="POST",
        body=b'{"token":"invalid-release-probe"}',
    )
    invalid_json = json.loads(invalid_body)
    if invalid_status != 400 or invalid_json.get("success") is not False:
        raise RuntimeError("Live verification endpoint did not reject an invalid token")
    state["public_checks"].append({"check": "invalid_token_rejected", "status": invalid_status})

    ordered = sorted(frontend_files, key=lambda path: (path.name == "index.html", path.as_posix()))
    for path in ordered:
        relative = path.relative_to(dist).as_posix()
        posix = PurePosixPath(relative)
        directory = frontend_root if str(posix.parent) == "." else frontend_root + "/" + str(posix.parent)
        content = merged_htaccess if relative == ".htaccess" else path.read_bytes()
        panel.upload_new(directory, posix.name, content, overwrite=True)
        state["uploaded"].append(relative)
        save()

    for relative, item in sorted(manifest.items()):
        if relative.startswith("api/"):
            continue
        if relative == ".htaccess":
            content = panel.call("Fileman", "get_file_content", {"dir": frontend_root, "file": ".htaccess"})["content"].encode()
            status = 200
        else:
            status, content = public_bytes("https://academixy.com/" + relative)
        if status != 200 or digest(content) != item["sha256"]:
            raise RuntimeError(f"Frontend byte verification failed: {relative}")
        state["verified"].append(relative)
        save()

    index_hash = manifest["index.html"]["sha256"]
    for route in ("/", "/login", "/register", "/verify-email"):
        route_status, route_bytes = public_bytes("https://academixy.com" + route)
        if route_status != 200 or digest(route_bytes) != index_hash:
            raise RuntimeError(f"SPA route verification failed: {route}")
        state["public_checks"].append({"check": "spa_route", "route": route, "status": route_status})

    state.update({
        "status": "EMAIL_VERIFICATION_RELEASE_DEPLOYED_AND_BYTE_VERIFIED",
        "frontend_files": len(frontend_files),
        "backend_files": len(backend_files),
        "rollback_files": len(list(evidence.glob("rollback-*"))),
        "manifest_sha256": digest((evidence / "manifest.json").read_bytes()),
    })
except BaseException as error:
    state.update({"status": "STOPPED_REVIEW_REQUIRED", "error_type": type(error).__name__, "error": str(error)})
    if hasattr(error, "api_response"):
        state["api_response"] = error.api_response
    raise
finally:
    save()
    print(json.dumps({"evidence": str(evidence), **state}, indent=2), flush=True)
