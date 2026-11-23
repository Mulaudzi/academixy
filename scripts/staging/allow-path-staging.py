"""Add one guarded /staging passthrough to the production-root rewrite file."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel  # noqa: E402

REMOTE_ROOT = "/home/sxndfomx/public_html"
PRIVATE_ROOT = "/home/sxndfomx/academixy-staging-private"
EXPECTED_SHA256 = "0b75ae4bbb49cdb71fa888c44f6560942a4028e00b17b5b6762f28d68329915a"
MARKER = "# Academixy staging path passthrough"
INSERT_BEFORE = "# Academixy frontend release routing"
OLD_BLOCK = """# Academixy staging path passthrough
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteRule ^staging/api(?:/.*)?$ staging/api/index.php [QSA,L]
    RewriteRule ^staging(?:/|$) - [L]
</IfModule>

"""
INITIAL_BLOCK = """# Academixy staging path passthrough
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteRule ^staging(?:/|$) - [L]
</IfModule>

"""
PREVIOUS_BLOCK = """# Academixy staging path passthrough
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteRule ^staging/api/index\\.php$ - [L]
    RewriteRule ^staging/api(?:/.*)?$ staging/api/index.php [QSA,L]
    RewriteRule ^staging(?:/|$) - [L]
</IfModule>

"""
CURRENT_BLOCK = """# Academixy staging path passthrough
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteRule ^staging/api/index\\.php$ - [L]
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteRule ^staging/api(?:/.*)?$ staging/api/index.php [QSA,L]
    RewriteRule ^staging(?:/|$) - [L]
</IfModule>

"""
BLOCK = INITIAL_BLOCK


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


panel = CPanel()
remote = panel.call("Fileman", "get_file_content", {"dir": REMOTE_ROOT, "file": ".htaccess"})
content = remote["content"].encode()
before_sha = digest(content)
stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage" / "deployments" / f"{stamp}-path-staging-root-routing"
evidence.mkdir(parents=True, exist_ok=False)
(evidence / "production-root.htaccess.before").write_bytes(content)

if BLOCK.encode() in content:
    updated = content
    backup_name = None
elif CURRENT_BLOCK.encode() in content or PREVIOUS_BLOCK.encode() in content or OLD_BLOCK.encode() in content:
    backup_name = f"production-root.htaccess.pre-staging-api-{stamp}.bak"
    panel.upload_new(PRIVATE_ROOT, backup_name, content, overwrite=False)
    panel.chmod(f"academixy-staging-private/{backup_name}", "0600")
    prior = next(candidate.encode() for candidate in (CURRENT_BLOCK, PREVIOUS_BLOCK, OLD_BLOCK) if candidate.encode() in content)
    updated = content.replace(prior, BLOCK.encode(), 1)
    panel.upload_new(REMOTE_ROOT, ".htaccess", updated, overwrite=True)
elif MARKER.encode() in content:
    raise RuntimeError("Existing staging marker does not match a reviewed rule")
else:
    if before_sha != EXPECTED_SHA256:
        raise RuntimeError("Production root .htaccess changed; refusing unreviewed overwrite")
    if INSERT_BEFORE.encode() not in content:
        raise RuntimeError("Expected production routing marker is absent")
    backup_name = f"production-root.htaccess.pre-staging-{stamp}.bak"
    panel.upload_new(PRIVATE_ROOT, backup_name, content, overwrite=False)
    panel.chmod(f"academixy-staging-private/{backup_name}", "0600")
    updated = content.replace(INSERT_BEFORE.encode(), BLOCK.encode() + INSERT_BEFORE.encode(), 1)
    panel.upload_new(REMOTE_ROOT, ".htaccess", updated, overwrite=True)

readback = panel.call("Fileman", "get_file_content", {"dir": REMOTE_ROOT, "file": ".htaccess"})["content"].encode()
(evidence / "production-root.htaccess.after").write_bytes(readback)
if BLOCK.encode() not in readback:
    raise RuntimeError("Staging passthrough readback failed")
if readback != updated:
    raise RuntimeError("Unexpected production root .htaccess readback drift")

receipt = {
    "status": "STAGING_PATH_PASSTHROUGH_APPLIED",
    "at": dt.datetime.now(dt.timezone.utc).isoformat(),
    "remote_file": REMOTE_ROOT + "/.htaccess",
    "before_sha256": before_sha,
    "after_sha256": digest(readback),
    "private_backup": backup_name,
    "rule": "Only paths beginning /staging bypass the production SPA fallback",
    "production_application_files_changed": ["/home/sxndfomx/public_html/.htaccess"],
}
(evidence / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
print(json.dumps({**receipt, "evidence": str(evidence)}, indent=2))
