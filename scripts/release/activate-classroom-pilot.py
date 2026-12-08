"""Publish the classroom browser overlay and activate the named live pilot."""
import hashlib
import argparse
import hmac
import base64
import json
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from cpanel_deployment import CPanel

ORIGIN="https://academixy.com"
WEB="/home/sxndfomx/public_html"
PRIVATE="/home/sxndfomx/academixy-private-config"
FIXTURE=ROOT/"storage/local/learning-system-artifacts/live-classroom-preflight"
FRONTEND=FIXTURE/"frontend"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh",action="store_true",help="Publish an updated classroom bundle with the pilot already active")
    refresh=parser.parse_args().refresh
    manifest=json.loads((FRONTEND/"manifest.json").read_bytes())
    baseline=(json.loads((FRONTEND/"previous-manifest.json").read_bytes())["files"] if refresh else manifest["baseline"])
    panel=CPanel("C:/IEOSUIA/GitHub/academixy/config/cpanel.local.json")
    if (panel.base,panel.config["username"])!=(ORIGIN+":2083","sxndfomx"):
        raise RuntimeError("Wrong hosting account")

    def read(root,path):
        parent,name=path.rsplit("/",1) if "/" in path else ("",path)
        return panel.call("Fileman","get_file_content",{"dir":root+("/"+parent if parent else ""),"file":name})["content"].encode()

    def upload(root,path,data,overwrite=False):
        parent,name=path.rsplit("/",1) if "/" in path else ("",path)
        panel.upload_new(root+("/"+parent if parent else ""),name,data,overwrite=overwrite)
        if read(root,path)!=data: raise RuntimeError("Live readback differs: "+path)

    def request(path,data=None,signature=None):
        headers={"Cache-Control":"no-cache","Accept-Encoding":"identity","Content-Type":"application/json"}
        if signature is not None: headers["X-Jaas-Signature"]=signature
        req=Request(ORIGIN+path,data=data,headers=headers)
        try: response=panel.opener.open(req,timeout=16)
        except HTTPError as error: response=error
        with response: return response.status,response.read(8*1024*1024)

    if set(manifest)!= {"baseline","files"} or len(manifest["files"])!=4:
        raise RuntimeError("Unexpected frontend candidate scope")
    for path,pin in baseline.items():
        if sha(read(WEB,path))!=pin: raise RuntimeError("Existing frontend changed: "+path)
    files={}
    for path,pin in manifest["files"].items():
        if path!="index.html" and not re.fullmatch(r"assets/(?:ClassLearning-live|index-classroom|DashboardLayout-classroom)-[a-f0-9]{12}\.js",path):
            raise RuntimeError("Unexpected candidate path")
        files[path]=(FRONTEND/path).read_bytes()
        if sha(files[path])!=pin: raise RuntimeError("Candidate checksum differs")
    hook="/api/learning/jaas-events"
    body=b'{"eventType":"ACADEMIXY_SIGNED_RELEASE_PROBE"}'
    if request("/api/ping")[0]!=200 or request("/api/learning/classrooms")[0]!=401 or request(hook,body)[0]!=401:
        raise RuntimeError("Backend smoke failed before activation")
    previous=read(WEB,"index.html")
    env=read(PRIVATE,"api.env")
    secret=re.findall(rb"(?m)^ACADEMIXY_JAAS_WEBHOOK_SECRET=([A-Za-z0-9+/_=-]{32,128})\r?$",env)
    if len(secret)!=1: raise RuntimeError("Private webhook credential not found")
    enabled=env
    for key in (b"ACADEMIXY_JAAS_PILOT_ENABLED",b"ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED"):
        rule=rb"(?m)^("+key+rb")="+(b"true" if refresh else b"false")+rb"(?=\r?$)"
        enabled,count=re.subn(rule,rb"\1=true",enabled)
        if count!=1: raise RuntimeError("Unexpected pilot flag state")
    tag="classroom-activation-"+uuid4().hex[:16]
    evidence=FIXTURE/tag
    evidence.mkdir()
    panel.mkdir(PRIVATE,tag+"-rollback",permissions="0700")
    for name,data in (("previous-index.html",previous),("previous-api.env",env)):
        upload(PRIVATE,tag+"-rollback/"+name,data)
        panel.chmod("academixy-private-config/"+tag+"-rollback/"+name,"0600")
    (evidence/"intent.json").write_text(json.dumps({"frontend":manifest["files"],"rollback":tag+"-rollback"},indent=2))
    try:
        for path,data in sorted(files.items()):
            if path=="index.html": continue
            if path not in baseline:
                upload(WEB,path,data)
            if request("/"+path)!=(200,data): raise RuntimeError("Published frontend asset differs")
        if read(WEB,"index.html")!=previous or read(PRIVATE,"api.env")!=env:
            raise RuntimeError("Live state changed during publication")
        upload(WEB,"index.html",files["index.html"],True)
        status,html=request("/dashboard/classroom?release="+tag)
        if status!=200 or html!=files["index.html"]:
            raise RuntimeError("Live classroom document does not select overlay")
        if not refresh:
            upload(PRIVATE,"api.env",enabled,True)
            panel.chmod("academixy-private-config/api.env","0600")
        timestamp=str(int(time.time()))
        sig=base64.b64encode(hmac.digest(secret[0],timestamp.encode()+b"."+body,"sha256")).decode()
        checks={"classroom_page":status,"classroom_api_anonymous":request("/api/learning/classrooms")[0],
                "webhook_unsigned":request(hook,body)[0],"webhook_signed":request(hook,body,"t="+timestamp+",v1="+sig)[0],
                "webhook_tampered":request(hook,body+b" ","t="+timestamp+",v1="+sig)[0],"health":request("/api/ping")[0]}
        if checks!={"classroom_page":200,"classroom_api_anonymous":401,"webhook_unsigned":401,
                   "webhook_signed":200,"webhook_tampered":401,"health":200}:
            raise RuntimeError("Activation checks failed: "+str(checks))
    except Exception:
        for root,path,candidate,original in ((PRIVATE,"api.env",enabled,env),(WEB,"index.html",files["index.html"],previous)):
            if candidate!=original and read(root,path)==candidate:
                upload(root,path,original,True)
                if root==PRIVATE: panel.chmod("academixy-private-config/api.env","0600")
        raise
    receipt={"status":"PILOT_ENABLED","checks":checks,"rollback":tag+"-rollback","school_only":True}
    (evidence/"receipt.json").write_text(json.dumps(receipt,indent=2))
    print(json.dumps(receipt),flush=True)


if __name__=="__main__":
    main()
