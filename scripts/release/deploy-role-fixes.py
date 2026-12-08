"""Rebase only the isolated role fixes onto the current hosted files."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
HOST = "/home/sxndfomx/public_html"
PRIVATE = "/home/sxndfomx/academixy-private-config"
ORIGIN = "https://academixy.com"
BACKEND = tuple(f"api/controllers/{name}Controller.php" for name in (
    "Class", "CoreReports", "Dashboard", "Driver", "School",
))
REVIEWED_SCHOOL_BASE = "47541c54d01b1a140c08f7f0e17fdb025060652d6d4952ae85004f85b46c48fb"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def single(pattern, data):
    matches = set(re.findall(pattern, data))
    if len(matches) != 1:
        raise RuntimeError("Unexpected production frontend module graph")
    return matches.pop()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    parser.add_argument("--apply", help="Apply an already prepared candidate directory")
    args = parser.parse_args()
    panel = CPanel(args.config)
    if panel.base != ORIGIN + ":2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("Unexpected hosting account")

    def read(parent, name):
        return panel.call("Fileman", "get_file_content", {"dir": parent, "file": name})["content"].encode()

    def publish(path, data, overwrite):
        parent, name = path.rsplit("/", 1)
        panel.upload_new(parent, name, data, overwrite=overwrite)

    def public(path):
        request = Request(ORIGIN + "/" + path + "?role_release=" + uuid4().hex[:10],
                          headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"})
        try:
            response = panel.opener.open(request, timeout=16)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read(2_000_000)

    def fetch(path):
        status, body = public(path)
        if status != 200:
            raise RuntimeError(f"Frontend asset unavailable: {path}")
        return body

    def live(path):
        if path == "index.html":
            return fetch(path)
        return read(HOST + "/" + path.rsplit("/", 1)[0], path.rsplit("/", 1)[1])

    def record(path, value):
        with path.open("x", encoding="utf-8") as stream:
            json.dump(value, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())

    evidence = ROOT / "storage/deployments"
    if not args.apply:
        run = evidence / ("role-fixes-" + uuid4().hex[:14])
        run.mkdir()
        original = {path: live(path) for path in (*BACKEND, "index.html")}
        if b"public static function requireSchoolPermission(" not in live("api/middleware/RBACMiddleware.php"):
            raise RuntimeError("Missing hosted school-role permission dependency")
        live("api/services/RegistrationValidator.php")
        for path, data in original.items():
            target = run / "before" / path
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(data)
        updated = {}
        with tempfile.TemporaryDirectory(prefix="academixy-role-overlay-") as tmp:
            overlay = Path(tmp)
            baseline, hosted, revised = [overlay / name for name in ("base.php", "hosted.php", "revised.php")]
            for path in BACKEND:
                baseline.write_bytes(subprocess.check_output(["git", "show", "HEAD:" + path], cwd=ROOT).replace(b"\r\n", b"\n"))
                revised.write_bytes((ROOT / path).read_bytes().replace(b"\r\n", b"\n"))
                hosted.write_bytes(original[path].replace(b"\r\n", b"\n"))
                if path.endswith("/SchoolController.php") and sha(original[path]) == REVIEWED_SCHOOL_BASE:
                    updated[path] = revised.read_bytes()
                    subprocess.run(["php", "-l", str(revised)], check=True, capture_output=True)
                    continue
                merge = subprocess.run(["git", "merge-file", "-p", str(hosted), str(baseline), str(revised)], capture_output=True)
                if merge.returncode:
                    (run / (Path(path).stem + "-conflict.txt")).write_bytes(merge.stdout)
                    raise RuntimeError("Production overlay conflict: " + path + " (candidate " + str(run) + ")")
                updated[path] = merge.stdout
                revised.write_bytes(merge.stdout)
                subprocess.run(["php", "-l", str(revised)], check=True, capture_output=True)
        index = original["index.html"]
        entry_name = single(rb"/assets/(index-[\w-]+\.js)", index)
        entry = fetch("assets/" + entry_name.decode())
        school_name = single(rb"(Schools-[\w-]+\.js)", entry)
        school = fetch("assets/" + school_name.decode())
        anchor = single(rb'(\{key:[`"]name[`"],label:[`"]Name[`"],required:!0\})', school)
        addition = b',{key:"school_type",label:"School type",options:["primary","high_school","combined","college","university"],required:!0}'
        if school.count(anchor) != 1 or re.search(rb'key:[`"]school_type[`"]', school):
            raise RuntimeError("Schools form baseline is unexpected")
        school_updated = school.replace(anchor, anchor + addition, 1)
        school_new = b"Schools-roles-" + sha(school_updated)[:12].encode() + b".js"
        entry_updated = entry.replace(school_name, school_new)
        entry_new = b"index-roles-" + sha(entry_updated)[:12].encode() + b".js"
        updated["index.html"] = index.replace(entry_name, entry_new)
        if updated["index.html"].replace(entry_new, entry_name) != index or entry_updated.replace(school_new, school_name) != entry:
            raise RuntimeError("Unexpected frontend changes")
        assets = {"assets/" + school_new.decode(): school_updated, "assets/" + entry_new.decode(): entry_updated}
        for label, files in (("before", original), ("after", updated), ("assets", assets)):
            for path, data in files.items():
                target = run / label / path
                target.parent.mkdir(exist_ok=True, parents=True)
                target.write_bytes(data)
        record(run / "manifest.json", {
            "before": {path: sha(data) for path, data in original.items()},
            "after": {path: sha(data) for path, data in updated.items()},
            "assets": {path: sha(data) for path, data in assets.items()},
        })
        print(json.dumps({"status": "PREPARED", "candidate": str(run)}), flush=True)
        return

    run = Path(args.apply).resolve(strict=True)
    if run.parent != evidence.resolve() or not run.name.startswith("role-fixes-"):
        raise RuntimeError("Unexpected candidate path")
    manifest = json.loads((run / "manifest.json").read_text())
    if set(manifest["before"]) != set((*BACKEND, "index.html")) or set(manifest["after"]) != set(manifest["before"]):
        raise RuntimeError("Backend allowlist changed")
    if len(manifest["assets"]) != 2 or not all(re.fullmatch(r"assets/(Schools|index)-roles-[a-f0-9]{12}\.js", path) for path in manifest["assets"]):
        raise RuntimeError("Frontend allowlist changed")
    def contents(section):
        files = {path: (run / section / path).read_bytes() for path in manifest[section]}
        if any(sha(data) != manifest[section][path] for path, data in files.items()):
            raise RuntimeError("Prepared candidate changed")
        return files
    before, after, assets = (contents(section) for section in ("before", "after", "assets"))
    if any(live(path) != body for path, body in before.items()):
        raise RuntimeError("Production baseline changed, nothing uploaded")
    rollback = PRIVATE + "/" + run.name + "-rollback"
    panel.mkdir(PRIVATE, run.name + "-rollback", permissions="0700")
    for path, body in before.items():
        name = path.replace("/", "--") + ".b64"
        panel.upload_new(rollback, name, base64.b64encode(body))
        if base64.b64decode(read(rollback, name).strip(), validate=True) != body:
            raise RuntimeError("Private rollback bytes do not match")
    record(run / "intent.json", {"private_rollback": rollback, "targets": list(after)})
    attempted = []
    try:
        for path, data in assets.items():
            status, current = public(path)
            if status == 404:
                publish(HOST + "/" + path, data, False)
            elif status != 200 or current != data:
                raise RuntimeError("Immutable asset collision")
            if fetch(path) != data:
                raise RuntimeError("Asset readback mismatch")
        for path, body in after.items():
            if live(path) != before[path]:
                raise RuntimeError("Release baseline changed during upload")
            attempted.append(path)
            publish(HOST + "/" + path, body, True)
            if live(path) != body:
                raise RuntimeError("Release readback mismatch")
        authenticated_routes = ["api/classes", "api/schools", "api/drivers", "api/dashboard/master/metrics", "api/reports/core"]
        probes = {path: public(path)[0] for path in authenticated_routes}
        if any(status != 401 for status in probes.values()) or fetch("dashboard/schools") != after["index.html"]:
            raise RuntimeError("Post-release runtime smoke failed")
        receipt = {"status": "DEPLOYED", "readback": manifest["after"], "assets": manifest["assets"], "anonymous_denials": probes}
    except Exception as error:
        restored = {}
        for path in reversed(attempted):
            try:
                if live(path) == after[path]:
                    publish(HOST + "/" + path, before[path], True)
                restored[path] = live(path) == before[path]
            except Exception:
                restored[path] = False
        record(run / "result.json", {"status": "STOPPED", "error": type(error).__name__, "restored": restored})
        raise
    record(run / "result.json", receipt)
    print(json.dumps({"evidence": str(run), **receipt}), flush=True)


if __name__ == "__main__":
    main()
