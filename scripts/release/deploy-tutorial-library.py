"""Publish the tested tutorial bundle and its expanded progress allowlist."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.error import HTTPError
from urllib.request import Request
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
ORIGIN = "https://academixy.com"
HOST = "/home/sxndfomx/public_html"
PRIVATE = "/home/sxndfomx/academixy-private-config"
BUILD = ROOT / "storage/tutorial-expansion-reviewed"
INDEX_BEFORE = "9713682252a44e3527e98e9da872f4030139cb47e81944914e3d0dd6445d5311"
INDEX_AFTER = "d83dfb49a1edf676dab73927a72cb8930bded7571cfcfc222747bdb7595ece11"
CONTROLLER_BEFORE = "2b3e5cd80428e55dfa12d0a3d2c35354903ca0b4f61c5dfebbf3d5483a250df0"
CONTROLLER_AFTER = "7f4ab2d150ea1e931ac32f5a15b333e3e8762564cd10a739358af9d0a9b934d6"
ROUTES_BEFORE = "de76e96ce6245bad85d8f016c1eab5ba59f736fe31e71f14d036014c2525d29c"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    args = parser.parse_args()
    panel = CPanel(args.config)
    if panel.base != ORIGIN + ":2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("unexpected_hosting_account")
    nonce = uuid.uuid4().hex[:14]
    run = ROOT / "storage/deployments" / ("tutorial-library-" + nonce)
    run.mkdir()
    rollback = "tutorial-library-before-" + nonce
    controller_dir = HOST + "/api/controllers"
    controller_name = "TutorialController.php"

    def record(name, value):
        with (run / name).open("x", encoding="utf-8") as stream:
            json.dump(value, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())

    def read(parent, name):
        return panel.call("Fileman", "get_file_content", {"dir": parent, "file": name})["content"].encode()

    def public(path, write=False):
        request = Request(ORIGIN + path + ("&" if "?" in path else "?") + "release=" + nonce,
                          data=b"{}" if write else None,
                          headers={"Accept-Encoding":"identity","Cache-Control":"no-cache","Content-Type":"application/json"},
                          method="PUT" if write else "GET")
        try:
            response = panel.opener.open(request, timeout=20)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read(8*1024*1024)

    attempted = []
    result = {"status":"STARTED","private_rollback":rollback}
    try:
        before_http, old_index = public("/index.html")
        old_controller = read(controller_dir, controller_name)
        if (before_http != 200 or sha(old_index) != INDEX_BEFORE or sha(old_controller) != CONTROLLER_BEFORE
                or sha(read(HOST+"/api/routes","api.php")) != ROUTES_BEFORE):
            raise RuntimeError("live_baseline_drift")
        new_index = (BUILD/"index.html").read_bytes()
        new_controller = (ROOT/"api/controllers/TutorialController.php").read_bytes()
        if sha(new_index) != INDEX_AFTER or sha(new_controller) != CONTROLLER_AFTER:
            raise RuntimeError("reviewed_candidate_drift")
        allowlist = re.compile(rb"(private const KEYS\s*=\s*\[).*?(\];)", re.S)
        old_text = old_controller.replace(b"\r\n",b"\n")
        new_text = new_controller.replace(b"\r\n",b"\n")
        before_keys = re.findall(rb"'([a-z-]+)'",allowlist.search(old_text).group())
        after_keys = re.findall(rb"'([a-z-]+)'",allowlist.search(new_text).group())
        if (allowlist.sub(rb"\1\2",old_text) != allowlist.sub(rb"\1\2",new_text)
                or after_keys[:len(before_keys)] != before_keys or len(set(after_keys)) != 25 or len(after_keys) != 25):
            raise RuntimeError("controller_change_outside_tutorial_keys")
        assets = {item.name:item.read_bytes() for item in (BUILD/"assets").iterdir()
                  if item.is_file() and re.fullmatch(r"[a-zA-Z0-9_.-]+",item.name)}
        entries = {name.decode() for name in re.findall(rb'(?:src|href)="/assets/([A-Za-z0-9_.-]+)"',new_index)}
        if not entries or not entries.issubset(assets) or not any(b"Publish an opportunity" in assets[name] for name in entries):
            raise RuntimeError("frontend_candidate_incomplete")
        record("intent.json",{"before":{"index":INDEX_BEFORE,"controller":CONTROLLER_BEFORE,"routes":ROUTES_BEFORE},
                              "after":{"index":INDEX_AFTER,"controller":CONTROLLER_AFTER},
                              "assets":{name:sha(data) for name,data in assets.items()},"rollback":rollback})
        panel.mkdir(PRIVATE,rollback,permissions="0700")
        folder = PRIVATE+"/"+rollback
        for name,data in [("index.html.b64",old_index),("tutorial-controller.php.b64",old_controller)]:
            panel.upload_new(folder,name,base64.b64encode(data),overwrite=False)
            if base64.b64decode(read(folder,name).strip(),validate=True)!=data:
                raise RuntimeError("rollback_readback_failed")
        print(json.dumps({"status":"PRIVATE_ROLLBACK_VERIFIED","evidence":str(run)}),flush=True)
        existing = {row.get("file") for row in panel.listing_including_hidden(HOST+"/assets")}

        def publish(item):
            name,data = item
            if name not in existing:
                panel.upload_new(HOST+"/assets",name,data,overwrite=False)
            status,body = public("/assets/"+name)
            if status!=200 or sha(body)!=sha(data):
                raise RuntimeError("asset_readback_failed")
            return name not in existing

        with ThreadPoolExecutor(max_workers=4) as pool:
            result["assets_uploaded"] = sum(pool.map(publish,assets.items()))
        if (public("/index.html")[1]!=old_index or read(controller_dir,controller_name)!=old_controller
                or sha(read(HOST+"/api/routes","api.php"))!=ROUTES_BEFORE):
            raise RuntimeError("entry_baseline_changed_during_publish")
        attempted.append("tutorial_controller")
        panel.upload_new(controller_dir,controller_name,new_controller,overwrite=True)
        if read(controller_dir,controller_name)!=new_controller or public("/api/tutorials/progress")[0]!=401:
            raise RuntimeError("controller_probe_failed")
        attempted.append("frontend_index")
        panel.upload_new(HOST,"index.html",new_index,overwrite=True)
        for path in ("/index.html","/help-center","/communications/onboarding"):
            if public(path)!=(200,new_index):
                raise RuntimeError("frontend_entry_probe_failed")
        if public("/api/tutorials/progress",write=True)[0]!=401 or sha(read(HOST+"/api/routes","api.php"))!=ROUTES_BEFORE:
            raise RuntimeError("authenticated_progress_boundary_changed")
        result.update(status="TUTORIAL_LIBRARY_DEPLOYED",assets_verified=len(assets),tutorials=len(after_keys),
                      frontend_shells=["help-center","learning-center"],progress_requires_sign_in=True)
    except Exception as error:
        result.update(status="STOPPED_RECONCILE",error_type=type(error).__name__,attempted=attempted)
        if isinstance(error,RuntimeError):
            result["reason"]=str(error)
        restored={}
        for target in reversed(attempted):
            try:
                if target=="frontend_index":
                    if public("/index.html")[1]==new_index:
                        panel.upload_new(HOST,"index.html",old_index,overwrite=True)
                    restored[target]=public("/index.html")[1]==old_index
                else:
                    if read(controller_dir,controller_name)==new_controller:
                        panel.upload_new(controller_dir,controller_name,old_controller,overwrite=True)
                    restored[target]=read(controller_dir,controller_name)==old_controller
            except Exception:
                restored[target]=False
        result["restored"]=restored
    record("result.json", result)
    print(json.dumps({"evidence":str(run),**result}),flush=True)
    return 0 if result["status"]=="TUTORIAL_LIBRARY_DEPLOYED" else 1


if __name__=="__main__":
    raise SystemExit(main())
