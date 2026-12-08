"""Prepare the narrow Messaging and Opportunities backend candidate offline."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import uuid

ROOT = Path(__file__).resolve().parents[2]
BASELINES = {
    "routes/api.php": "8bf41b7c75a77a0c9094b112c0c50571aa507301d6abdaf36631d28a90244b06",
    "services/ProviderDisableGuard.php": "056faa67f90a87f6c36f0439615391d63c935e44dbf25bf5055973040b5948cf",
    "middleware/RBACMiddleware.php": "dafa837a587cd805a3d400c8069a99acf86884a4daab2a13580739df478a9239",
    "controllers/CommunicationController.php": "8b0a532fa17e317e629b69e72fd6c9961079ed82da24ab91d5fe4c2af55133b0",
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git_source(revision, path, crlf=False):
    data = subprocess.check_output(["git", "show", f"{revision}:api/{path}"], cwd=ROOT)
    return data.replace(b"\n", b"\r\n") if crlf else data


def substitute(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError("Missing or ambiguous release anchor: " + old)
    return text.replace(old, new, 1)


def api_text(path):
    return (ROOT/"api"/path).read_text(encoding="utf-8")


def prepare(output):
    route_path = "routes/api.php"
    guard_path = "services/ProviderDisableGuard.php"
    role_path = "middleware/RBACMiddleware.php"
    communication_path = "controllers/CommunicationController.php"
    prior = ROOT/"storage/deployments/central-only-signin-2e780682d60d4d/candidate-routes.php"
    originals = {
        route_path: prior.read_bytes(),
        guard_path: git_source("897332c", guard_path),
        role_path: git_source("897332c", role_path, crlf=True),
        communication_path: git_source("54e24a1", communication_path, crlf=True),
    }
    if {path: sha(data) for path, data in originals.items()} != BASELINES:
        raise RuntimeError("Local originals do not match the observed production hashes")

    routes = prior.read_text(encoding="utf-8")
    routes = substitute(routes, "ProviderDisableGuard::enforce($uri);", "ProviderDisableGuard::enforce($uri, $method);")
    include = "require_once __DIR__ . '/../controllers/CommunicationController.php';"
    routes = substitute(routes, include, include+"\nrequire_once __DIR__ . '/../controllers/OpportunityController.php';")
    source_routes = api_text(route_path)
    keys = {
        "GET:opportunities", "POST:opportunities", "PUT:opportunities/{id}", "DELETE:opportunities/{id}",
        "GET:templates", "GET:templates/placeholders", "PUT:templates/{id}", "DELETE:templates/{id}",
        "GET:communication/delivery-status",
    }
    added_routes = {line.strip().split("'")[1]: line
                    for line in source_routes.splitlines()
                    if line.strip().startswith("'") and line.strip().split("'")[1] in keys}
    if set(added_routes) != keys or any("'"+key+"'" in routes for key in keys):
        raise RuntimeError("Unexpected school workflow route baseline")
    old_lookup = "        'GET:templates/{id}' => fn($p, $id) => (new CommunicationController())->getTemplates($id),"
    routes = substitute(routes, old_lookup, "\n".join(added_routes.values())+"\n"+old_lookup)

    guard_prefix = r"    private const PREFIXES = \[.*?\n    \];"
    current_guard = api_text(guard_path)
    old_prefix = re.search(guard_prefix, originals[guard_path].decode(), re.S).group()
    guard = substitute(current_guard, re.search(guard_prefix, current_guard, re.S).group(), old_prefix)

    roles = originals[role_path].decode().replace("\r\n", "\n")
    role_source = api_text(role_path)
    opportunities = re.findall(r"^        'opportunities\.[^\n]+", role_source, re.M)
    if len(opportunities) != 4 or "'opportunities." in roles:
        raise RuntimeError("Unexpected opportunity permission baseline")
    marker = "        'communication.view' =>"
    roles = substitute(roles, marker, "\n".join(opportunities)+"\n"+marker)
    school_permission = re.search(r"^    public static function requireSchoolPermission\(.*?^    }", role_source, re.S|re.M).group()
    custom_permission = re.search(r"^    private static function hasSchoolCustomPermission\(.*?^    }", role_source, re.S|re.M).group()
    marker = "    public static function isHigherRole($role1, $role2)"
    roles = substitute(roles, marker, school_permission+"\n\n"+custom_permission+"\n\n"+marker)
    candidates = {
        "services/DomainEventService.php": (ROOT/"api/services/DomainEventService.php").read_bytes(),
        "services/MessageTemplateValidator.php": (ROOT/"api/services/MessageTemplateValidator.php").read_bytes(),
        guard_path: guard.encode(),
        role_path: roles.replace("\n", "\r\n").encode(),
        "controllers/OpportunityController.php": (ROOT/"api/controllers/OpportunityController.php").read_bytes(),
        communication_path: (ROOT/"api"/communication_path).read_bytes(),
        route_path: routes.replace("\n", "\r\n").encode() if b"\r\n" in originals[route_path] else routes.encode(),
    }
    output.mkdir(parents=True, exist_ok=False)
    for path, content in candidates.items():
        target = output/path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        subprocess.run(["php", "-l", str(target)], check=True)
    manifest = {
        "status": "SOURCE_CANDIDATE_ONLY",
        "sending_enabled": False,
        "migration_changes": [],
        "required_existing_schema": ["20261121_platform_workflows", "20261121_contact_sync", "20261122_message_template_categories"],
        "files": {path: {"live_before": BASELINES.get(path), "candidate": sha(content)}
                  for path, content in candidates.items()},
    }
    (output/"manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    print(output)


if __name__ == "__main__":
    prepare(ROOT/"storage/deployments"/("school-workflows-candidate-"+uuid.uuid4().hex[:12]))
