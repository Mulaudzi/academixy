"""Prepare or publish the billing and selected-school backend overlay."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT=Path(__file__).resolve().parents[2]
EVIDENCE=ROOT/"storage/deployments"
HOST="/home/sxndfomx/public_html"
PRIVATE="/home/sxndfomx/academixy-private-config"
ORIGIN="https://academixy.com"
SCHEMA="api/database/canonical-manifest.json"
MIGRATION="api/database/migrations/20261128_billing_identifiers.php"
FILES=("api/middleware/AuthMiddleware.php","api/controllers/AuthController.php",
       "api/controllers/UserManagementController.php","api/controllers/InvoiceController.php",
       "api/controllers/PaymentController.php",SCHEMA)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config",required=True)
    parser.add_argument("--apply")
    parser.add_argument("--schema-receipt")
    args=parser.parse_args()
    panel=CPanel(args.config)
    if panel.base!=ORIGIN+":2083" or panel.config.get("username")!="sxndfomx":
        raise RuntimeError("Wrong hosting account")

    def read(path,home=HOST):
        parent,name=path.rsplit("/",1)
        return panel.call("Fileman","get_file_content",{"dir":home+"/"+parent,"file":name})["content"].encode()

    def publish(path,data,overwrite):
        directory,name=path.rsplit("/",1)
        panel.upload_new(HOST+"/"+directory,name,data,overwrite=overwrite)

    def probe(path,method="GET"):
        request=Request(ORIGIN+path,data=b"{}" if method=="POST" else None,
                        method=method,headers={"Content-Type":"application/json","Cache-Control":"no-cache"})
        try: result=panel.opener.open(request,timeout=15)
        except HTTPError as error: result=error
        with result: return result.status,json.loads(result.read(65536))

    def save(path,value):
        with path.open("x",encoding="utf-8") as stream: json.dump(value,stream,indent=2)

    if not args.apply:
        run=EVIDENCE/("billing-school-"+uuid4().hex[:14])
        run.mkdir()
        before={path:read(path) for path in FILES}
        after={}
        for path,data in before.items():
            file=run/"before"/path
            file.parent.mkdir(parents=True,exist_ok=True)
            file.write_bytes(data)
        local_schema=json.loads((ROOT/SCHEMA).read_bytes())
        live_schema=json.loads(before[SCHEMA])
        preceding={**local_schema,"migrations":local_schema["migrations"][:-1]}
        if live_schema!=preceding:
            raise RuntimeError("Hosted predecessor manifest differs; see "+str(run))
        migration=(ROOT/MIGRATION).read_bytes()
        if sha(migration)!=local_schema["migrations"][-1]["sha256"]:
            raise RuntimeError("Migration source does not match manifest")
        with tempfile.TemporaryDirectory(prefix="academixy-billing-overlay-") as tmp:
            directory=Path(tmp)
            hosted,base,revised=[directory/name for name in ("hosted.php","base.php","revised.php")]
            for path in FILES[:-1]:
                hosted.write_bytes(before[path].replace(b"\r\n",b"\n"))
                base.write_bytes(subprocess.check_output(["git","show","HEAD:"+path],cwd=ROOT).replace(b"\r\n",b"\n"))
                revised.write_bytes((ROOT/path).read_bytes().replace(b"\r\n",b"\n"))
                merge=subprocess.run(["git","merge-file","-p",str(hosted),str(base),str(revised)],capture_output=True)
                if merge.returncode:
                    (run/(Path(path).stem+"-conflict.txt")).write_bytes(merge.stdout)
                    raise RuntimeError("Unreviewed production conflict on "+path+" ("+str(run)+")")
                after[path]=merge.stdout
                revised.write_bytes(merge.stdout)
                subprocess.run(["php","-l",str(revised)],check=True,capture_output=True)
        after[SCHEMA]=(ROOT/SCHEMA).read_bytes()
        after[MIGRATION]=migration
        for path,data in after.items():
            file=run/"after"/path
            file.parent.mkdir(parents=True,exist_ok=True)
            file.write_bytes(data)
        save(run/"manifest.json",{"before":{p:sha(b) for p,b in before.items()},"after":{p:sha(b) for p,b in after.items()}})
        print(json.dumps({"status":"PREPARED","candidate":str(run)}))
        return

    run=Path(args.apply).resolve(strict=True)
    if run.parent!=EVIDENCE.resolve() or not run.name.startswith("billing-school-"):
        raise RuntimeError("Wrong candidate")
    manifest=json.loads((run/"manifest.json").read_bytes())
    if set(manifest["before"])!=set(FILES) or set(manifest["after"])!=set((*FILES,MIGRATION)):
        raise RuntimeError("Release allowlist drift")
    if not args.schema_receipt: raise RuntimeError("Applied schema receipt required")
    schema_receipt=json.loads(Path(args.schema_receipt).read_bytes())
    if schema_receipt.get("status")!="BILLING_SCHEMA_VERIFIED" or schema_receipt.get("sha256")!=manifest["after"][MIGRATION]:
        raise RuntimeError("Applied schema receipt mismatch")
    layouts={section:{path:(run/section/path).read_bytes() for path in paths} for section,paths in manifest.items()}
    if any(sha(data)!=manifest[section][path] for section,files in layouts.items() for path,data in files.items()):
        raise RuntimeError("Prepared bytes drift")
    before,after=layouts["before"],layouts["after"]
    for path,data in before.items():
        if read(path)!=data: raise RuntimeError("Hosted snapshot drift on "+path)
    rollback=run.name+"-rollback"
    panel.mkdir(PRIVATE,rollback,permissions="0700")
    for path,data in before.items():
        name=path.replace("/","--")+".b64"
        panel.upload_new(PRIVATE+"/"+rollback,name,base64.b64encode(data))
        if base64.b64decode(read(rollback+"/"+name,PRIVATE).strip(),validate=True)!=data:
            raise RuntimeError("Rollback readback mismatch")
    save(run/"intent.json",{"rollback":rollback,"schema_receipt":schema_receipt})
    attempts=[]
    try:
        folder,name=MIGRATION.rsplit("/",1)
        if not any(item.get("file")==name for item in panel.listing(HOST+"/"+folder)):
            publish(MIGRATION,after[MIGRATION],False)
        if read(MIGRATION)!=after[MIGRATION]: raise RuntimeError("Migration file readback mismatch")
        for path in FILES:
            if read(path)!=before[path]: raise RuntimeError("Concurrent release at "+path)
            attempts.append(path)
            publish(path,after[path],True)
            if read(path)!=after[path]: raise RuntimeError("Readback mismatch "+path)
        statuses={}
        for path,method,expected in [
            ("/api/auth/me","GET",401),("/api/auth/switch-school","POST",401),
            ("/api/invoices","GET",503),("/api/payments","GET",503),
            ("/api/communication/bulk-send","POST",503),("/api/campaigns/0/send","POST",503),
        ]:
            status,body=probe(path,method)
            if status!=expected or (status==503 and body.get("code")!="MODULE_DISABLED"):
                raise RuntimeError("Live smoke failed "+path)
            statuses[path]=status
        save(run/"result.json",{"status":"DEPLOYED","readback":manifest["after"],"live_probes":statuses,"finance_enabled":False,"messaging_enabled":False})
    except Exception:
        restored={}
        for path in reversed(attempts):
            try:
                if read(path)==after[path]: publish(path,before[path],True)
                restored[path]=read(path)==before[path]
            except Exception: restored[path]=False
        save(run/"result.json",{"status":"STOPPED","restored":restored,"additive_schema_retained":True})
        raise
    print(json.dumps({"status":"DEPLOYED","evidence":str(run)}),flush=True)


if __name__=="__main__":
    main()
