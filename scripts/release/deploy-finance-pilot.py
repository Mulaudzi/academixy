"""Prepare and publish the scoped Academixy invoice and payment pilot."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cpanel_deployment import CPanel

ROOT = Path(__file__).resolve().parents[2]
RELEASES = ROOT / "storage/deployments"
HOST = "/home/sxndfomx/public_html"
PRIVATE = "/home/sxndfomx/academixy-private-config"
ORIGIN = "https://academixy.com"
PILOT = "cdb8e45382e08"
MARKER = "finance-pilot-school"
GUARD = "api/services/ProviderDisableGuard.php"
AUTH = "api/controllers/AuthController.php"
WRITES = (GUARD, AUTH, "index.html")


def sha(body):
    return hashlib.sha256(body).hexdigest()


def exact(body, old, new):
    if body.count(old) != 1:
        raise RuntimeError("Unexpected live source anchor")
    return body.replace(old, new, 1)


def invoice_delta(body):
    body = exact(body, '_e=e?.role&&![`parent`,`student`].includes(e.role)',
                 '[_financeSearch,_setFinanceSearch]=N.useState(""),[_financeStudents,_setFinanceStudents]=N.useState([]),'
                 '[_financeState,_setFinanceState]=N.useState("loading"),_e=["admin","master","developer"].includes(e?.role)')
    body = exact(body, '(0,N.useEffect)(()=>{Y()},[Y]);',
                 '''(0,N.useEffect)(()=>{Y()},[Y]);
N.useEffect(()=>{
  if(!me) return;
  let current=true;
  _setFinanceState("loading");
  _setFinanceStudents([]);
  const timer=setTimeout(async()=>{
    try {
      const result=await p.getStudents({search:_financeSearch.trim(),limit:30});
      const rows=Array.isArray(result.data)?result.data:result.data?.students;
      if(!result.success||!Array.isArray(rows)) throw Error("Unable to load learners");
      if(current){_setFinanceStudents(rows);_setFinanceState("loaded")}
    } catch { if(current) _setFinanceState("failed") }
  },250);
  return ()=>{current=false;clearTimeout(timer)};
},[me,_financeSearch]);
''')
    body = exact(body, 'student_id:parseInt(q.studentId)', 'student_id:q.studentId')
    body = exact(body, '(0,P.jsx)(M,{children:`Student`}),(0,P.jsxs)(j,{value:q.studentId,',
                 '''(0,P.jsx)(M,{children:`Student`}),
(0,P.jsx)(h,{"aria-label":"Search school learners",placeholder:"Search by name",value:_financeSearch,
  onChange:ev=>{_setFinanceSearch(ev.target.value);J(old=>({...old,studentId:""}))}}),
_financeState==="loading"&&(0,P.jsx)("p",{role:"status",children:"Loading learners…"}),
_financeState==="failed"&&(0,P.jsx)("p",{role:"alert",children:"Could not load learners. Reopen the form to retry."}),
_financeState==="loaded"&&!_financeStudents.length&&(0,P.jsx)("p",{role:"status",children:"No matching learners."}),
(0,P.jsxs)(j,{value:q.studentId,disabled:_financeState!=="loaded"||!_financeStudents.length,''')
    body = exact(body, '[(0,P.jsx)(A,{value:`1`,children:`Sarah Johnson - Grade 10A`}),(0,P.jsx)(A,{value:`2`,children:`Thabo Molefe - Grade 11A`})]',
                 '_financeStudents.map(row=>{const id=row.student_code||String(row.id);return (0,P.jsx)(A,{value:id,children:[row.first_name,row.last_name].join(" ")},id)})')
    body = exact(body, '`Create & Send`', '`Create draft`')
    body = exact(body, 'discount:Number(e.discount)||0,vat:Number(e.vat)||0,total:Number(e.total)||0,paid:Number(e.paid)||0',
                 'discount:Number(e.discount_amount??e.discount)||0,vat:Number(e.vat_amount??e.vat)||0,total:Number(e.total_amount??e.total)||0,paid:Number(e.amount_paid??e.paid)||0')
    old_issue = re.findall(r'Ce=async e=>\{try\{\(await p\.issueInvoice\(parseInt\(e\)\)\).*?(?=,we=e=>)',body)
    if len(old_issue) != 1:
        raise RuntimeError("Unexpected invoice issue handler")
    body = exact(body, old_issue[0],
                 '''Ce=async e=>{try{
    const result=await p.issueInvoice(e);
    if(!result.success) throw Error("Issue failed");
    n(current=>current.map(item=>item.id===e?{...item,status:"issued"}:item));
    K({title:"Invoice issued"});
  }catch{K({title:"Could not issue invoice",variant:"destructive"})}}''')
    body = exact(body, 'e.status===`draft`&&(0,P.jsxs)(u,{onClick:()=>Ce(e.id)',
                 '_e&&e.status===`draft`&&(0,P.jsxs)(u,{onClick:()=>Ce(e.id)')
    return exact(body, 'onClick:()=>Ce(e.id),children:[(0,P.jsx)(o,{className:`w-4 h-4 mr-2`}),`Send`',
                 'onClick:()=>Ce(e.id),children:[(0,P.jsx)(o,{className:`w-4 h-4 mr-2`}),`Issue invoice`')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config",required=True)
    parser.add_argument("--apply")
    parser.add_argument("--test-report")
    args=parser.parse_args()
    panel=CPanel(args.config)
    if panel.base != ORIGIN+":2083" or panel.config.get("username") != "sxndfomx":
        raise RuntimeError("Wrong hosting account")

    def public(path, method="GET", json_body=None):
        p=path if path.startswith("/") else "/"+path
        request=Request(ORIGIN+p, method=method, data=json_body,
                        headers={"Cache-Control":"no-cache","Accept-Encoding":"identity","Content-Type":"application/json"})
        try: response=panel.opener.open(request,timeout=18)
        except HTTPError as error: response=error
        with response: return response.status,response.read(3_000_000)

    def fetch(path):
        status,data=public(path)
        if status != 200: raise RuntimeError("Public read failed: "+path)
        return data

    def read(path, home=HOST):
        folder,_,filename=path.rpartition("/")
        return panel.call("Fileman","get_file_content",{"dir":home+("/"+folder if folder else ""),"file":filename})["content"].encode()

    def install(path, data, replace=False):
        folder,_,filename=path.rpartition("/")
        panel.upload_new(HOST+("/"+folder if folder else ""),filename,data,overwrite=replace)

    if not args.apply:
        run=RELEASES/("finance-pilot-"+uuid4().hex[:14])
        run.mkdir()
        before={p:(fetch("/") if p=="index.html" else read(p)) for p in WRITES}
        after={}
        # Derive only the new finance methods and the two /me profile changes.
        guard=(ROOT/GUARD).read_text()
        guard_methods=guard[guard.index("    public static function isPilotFinanceRoute"):guard.index("    public static function allowsLocalCommunication")]
        guard_hook=guard[guard.index("        if ($module === 'finance'"):guard.index("        if($module!==null)")]
        after[GUARD]=exact(before[GUARD].decode(),"        if($module!==null)self::deny($module);",
                           guard_hook+"        if($module!==null)self::deny($module);")
        after[GUARD]=exact(after[GUARD],"    public static function allowsLocalCommunication",
                          guard_methods+"    public static function allowsLocalCommunication").encode()
        after[AUTH]=exact(before[AUTH].decode(),"    public function me() {",
                         "    public function me() {\n        require_once __DIR__.'/../services/ProviderDisableGuard.php';")
        after[AUTH]=exact(after[AUTH],"        return ApiResponse::success($user, 'User profile retrieved');",
                         "        $user['finance_pilot']=ProviderDisableGuard::pilotFinanceAvailable($payload);\n        return ApiResponse::success($user, 'User profile retrieved');").encode()
        entry_match = re.findall(rb'/assets/(index-[\w-]+\.js)',before["index.html"])
        if len(entry_match) != 1: raise RuntimeError("Ambiguous entry")
        entry=entry_match[0].decode()
        entry_base=fetch("assets/"+entry)
        invoices=set(re.findall(rb'Invoices-[\w-]+\.js',entry_base))
        if len(invoices) != 1: raise RuntimeError("Ambiguous invoice asset")
        invoice=next(iter(invoices)).decode()
        invoice_data=invoice_delta(fetch("assets/"+invoice).decode()).encode()
        invoice_name="Invoices-finance-"+sha(invoice_data)[:12]+".js"
        dashboard_refs=set(re.findall(rb'DashboardLayout-[\w-]+\.js',entry_base))
        if len(dashboard_refs)!=1: raise RuntimeError("Ambiguous dashboard asset")
        dashboard=next(iter(dashboard_refs)).decode()
        dashboard_data=fetch("assets/"+dashboard).decode()
        dashboard_data=exact(dashboard_data,"ya=(e,t,n)=>{let r=S(t),i=E(t,n),",
                             'ya=(e,t,n,pilot)=>{let r=S(t),i=E(t,n),isAvailable=path=>w(path)||'
                             '(pilot===true&&["/dashboard/invoices","/dashboard/payments"].includes(path)),')
        if dashboard_data.count("w(e.href)&&o(e.href)")!=2: raise RuntimeError("Unexpected finance menu hooks")
        dashboard_data=dashboard_data.replace("w(e.href)&&o(e.href)","isAvailable(e.href)&&o(e.href)")
        dashboard_data=exact(dashboard_data,"??C?.school_type,C?.capabilities)","??C?.school_type,C?.capabilities,C?.finance_pilot)").encode()
        dashboard_name="DashboardLayout-finance-"+sha(dashboard_data)[:12]+".js"
        entry_data=exact(entry_base.decode(),"let i=Ma(r);return i&&!Aa[i]?",
                         'let i=Ma(r);return i&&!Aa[i]&&!(t.finance_pilot===true&&["/dashboard/invoices","/dashboard/payments"].includes(r))?').replace(invoice,invoice_name).replace(dashboard,dashboard_name).encode()
        entry_name="index-finance-"+sha(entry_data)[:12]+".js"
        assets={"assets/"+invoice_name:invoice_data,"assets/"+entry_name:entry_data,"assets/"+dashboard_name:dashboard_data}
        canonical_entries=set(re.findall(rb'from["\x27]\./(index-[\w-]+\.js)["\x27]',invoice_data))
        if len(canonical_entries)!=1: raise RuntimeError("Ambiguous shared application entry")
        canonical=next(iter(canonical_entries)).decode()
        mappings={"/assets/"+old:"/assets/"+new for old,new in (
            (canonical,entry_name),(entry,entry_name),(dashboard,dashboard_name),(invoice,invoice_name))}
        # Keep the lazy route modules on the same AuthProvider, router and API singleton.
        import_map=b'<script type="importmap">'+json.dumps({"imports":mappings},separators=(",",":")).encode()+b'</script>\n'
        after["index.html"]=exact(before["index.html"],entry.encode(),entry_name.encode())
        after["index.html"]=exact(after["index.html"],b"<head>",b"<head>\n    "+import_map)
        for partition,files in (("before",before),("after",after),("assets",assets)):
            for path,data in files.items():
                target=run/partition/path
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_bytes(data)
                if path.endswith(".php"): subprocess.run(["php","-l",str(target)],check=True,capture_output=True)
                if path.endswith(".js"): subprocess.run(["node","--input-type=module","--check"],input=data,check=True,capture_output=True)
        # Capture the same public module graph for an isolated normal browser rehearsal.
        staging=run/"rehearsal"
        staging.mkdir()
        (staging/"index.html").write_bytes(after["index.html"])
        refs=re.compile(rb'(?:\./|assets/)([A-Za-z0-9_.-]+\.(?:js|css|woff2?|png|svg|webp))(?=["\x27`])')
        pending={*assets}
        pending.update("assets/"+m.decode() for m in refs.findall(after["index.html"]))
        visited={}
        with ThreadPoolExecutor(max_workers=8) as pool:
            while pending:
                if len(visited)+len(pending)>260: raise RuntimeError("Unexpected asset graph")
                batch=sorted(pending)
                for path,data in zip(batch,pool.map(lambda path: assets[path] if path in assets else fetch(path),batch),strict=True):
                    target=staging/path
                    target.parent.mkdir(parents=True,exist_ok=True)
                    target.write_bytes(data)
                    visited[path]=sha(data)
                    if target.suffix==".js":
                        pending.update("assets/"+m.decode() for m in refs.findall(data))
                pending.difference_update(visited)
        manifest={key:{p:sha(d) for p,d in files.items()} for key,files in (("before",before),("after",after),("assets",assets))}
        (run/"manifest.json").write_text(json.dumps(manifest,indent=2))
        print(json.dumps({"status":"PREPARED","candidate":str(run),"rehearsal_assets":len(visited)}),flush=True)
        return

    run=Path(args.apply).resolve(strict=True)
    if run.parent!=RELEASES.resolve() or not run.name.startswith("finance-pilot-"):
        raise RuntimeError("Wrong candidate")
    report_path=Path(args.test_report).resolve(strict=True)
    if report_path != run/"browser.json": raise RuntimeError("Expected this candidate's browser report")
    report=json.loads(report_path.read_bytes())
    roles=report.get("sign_in",[])
    if len(roles)!=9 or not all(r["matrix_passed"] for r in roles) or not any(
        c["name"].startswith("Invoice form uses") and c["pass"] for r in roles for c in r["checks"]):
        raise RuntimeError("Isolated browser acceptance required")
    manifest=json.loads((run/"manifest.json").read_bytes())
    if set(manifest["before"])!=set(WRITES) or set(manifest["after"])!=set(WRITES) or len(manifest["assets"])!=3:
        raise RuntimeError("Release allowlist drift")
    files={part:{p:(run/part/p).read_bytes() for p in entries} for part,entries in manifest.items()}
    if any(sha(data)!=manifest[part][path] for part,entries in files.items() for path,data in entries.items()):
        raise RuntimeError("Candidate bytes changed")
    live=lambda path: fetch("/") if path=="index.html" else read(path)
    if any(live(path)!=data for path,data in files["before"].items()): raise RuntimeError("Hosted baseline drift")
    if any(row.get("file")==MARKER for row in panel.listing(PRIVATE)): raise RuntimeError("Unexpected existing pilot configuration")
    rollback=run.name+"-rollback"
    panel.mkdir(PRIVATE,rollback,permissions="0700")
    for path,data in files["before"].items():
        filename=path.replace("/","--")+".b64"
        panel.upload_new(PRIVATE+"/"+rollback,filename,base64.b64encode(data))
        if base64.b64decode(read(rollback+"/"+filename,PRIVATE).strip(),validate=True)!=data: raise RuntimeError("Rollback drift")
    (run/"intent.json").write_text(json.dumps({"pilot_school":PILOT,"rollback":rollback}))
    changed=[]
    try:
        for path,data in files["assets"].items():
            install(path,data)
            if fetch(path)!=data: raise RuntimeError("Asset readback drift")
        for path,data in files["after"].items():
            if live(path)!=files["before"][path]: raise RuntimeError("Concurrent release")
            changed.append(path)
            install(path,data,True)
            if live(path)!=data: raise RuntimeError("Published bytes differ")
        probes={}
        for path,method,expected in [("api/invoices","GET",401),("api/payments","GET",401),
                ("api/payments/0/refund","POST",503),("api/fee-structures","GET",503),
                ("api/communication/bulk-send","POST",503),("api/campaigns/0/send","POST",503)]:
            status,body=public(path,method,b"{}" if method=="POST" else None)
            payload=json.loads(body)
            if status!=expected or (status==503 and payload.get("code")!="MODULE_DISABLED"):
                raise RuntimeError("Unexpected live probe: "+path)
            probes[path]=status
        panel.upload_new(PRIVATE,MARKER,PILOT.encode(),overwrite=False)
        panel.chmod("academixy-private-config/"+MARKER,"0600")
        if read(MARKER,PRIVATE)!=PILOT.encode(): raise RuntimeError("Pilot configuration readback drift")
        receipt={"status":"PILOT_DEPLOYED","school_code":PILOT,"hashes":manifest["after"],"asset_hashes":manifest["assets"],
                 "anonymous_probes":probes,"global_finance_enabled":False,"messaging_delivery_enabled":False}
        (run/"result.json").write_text(json.dumps(receipt,indent=2))
        print(json.dumps({"status":receipt["status"],"evidence":str(run)}),flush=True)
    except Exception:
        restored={}
        for path in reversed(changed):
            try:
                if live(path)==files["after"][path]: install(path,files["before"][path],True)
                restored[path]=live(path)==files["before"][path]
            except Exception: restored[path]=False
        (run/"result.json").write_text(json.dumps({"status":"STOPPED","restored":restored}))
        raise


if __name__=="__main__":
    main()
