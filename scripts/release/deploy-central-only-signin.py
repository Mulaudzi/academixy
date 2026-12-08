"""Publish the Central-only sign-in bundle and one isolated production route change."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT=Path(__file__).resolve().parents[2]
HOST="/home/sxndfomx/public_html"
PRIVATE="/home/sxndfomx/academixy-private-config"
ORIGIN="https://academixy.com"
BUILD=ROOT/"storage/login-central-only-build"
INDEX_BEFORE="6dae70a5da007646afe05cf91e63555c80be424d9e263f1ed1e5fe49ef05c5d9"
ROUTES_BEFORE="f6b82f03b5419271689601ad49bd01cd2a816adaa298d894377b287e6bfea35e"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--config",required=True)
    parser.add_argument("--verified-signup",action="store_true",help="Publish only the verified school signup frontend")
    args=parser.parse_args()
    panel=CPanel(args.config)
    if panel.base != ORIGIN+":2083" or panel.config.get("username")!="sxndfomx":
        raise RuntimeError("unexpected hosting account")
    nonce=uuid.uuid4().hex[:14]
    release="verified-signup" if args.verified_signup else "central-only-signin"
    run=ROOT/"storage/deployments"/(release+"-"+nonce)
    run.mkdir()

    def record(name,data):
        with (run/name).open("x",encoding="utf-8") as stream:
            json.dump(data,stream,indent=2)
            stream.flush()
            os.fsync(stream.fileno())

    def public(path,post=False):
        separator="&" if "?" in path else "?"
        request=Request(ORIGIN+path+separator+"release="+nonce,data=b"{}" if post else None,
                        headers={"Cache-Control":"no-cache","Accept-Encoding":"identity","Content-Type":"application/json"})
        try:
            response=panel.opener.open(request,timeout=20)
        except HTTPError as error:
            response=error
        with response:
            return response.code,response.headers,response.read(8*1024*1024)

    def read_host(directory, filename):
        return panel.call("Fileman","get_file_content",{"dir":directory,"file":filename})["content"].encode()

    old_status,_,old_index=public("/index.html")
    old_routes=read_host(HOST+"/api/routes","api.php")
    previous_index=INDEX_BEFORE
    previous_routes=ROUTES_BEFORE
    build=BUILD
    if args.verified_signup:
        previous=json.loads((ROOT/"storage/deployments/central-only-signin-2e780682d60d4d/intent.json").read_text())
        previous_index=previous["next_index"]
        baseline=ROOT/"storage/verified-signup-baseline"
        baseline_assets={path.name:sha(path.read_bytes()) for path in (baseline/"assets").iterdir() if path.is_file()}
        if baseline_assets!=previous["assets"] or sha((baseline/"index.html").read_bytes())!=previous_index:
            raise RuntimeError("reproduced frontend baseline does not match previous release")
        previous_routes=sha(old_routes)
        build=ROOT/"storage/verified-signup-candidate"
    if old_status!=200 or sha(old_index)!=previous_index or sha(old_routes)!=previous_routes:
        raise RuntimeError("live baseline differs from expected previous releases")
    newline=b"\r\n" if b"\r\n" in old_routes else b"\n"
    anchor=b"        'POST:auth/login' => fn($p) => (new AuthController())->login($p),"+newline
    if not args.verified_signup and old_routes.count(anchor)!=1:
        raise RuntimeError("legacy route insertion point changed")
    new_routes=old_routes if args.verified_signup else old_routes.replace(anchor,newline.join([
        b"        'POST:auth/login' => fn($p) => getenv('APP_ENV') === 'local'",
        b"            && getenv('ACADEMIXY_CHECKPOINT') === 'isolated-synthetic-v1'",
        b"            ? (new AuthController())->login($p)",
        b"            : ApiResponse::error('Sign in with IEOSUIA Auth.', 410),",b"",
    ]),1)
    local_routes=run/"candidate-routes.php"
    local_routes.write_bytes(new_routes)
    subprocess.run(["php","-l",str(local_routes)],capture_output=True,check=True)
    new_index=(build/"index.html").read_bytes()
    assets={p.name:p.read_bytes() for p in (build/"assets").iterdir()
            if p.is_file() and re.fullmatch(r"[A-Za-z0-9_.-]+",p.name)}
    entries=set(re.findall(rb'(?:src|href)="/assets/([A-Za-z0-9_.-]+)"',new_index))
    if not assets or not entries or not all(name.decode() in assets for name in entries) or old_index==new_index:
        raise RuntimeError("build output is incomplete")
    listing={item.get("file") for item in panel.listing_including_hidden(HOST+"/assets")}
    record("intent.json",{"previous_index":previous_index,"next_index":sha(new_index),"previous_routes":previous_routes,
                          "next_routes":sha(new_routes),"assets":{name:sha(data) for name,data in assets.items()}})
    print(json.dumps({"status":"INTENT_RECORDED","evidence":str(run),"assets":len(assets)}),flush=True)
    backup=release+"-before-"+nonce
    panel.mkdir(PRIVATE,backup,permissions="0700")
    backups=[("index.html.b64",old_index)]
    if not args.verified_signup:
        backups.append(("api-routes.php.b64",old_routes))
    for name,data in backups:
        panel.upload_new(PRIVATE+"/"+backup,name,base64.b64encode(data),overwrite=False)
        if base64.b64decode(read_host(PRIVATE+"/"+backup,name).strip(),validate=True)!=data:
            raise RuntimeError("private rollback readback mismatch")
    stage="assets"
    try:
        def publish_asset(item):
            name,data=item
            if name not in listing:
                panel.upload_new(HOST+"/assets",name,data,overwrite=False)
            status,_,readback=public("/assets/"+name)
            if status!=200 or sha(readback)!=sha(data):
                raise RuntimeError("asset readback failed: "+name)
            return name not in listing

        with ThreadPoolExecutor(max_workers=4) as pool:
            uploaded=sum(pool.map(publish_asset, assets.items()))
        if read_host(HOST+"/api/routes","api.php")!=old_routes or public("/index.html")[2]!=old_index:
            raise RuntimeError("entry point baseline drifted")
        if not args.verified_signup:
            stage="api_route"
            panel.upload_new(HOST+"/api/routes","api.php",new_routes,overwrite=True)
            if read_host(HOST+"/api/routes","api.php")!=new_routes:
                raise RuntimeError("API routes byte verification failed")
        stage="index"
        panel.upload_new(HOST,"index.html",new_index,overwrite=True)
        stage="verification"
        login_status,_,login=public("/login")
        denial,_,denial_body=public("/api/auth/login",True)
        auth_status,headers,_=public("/api/auth/ieosuia/start")
        central=urlsplit(headers.get("Location",""))
        checks={"frontend_entry":public("/index.html")[2]==new_index and login_status==200 and login==new_index,
                "legacy_api_retired":denial==410 and b"Sign in with IEOSUIA Auth." in denial_body,
                "central_handoff":auth_status==302 and central.netloc=="auth.ieosuia.com"
                and central.scheme=="https" and central.path=="/oauth/authorize",
                }
        if args.verified_signup:
            register_status,_,register=public("/register?central=1")
            checks.update({"register_entry":register_status==200 and register==new_index,
                           "new_confirmation":sum(b"Your school is ready" in assets[name.decode()]
                                                  and b"We sent a verification link to" not in assets[name.decode()]
                                                  for name in entries)==1,
                           "backend_unchanged":read_host(HOST+"/api/routes","api.php")==old_routes})
        else:
            checks["qr_still_disabled"]=public("/api/integrations/qr/grants",True)[0]==503 and public("/api/internal/school-authority/inspect",True)[0]==503
        success="VERIFIED_SIGNUP_FRONTEND_DEPLOYED" if args.verified_signup else "CENTRAL_ONLY_SIGNIN_DEPLOYED"
        result={"status":success if all(checks.values()) else "DEPLOYED_VERIFICATION_INCOMPLETE",
                "checks":checks,"assets_verified":len(assets),"new_assets":uploaded,"private_rollback":backup}
        record("result.json",result)
        print(json.dumps(result))
        return 0 if all(checks.values()) else 1
    except Exception as error:
        record("failure.json",{"status":"STOPPED_RECONCILE","stage":stage,"error_type":type(error).__name__,"private_rollback":backup})
        print(json.dumps({"status":"STOPPED_RECONCILE","stage":stage,"error_type":type(error).__name__}),file=sys.stderr)
        return 1


if __name__=="__main__":
    sys.exit(main())
