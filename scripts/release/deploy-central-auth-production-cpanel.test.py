"""Hermetic contract checks for the production Central Auth release operator."""
from __future__ import annotations

import importlib.util
import sys
import datetime
from pathlib import Path


root = Path(__file__).resolve().parents[2]
path = root / "scripts/deploy-central-auth-production-cpanel.py"
sys.path.insert(0, str(path.parent))
spec = importlib.util.spec_from_file_location("academixy_central_release", path)
assert spec and spec.loader
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

checks = 0


def check(condition: bool, label: str) -> None:
    global checks
    if not condition:
        raise AssertionError(label)
    checks += 1


route = b"""<?php
require_once __DIR__ . '/../controllers/AuthController.php';
$routes = [
        'POST:auth/register' => fn($p) => (new RegistrationController())->register($p),
];
"""
patched = module.patch_routes(route)
check(b"CentralAuthController.php" in patched, "controller require added")
check(patched.count(b"GET:auth/ieosuia/start") == 1, "start route added once")
check(module.patch_routes(patched) == patched, "route patch is idempotent")
try:
    module.patch_routes(route.replace(b"$routes = [", b"$routes = [\n        'GET:auth/ieosuia/start' => fn($p) => null,"))
    raise AssertionError("partial route install accepted")
except RuntimeError:
    checks += 1

env = b"APP_ENV=production\nDB_NAME=synthetic_name\nJWT_SECRET=" + b"x" * 64 + b"\n"
updated, database, changed = module.updated_env(env)
check(database == "synthetic_name" and changed, "missing auth configuration added")
parsed = module.parse_env(updated)
check(parsed["AUTH_ISSUER"] == "https://auth.ieosuia.com", "issuer is exact")
check(parsed["AUTH_CLIENT_ID"] == "academixy-web", "client id is exact")
check(parsed["AUTH_REDIRECT_URI"] == "https://academixy.com/api/auth/ieosuia/callback", "callback is exact")
check(len(parsed["AUTH_FLOW_SECRET"]) == 64, "flow secret is strong")
updated_again, _, changed_again = module.updated_env(updated)
check(updated_again == updated and not changed_again, "environment update is idempotent")
try:
    module.updated_env(updated.replace(b"AUTH_CLIENT_ID=academixy-web", b"AUTH_CLIENT_ID=wrong-client"))
    raise AssertionError("conflicting client accepted")
except RuntimeError:
    checks += 1

files = module.migration_files()
check("migrations/20261124_central_identity.php" in files, "identity migration packaged")
check("canonical-manifest.json" in files and "HostedCanonicalUpgrade.php" in files, "upgrade engine packaged")
check(all(item.is_file() for item in files.values()), "all migration sources exist")
check(module.iso_seconds(datetime.datetime(2026,11,25,12,30,45,123456,tzinfo=datetime.timezone.utc))==="2026-11-25T12:30:45Z", "admission timestamps use whole-second UTC")
front = b"<?php\nrequire_once __DIR__ . '/config/environment.php';\necho 'normal';\n"
patched_front = module.patch_front_controller(front, "/api/internal/central-auth-upgrade-0123456789abcdef")
check(b"HostedCanonicalUpgrade::execute" in patched_front, "front controller invokes guarded executor")
check(b"AUTH_FLOW_SECRET" in patched_front and b"synthetic_name" not in patched_front, "temporary transport contains no database credential")
check(b"/api/internal/central-auth-upgrade-0123456789abcdef" in patched_front, "temporary path is exact")

print({"status": "PASS", "checks": checks})
