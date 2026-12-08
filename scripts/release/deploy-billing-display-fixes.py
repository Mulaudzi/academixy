"""Release two billing response projections against the verified pilot baseline."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT=Path(__file__).resolve().parents[2]
PROJECT="/home/sxndfomx/public_html/api/controllers"
PRIVATE="/home/sxndfomx/academixy-private-config"
BASELINE=ROOT/"storage/deployments/billing-school-4da2dfffb30347/result.json"
PILOT=ROOT/"storage/deployments/finance-pilot-239a109a91c447/result.json"
FILES={
    "InvoiceController.php": (
        b"                   s.first_name, s.last_name, s.student_id as student_code,",
        b"                   s.first_name, s.last_name, s.student_id as student_code,\n"
        b"                   TRIM(CONCAT_WS(' ', s.first_name, s.last_name)) AS student_name,",
    ),
    "PaymentController.php": (b'$sql = "SELECT p.*, ', b'$sql = "SELECT p.*, p.payment_number AS receipt_number,'),
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config",required=True)
    parser.add_argument("--report",required=True)
    args=parser.parse_args()
    report=json.loads(Path(args.report).read_bytes())
    roles=report.get("sign_in",[])
    if len(roles)!=9 or not all(role.get("matrix_passed") is True for role in roles):
        raise RuntimeError("Passing isolated billing matrix required")
    panel=CPanel(args.config)
    if panel.base!="https://academixy.com:2083" or panel.config.get("username")!="sxndfomx":
        raise RuntimeError("Wrong release target")

    def read(directory,name):
        return panel.call("Fileman","get_file_content",{"dir":directory,"file":name})["content"].encode()

    def probe(path,method="GET"):
        request=Request("https://academixy.com"+path, method=method,data=b"{}" if method=="POST" else None,
                        headers={"Content-Type":"application/json","Cache-Control":"no-cache"})
        try: result=panel.opener.open(request,timeout=15)
        except HTTPError as error: result=error
        with result: return result.status,json.loads(result.read(65536))

    if read(PRIVATE,"finance-pilot-school")!=b"cdb8e45382e08":
        raise RuntimeError("Pilot configuration drift")
    for path,sha256 in json.loads(PILOT.read_bytes())["hashes"].items():
        if not path.endswith(".php"): continue
        directory,name=path.rsplit("/",1)
        if digest(read("/home/sxndfomx/public_html/"+directory,name))!=sha256:
            raise RuntimeError("Hosted pilot backend drift")
    baseline=json.loads(BASELINE.read_bytes())["readback"]
    run=ROOT/"storage/deployments"/("billing-display-"+uuid4().hex[:14])
    run.mkdir()
    before,after={},{}
    for name,(anchor,replacement) in FILES.items():
        data=read(PROJECT,name)
        before[name]=data
        if digest(data)!=baseline["api/controllers/"+name] or data.count(anchor)!=2:
            raise RuntimeError("Unexpected controller baseline: "+name)
        after[name]=data.replace(anchor,replacement)
        expected=(ROOT/"api/controllers"/name).read_bytes().replace(b"\r\n",b"\n")
        if after[name].replace(b"\r\n",b"\n")!=expected:
            raise RuntimeError("Isolated and production candidates differ")
        (run/name).write_bytes(after[name])
        subprocess.run(["php","-l",str(run/name)],check=True,capture_output=True)
    rollback=PRIVATE+"/"+run.name+"-rollback"
    panel.mkdir(PRIVATE,run.name+"-rollback",permissions="0700")
    for name,data in before.items():
        panel.upload_new(rollback,name+".b64",base64.b64encode(data))
        if base64.b64decode(read(rollback,name+".b64").strip(),validate=True)!=data:
            raise RuntimeError("Private rollback failed readback")
    (run/"intent.json").write_text(json.dumps({"before":{n:digest(b) for n,b in before.items()},"rollback":run.name+"-rollback"}))
    attempted=[]
    try:
        for name,data in after.items():
            if read(PROJECT,name)!=before[name]: raise RuntimeError("Concurrent hosted release")
            attempted.append(name)
            panel.upload_new(PROJECT,name,data,overwrite=True)
            if read(PROJECT,name)!=data: raise RuntimeError("Controller readback drift")
        checks={}
        for path,method,status in [("/api/invoices","GET",401),("/api/payments","GET",401),
                                   ("/api/communication/bulk-send","POST",503),("/api/campaigns/0/send","POST",503)]:
            observed,payload=probe(path,method)
            if observed!=status or (status==503 and payload.get("code")!="MODULE_DISABLED"):
                raise RuntimeError("Provider and auth gates failed smoke check")
            checks[path]=observed
        receipt={"status":"BILLING_DISPLAY_DEPLOYED","after":{n:digest(b) for n,b in after.items()},"live_probes":checks}
    except Exception:
        restored={}
        for name in reversed(attempted):
            try:
                if read(PROJECT,name)==after[name]: panel.upload_new(PROJECT,name,before[name],overwrite=True)
                restored[name]=read(PROJECT,name)==before[name]
            except Exception: restored[name]=False
        (run/"result.json").write_text(json.dumps({"status":"STOPPED","restored":restored},indent=2))
        raise
    (run/"result.json").write_text(json.dumps(receipt,indent=2))
    print(json.dumps({"status":receipt["status"],"evidence":str(run)}))


if __name__=="__main__":
    main()
