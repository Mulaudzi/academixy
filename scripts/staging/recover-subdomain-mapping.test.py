"""Hermetic read-only tests for the one-time subdomain recovery preflight."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import tempfile

SOURCE = Path(__file__).with_name("recover-subdomain-mapping.py")
spec = importlib.util.spec_from_file_location("academixy_stage_recovery", SOURCE)
assert spec and spec.loader
recovery = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recovery)
operator = recovery.operator

passed = 0


def check(condition: bool, name: str) -> None:
    global passed
    if not condition:
        raise AssertionError(name)
    passed += 1


state = {
    "domain": operator.DOMAIN,
    "document_root": operator.DOCUMENT_ROOT,
    "private_root": operator.PRIVATE_ROOT,
    "database": "sxndfomx_academixy_stage_1234abcd",
    "database_user": "sxndfomx_academixy_stage_123abc",
}


class FakePanel:
    def __init__(self, deny=operator.DENY_RULE):
        self.deny = deny

    def call(self, module, function, params=None):
        if (module, function) == ("DomainInfo", "list_domains"):
            return {"main_domain": operator.MAIN_DOMAIN, "sub_domains": ["media.academixy.com"]}
        if (module, function) == ("Variables", "get_server_information"):
            return {"docroots_in_public_html_only": "1"}
        if (module, function) == ("Mysql", "list_databases"):
            return [{"database": operator.PRODUCTION_DATABASE}, {"database": state["database"]}]
        if (module, function) == ("Mysql", "list_users"):
            return [{"user": state["database_user"], "databases": [state["database"]]}]
        if (module, function) == ("SSL", "installed_hosts"):
            return []
        if (module, function) == ("Fileman", "get_file_content"):
            filename = params["file"]
            content = {
                ".htaccess": self.deny.decode(),
                "index.html": operator.PLACEHOLDER.decode(),
            }[filename]
            return {"content": content}
        raise AssertionError((module, function, params))

    def listing_including_hidden(self, path):
        if path == operator.HOME:
            return [
                {"file": "public_html", "type": "dir", "mode": 0o755, "uid": 1613},
                {"file": "academixy-staging-private-v1", "type": "dir", "mode": 0o700, "uid": 1613},
            ]
        if path == operator.DOCUMENT_ROOT_PARENT:
            return [{"file": operator.DOCUMENT_ROOT_NAME, "type": "dir", "mode": 0o755, "uid": 1613}]
        if path == operator.PRIVATE_ROOT:
            return [{"file": name, "type": "dir", "mode": 0o700, "uid": 1613} for name in ["uploads", "mail-capture", "logs", "rollback"]]
        raise AssertionError(path)


facts, uid, mode = recovery.reconcile(FakePanel(), state)
check(uid == 1613 and mode == 0o755, "Exact stopped directory state is admitted for recovery")
check(facts["target_user_databases"] == [state["database"]], "Recovery binds the exact database grant")
try:
    recovery.reconcile(FakePanel(b"Require all granted\n"), state)
    check(False, "Changed deny bytes must fail")
except RuntimeError:
    check(True, "Changed deny bytes fail closed")

with tempfile.TemporaryDirectory(prefix="academixy-recovery-lock-") as temporary:
    lock_path = Path(temporary) / "recovery.lock"
    first = operator.ProcessLock(lock_path)
    try:
        try:
            operator.ProcessLock(lock_path)
            check(False, "Concurrent recovery contender must fail")
        except RuntimeError:
            check(True, "Concurrent recovery contender is rejected")
        first.complete()
    finally:
        first.close()

with tempfile.TemporaryDirectory(prefix="academixy-recovery-intent-") as temporary:
    intent = Path(temporary) / "intent.json"
    recovery.write_exclusive_json(intent, {"incident": "synthetic"})
    first_bytes = intent.read_bytes()
    try:
        recovery.write_exclusive_json(intent, {"incident": "replacement"})
        check(False, "Consumed mapping intent must block retry")
    except RuntimeError:
        check(intent.read_bytes() == first_bytes, "One-shot mapping intent is retained unchanged")

print(json.dumps({"passed": passed, "total": passed, "network_calls": 0, "hosted_mutations": 0}))
