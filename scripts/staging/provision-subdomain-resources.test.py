"""Hermetic safety tests for the closed-ingress cPanel resource operator."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.error

SOURCE = Path(__file__).with_name("provision-subdomain-resources.py")
spec = importlib.util.spec_from_file_location("academixy_stage_resources", SOURCE)
assert spec and spec.loader
operator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(operator)

passed = 0


def check(condition: bool, name: str) -> None:
    global passed
    if not condition:
        raise AssertionError(name)
    passed += 1


class Response:
    def __init__(self, payload: dict):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self, _limit: int) -> bytes:
        return json.dumps(self.payload).encode()


class Opener:
    def __init__(self, payload: dict):
        self.payload = payload
        self.requests = []

    def open(self, request, timeout: int):
        self.requests.append((request, timeout))
        return Response(self.payload)


class Panel:
    base = "https://cpanel.invalid:2083"
    auth = "cpanel synthetic:token"

    def __init__(self, payload: dict):
        self.opener = Opener(payload)


secret = "synthetic-password-that-must-not-enter-a-url"
panel = Panel({"status": 1, "errors": None, "data": {"created": True}})
result = operator.post_call(panel, "Mysql", "create_user", {"name": "synthetic_user", "password": secret})
request = panel.opener.requests[0][0]
check(result == {"created": True}, "POST mutation returns data")
check(request.method == "POST", "Mutation uses POST")
check(secret not in request.full_url and "password" not in request.full_url, "Secret and password field never enter URL")
check(secret.encode() in request.data and b"password=" in request.data, "Secret remains in POST body")

api2_panel = Panel({"cpanelresult": {"event": {"result": 1}, "data": [{"result": 1, "reason": "synthetic added"}]}})
api2_panel.config = {"username": "sxndfomx"}
operator.api2_post(api2_panel, "SubDomain", "addsubdomain", {
    "domain": "staging", "rootdomain": "academixy.com", "dir": "/public_html/_academixy_stage_v1", "disallowdot": 1,
})
api2_request = api2_panel.opener.requests[0][0]
check(api2_request.method == "POST" and api2_request.full_url.endswith("/json-api/cpanel"), "API 2 mutation uses POST without query parameters")
check(b"cpanel_jsonapi_func=addsubdomain" in api2_request.data and b"dir=%2Fpublic_html%2F_academixy_stage_v1" in api2_request.data, "API 2 subdomain body is exact and home-relative")
api2_refused = Panel({"cpanelresult": {"event": {"result": 0}, "data": [{"result": 0, "reason": "synthetic safe refusal"}], "errors": ["synthetic error"]}})
api2_refused.config = {"username": "sxndfomx"}
try:
    operator.api2_post(api2_refused, "SubDomain", "addsubdomain", {"domain": "staging", "dir": "/public_html/_academixy_stage_v1"})
    check(False, "API 2 refusal must raise")
except operator.Api2Refusal as error:
    serialized = json.dumps(error.safe_receipt)
    check("synthetic safe refusal" in serialized and "Authorization" not in serialized and "public_html" not in serialized, "API 2 refusal receipt is bounded and excludes request data")

refused = Panel({"status": 0, "errors": ["synthetic refusal"], "data": None})
try:
    operator.post_call(refused, "Mysql", "create_user", {"name": "synthetic_user", "password": secret})
    check(False, "Refused API call must raise")
except RuntimeError as error:
    check(secret not in str(error), "Refusal error does not expose secret")

state = {
    "domain": operator.DOMAIN,
    "document_root": operator.DOCUMENT_ROOT,
    "private_root": operator.PRIVATE_ROOT,
    "database": "sxndfomx_academixy_stage_1234abcd",
    "database_user": "sxndfomx_academixy_stage_123abc",
}
operator.validate_state(state)
check(True, "Exact generated identities accepted")
check(operator.DOCUMENT_ROOT == "/home/sxndfomx/public_html/_academixy_stage_v1", "Nested document root is exact")
check(operator.DOCUMENT_ROOT_RELATIVE == "public_html/_academixy_stage_v1", "cPanel document root is home-relative")
check(operator.STATE.name == "staging-nested-subdomain.local.json", "Nested plan uses independent credential state")
check(operator.LEGACY_STATE.name == "staging-subdomain.local.json", "External-root plan custody remains separate")
bad = dict(state, database="sxndfomx_academixy_stage_1234abcd_extra")
try:
    operator.validate_state(bad)
    check(False, "Prefix lookalike must fail")
except RuntimeError:
    check(True, "Prefix lookalike rejected")


class InventoryPanel:
    def __init__(self, ssl_name: str):
        self.ssl_name = ssl_name

    def call(self, module, function, params=None):
        if (module, function) == ("DomainInfo", "list_domains"):
            return {"main_domain": operator.MAIN_DOMAIN, "sub_domains": []}
        if (module, function) == ("Variables", "get_server_information"):
            return {"docroots_in_public_html_only": "1"}
        if (module, function) in [("Mysql", "list_databases"), ("Mysql", "list_users")]:
            return []
        if (module, function) == ("SSL", "installed_hosts"):
            return [{"servername": self.ssl_name, "domains": [], "fqdns": []}]
        raise AssertionError((module, function, params))


check(not operator.inventory(InventoryPanel(operator.DOMAIN + ".evil"), state)["target_ssl_present"], "SSL lookalike rejected")
check(operator.inventory(InventoryPanel(operator.DOMAIN), state)["target_ssl_present"], "Exact SSL hostname accepted")


class HttpsOpener:
    def __init__(self, result):
        self.result = result

    def open(self, request, timeout):
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


class HttpsResponse:
    def __init__(self, url):
        self.url = url

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def geturl(self):
        return self.url


https_url = f"https://{operator.DOMAIN}/"
denied = urllib.error.HTTPError(https_url, 403, "denied", {}, None)
check(operator.https_denial_readback(["192.0.2.1"], HttpsOpener(denied)) == "TLS_VALID_INGRESS_DENIED", "Exact HTTPS 403 proves denial")
redirect = urllib.error.HTTPError(https_url, 302, "redirect", {"Location": "https://example.invalid/"}, None)
check(operator.https_denial_readback(["192.0.2.1"], HttpsOpener(redirect)) == "UNEXPECTED_REDIRECT", "Redirect cannot masquerade as denial")
check(operator.https_denial_readback(["192.0.2.1"], HttpsOpener(HttpsResponse(https_url))) == "UNEXPECTED_PUBLIC_SUCCESS", "Public success is detected")
check(operator.closed_ingress_status("DNS_PENDING") == "RESOURCES_CREATED_DENY_BYTES_INSTALLED_HTTP_UNVERIFIED", "Pending DNS remains explicitly unverified")
try:
    operator.closed_ingress_status("UNEXPECTED_PUBLIC_SUCCESS")
    check(False, "Public success must stop the operator")
except RuntimeError:
    check(True, "Public success stops for reconciliation")

blocked = operator.inventory(InventoryPanel(operator.DOMAIN), state)
blocked["document_root_policy"] = "0"
blocked["production_database_present"] = True
try:
    operator.ensure_absent(blocked)
    check(False, "Unreviewed document-root policy must fail")
except RuntimeError as error:
    check("hosting policy" in str(error), "Document-root policy drift fails closed")

with tempfile.TemporaryDirectory(prefix="academixy-stage-lock-") as temporary:
    lock = Path(temporary) / "operator.lock"
    worker = f"""
import importlib.util,time
from pathlib import Path
s=importlib.util.spec_from_file_location('o',r'{SOURCE}')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
l=m.ProcessLock(Path(r'{lock}'));print('READY',flush=True);time.sleep(2);l.complete();l.close()
"""
    process = subprocess.Popen([sys.executable, "-c", worker], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    check(process.stdout.readline().strip() == "READY", "First independent process acquired lock")
    try:
        operator.ProcessLock(lock)
        check(False, "Second process must not acquire lock")
    except RuntimeError:
        check(True, "Concurrent apply rejected")
    process.wait(timeout=10)
    check(process.returncode == 0 and not lock.exists(), "Completed owner released lock")

with tempfile.TemporaryDirectory(prefix="academixy-stage-stale-lock-") as temporary:
    lock = Path(temporary) / "operator.lock"
    lock.write_text("stale\n", encoding="utf-8")
    try:
        operator.ProcessLock(lock)
        check(False, "Stale lock must never auto-resume")
    except RuntimeError:
        check(lock.read_text(encoding="utf-8") == "stale\n", "Stale lock preserved for reconciliation")

print(json.dumps({"passed": passed, "total": passed, "network_calls": 0, "hosted_mutations": 0}))
