"""Publish the six-file disabled pilot screen against the known hosted backend."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid
from urllib.error import HTTPError
from urllib.request import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
HOST = "/home/sxndfomx/public_html"
PRIVATE = "/home/sxndfomx/academixy-private-config"
BASE = ROOT / "storage/deployments/qr-hosted-release-712b31f3da9fee5e/release.json"
BACKEND = ["api/services/SchoolAuthorityInspection.php","api/services/SchoolAuthorityConsent.php","api/routes/api.php"]
PUBLIC = ["qr-pilot-v1.css","qr-pilot-v1.js","qr-pilot.html"]
PREVIOUS_SCREEN = ROOT / "storage/deployments/qr-pilot-screen-fa4bdfedfc814f"


def digest(value):
    return hashlib.sha256(value).hexdigest()


def read_at(panel, dir_name, file_name):
    return panel.call("Fileman","get_file_content",{"dir":dir_name,"file":file_name})["content"].encode()


def read_live(panel, path):
    subdirectory, _, filename = path.rpartition("/")
    return read_at(panel, HOST + ("/" + subdirectory if subdirectory else ""), filename)


def assert_off(panel):
    # Only inspect explicit flags; never disclose the private file.
    private = read_at(panel, PRIVATE, "api.env").decode()
    for key in ("SCHOOL_AUTHORITY_QR_ENABLED", "SCHOOL_AUTHORITY_QR_CONSENT_ENABLED"):
        values = re.findall(rf"(?m)^\s*{key}=([^\r\n]*)", private)
        if values != ["false"]:
            raise RuntimeError("QR is not explicitly disabled")
    if any(value.strip().strip("'\"") for value in re.findall(
            r"(?m)^\s*SCHOOL_AUTHORITY_QR_PILOT_SCHOOL_CODE=([^\r\n]*)", private)):
        raise RuntimeError("A pilot code is already configured")


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--all-schools", action="store_true", help="Replace only exact verified pilot baseline bytes")
    parser.add_argument("--grant-controls", action="store_true", help="Deploy the approval and revocation screen")
    args=parser.parse_args()
    panel=CPanel(args.config)
    if panel.base != "https://academixy.com:2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("unexpected cPanel account")
    assert_off(panel)
    manifest=json.loads(BASE.read_text(encoding="utf-8"))
    if manifest["status"]!="MIGRATIONS_AND_DISABLED_BACKEND_VERIFIED":
        raise RuntimeError("previous backend release not verified")
    def probe(path, post=False):
        request=Request("https://academixy.com"+path,data=b"{}" if post else None,
                        headers={"Content-Type":"application/json","Cache-Control":"no-cache"})
        try:
            response=panel.opener.open(request,timeout=20)
        except HTTPError as error:
            response=error
        with response:
            return response.code,response.headers,response.read(49152)

    def read_current(path):
        if path == "qr-pilot.html":
            code,_,data=probe("/"+path)
            if code != 200:
                raise RuntimeError("public HTML readback failed")
            return data
        return read_live(panel,path)

    candidates={path:(ROOT/path).read_bytes() for path in BACKEND[:2]}
    if args.all_schools or args.grant_controls:
        baseline=ROOT/"storage/deployments/qr-pilot-screen-9e60626c846047" if args.grant_controls else PREVIOUS_SCREEN
        previous=json.loads((baseline/"intent.json").read_text(encoding="utf-8"))
        verified=json.loads((baseline/("result.json" if args.grant_controls else "reconciled-readback.json")).read_text(encoding="utf-8"))
        if verified.get("status")!="DEPLOYED_DISABLED_VERIFIED":
            raise RuntimeError("previous screen baseline not verified")
        candidates.update({name:(ROOT/"public"/name).read_bytes() for name in PUBLIC[1:]})
        original={path:read_current(path) for path in candidates}
        if any(digest(value)!=previous["files"][path]["after"] for path,value in original.items()):
            raise RuntimeError("previous QR screen bytes changed")
    else:
        original={path:read_live(panel,path) for path in BACKEND}
        for path, data in original.items():
            if digest(data)!=manifest["release_files"][path.removeprefix("api/")]:
                raise RuntimeError("backend baseline changed: "+path)
        existing = {row.get("file") for row in panel.listing(HOST)}
        if existing.intersection(PUBLIC):
            raise RuntimeError("pilot asset already exists; reconcile before doing anything")
        route=original["api/routes/api.php"]
        newline=b"\r\n" if b"\r\n" in route else b"\n"
        anchor=b"        'POST:integrations/qr/grants' => fn($p) => SchoolAuthorityConsent::handle(),"+newline
        if route.count(anchor)!=1 or b"GET:integrations/qr/pilot" in route:
            raise RuntimeError("unexpected hosted route context")
        candidates["api/routes/api.php"]=route.replace(anchor,b"        'GET:integrations/qr/pilot' => fn($p) => SchoolAuthorityConsent::status(),"+newline+anchor,1)
        candidates.update({name:(ROOT/"public"/name).read_bytes() for name in PUBLIC})
    nonce=uuid.uuid4().hex[:14]
    evidence=ROOT/"storage/deployments"/("qr-pilot-screen-"+nonce)
    evidence.mkdir()
    intent={"status":"PREPARED","live_changes":False,"qr_enabled":False,"files":{
        path:{"before":digest(original[path]) if path in original else None,"after":digest(data)} for path,data in candidates.items()}}

    def record(name,value):
        with (evidence/name).open("x",encoding="utf-8") as file:
            json.dump(value,file,indent=2)
            file.flush()
            os.fsync(file.fileno())
    for path, data in candidates.items():
        target=evidence/("candidate-"+path.replace("/","--"))
        target.write_bytes(data)
        if path.endswith(".php"):
            subprocess.run(["php","-l",str(target)],capture_output=True,check=True)
    record("intent.json",intent)
    print(json.dumps({"status":"INTENT_RECORDED","evidence":str(evidence)}),flush=True)
    backup_dir="qr-pilot-screen-before-"+nonce
    changed=[]
    stage="private_backups"
    try:
        panel.mkdir(PRIVATE,backup_dir,permissions="0700")
        for path, data in original.items():
            name=path.replace("/","--")+".b64"
            encoded=base64.b64encode(data)
            panel.upload_new(PRIVATE+"/"+backup_dir,name,encoded,overwrite=False)
            if base64.b64decode(read_at(panel,PRIVATE+"/"+backup_dir,name).strip(),validate=True)!=data:
                raise RuntimeError("rollback backup verification failed")
        assert_off(panel)
        stage="publish"
        for path,data in candidates.items():
            if path in original and read_current(path)!=original[path]:
                raise RuntimeError("baseline changed during deployment")
            subdirectory, _, filename=path.rpartition("/")
            panel.upload_new(HOST+("/"+subdirectory if subdirectory else ""),filename,data,overwrite=path in original)
            changed.append(path)
            if read_current(path)!=data:
                raise RuntimeError("published file readback mismatch")
        assert_off(panel)
        stage="public_verification"

        page, _, html=probe("/qr-pilot.html")
        js, _, script=probe("/qr-pilot-v1.js")
        css, _, stylesheet=probe("/qr-pilot-v1.css")
        status, headers, _=probe("/api/integrations/qr/pilot")
        approval, approval_headers, _=probe("/api/integrations/qr/grants",True)
        inspection, inspection_headers, _=probe("/api/internal/school-authority/inspect",True)
        checks={"assets":[page,js,css]==[200,200,200] and html==candidates["qr-pilot.html"]
                and script==candidates["qr-pilot-v1.js"] and stylesheet==(ROOT/"public/qr-pilot-v1.css").read_bytes(),
                "status_requires_session":status==401 and "no-store" in headers.get("Cache-Control",""),
                "grant_disabled":approval==503 and "no-store" in approval_headers.get("Cache-Control",""),
                "inspection_disabled":inspection==503 and "no-store" in inspection_headers.get("Cache-Control","")}
        record("result.json",{"status":"DEPLOYED_DISABLED_VERIFIED" if all(checks.values()) else "DEPLOYED_WITH_VERIFICATION_GAP",
                             "changed":changed,"rollback_directory":backup_dir,"checks":checks})
        print(json.dumps(checks))
        return 0 if all(checks.values()) else 1
    except Exception as error:
        record("failure.json",{"status":"STOPPED_RECONCILE","confirmed_writes":changed,"error_type":type(error).__name__,"stage":stage,
                              "backup_directory":backup_dir})
        print(json.dumps({"status":"STOPPED_RECONCILE","confirmed_writes":changed,"error_type":type(error).__name__,"stage":stage}),file=sys.stderr)
        return 1


if __name__=="__main__":
    sys.exit(main())
