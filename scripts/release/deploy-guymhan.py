"""Publish the isolated Academixy platform portal and its Central OAuth client."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import secrets
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
AUTH = Path("C:/IEOSUIA/GitHub/ieosuia")
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(AUTH / "tools"))
from cpanel_deployment import CPanel
from release_academixy_auth_client import connect, names, public_request, read_remote, write_remote

APP = "https://academixy.com"
ISSUER = "https://auth.ieosuia.com"
PORTAL = APP + "/guymhan/"
HOST = "/home/sxndfomx/public_html"
PINS = {
    "index.php": "819844ca428c9b1815a4d12e8e10a109fa74a3fe330ccd094cbfcfdef760dd25",
    "src/AuthorizationRequest.php": "38cd3898cf50c28ed5b2d7ce4d5f28ec077c88080983b8f2293a84a55fd39ba8",
    "src/AdminAccountService.php": "cf57205ab9d173930790c8366525b87b84bc98c3557f310f2a33b2079d13e140",
}
CLIENT = "academixy-admin-web"
MIGRATION = "database/migrations/013_academixy_admin_oidc_client.sql"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def substitute(data, old, new):
    newline = b"\r\n" if b"\r\n" in data else b"\n"
    old = old.encode().replace(b"\n", newline)
    new = new.encode().replace(b"\n", newline)
    if data.count(old) != 1:
        raise RuntimeError("reviewed_anchor_not_unique")
    return data.replace(old, new, 1)


def auth_candidates(originals):
    validator = originals["src/AuthorizationRequest.php"]
    anchor = "        $type = ($input['account_type'] ?? 'customer') === 'admin' ? 'admin' : 'customer';"
    addition = """        if ($client['client_id'] === 'academixy-admin-web' && $type !== 'admin') {
            throw new InvalidArgumentException('Administrator account type is required');
        }"""
    validator = substitute(validator, anchor, anchor+"\n"+addition)
    anchor = "        self::validateOpaqueValue($request['state'], 'state', 16, 512, false);"
    restored = addition.replace("$client['client_id']", "$request['client_id']").replace("$type !==", "$request['account_type'] !==")
    validator = substitute(validator, anchor, restored+"\n"+anchor)
    anchor = "        'tickets-events'=>['admin'=>'Administrator'],"
    roles = substitute(originals["src/AdminAccountService.php"], anchor, anchor+"\n        'academixy'=>['admin'=>'Administrator'],")
    return {"src/AuthorizationRequest.php": validator, "src/AdminAccountService.php": roles}


def provision_branch(original, path, proof):
    branch = r"""
if (requestPath() === '__PATH__') {
    header('Cache-Control: no-store'); header('Content-Type: application/json');
    if (($_SERVER['REQUEST_METHOD'] ?? '')!=='POST' ||
        !hash_equals('__HASH__',hash('sha256',(string)($_SERVER['HTTP_X_IEOSUIA_RELEASE_ADMISSION']??'')))) {
        http_response_code(404); echo '{"status":"not_found"}'; exit;
    }
    $pdo=Database::connection(); $pdo->beginTransaction();
    try {
        $app=$pdo->query("SELECT id,uuid,base_url,status FROM applications WHERE slug='academixy' FOR UPDATE")->fetch(PDO::FETCH_ASSOC);
        if (!$app || $app['uuid']!=='10000000-0000-4000-8000-000000000011' || $app['base_url']!=='https://academixy.com' ||
            $app['status']!=='active') throw new RuntimeException();
        $lookup=$pdo->prepare("SELECT application_id,redirect_uris_json,is_public,status FROM oauth_clients WHERE client_id=? FOR UPDATE");
        $lookup->execute(['academixy-admin-web']); $existing=$lookup->fetch(PDO::FETCH_ASSOC);
        $redirect=['https://academixy.com/guymhan/'];
        if ($existing && ((int)$existing['application_id']!==(int)$app['id'] || (int)$existing['is_public']!==1
            || $existing['status']!=='active' || json_decode($existing['redirect_uris_json'],true)!==$redirect)) throw new RuntimeException();
        if (!$existing) {
            $pdo->prepare("INSERT INTO oauth_clients(application_id,client_id,redirect_uris_json,is_public,status) VALUES (?,?,?,1,'active')")
                ->execute([(int)$app['id'],'academixy-admin-web',json_encode($redirect,JSON_THROW_ON_ERROR)]);
        }
        $pdo->commit();
        echo '{"status":"ADMIN_CLIENT_REGISTERED"}';
    } catch (Throwable) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        http_response_code(409); echo '{"status":"ADMIN_CLIENT_REGISTRATION_REFUSED"}';
    }
    exit;
}
""".replace("__PATH__", path).replace("__HASH__", sha(proof.encode()))
    anchor = "require __DIR__ . '/bootstrap.php';"
    return substitute(original, anchor, anchor + "\n" + branch)


def check_live():
    status, body, headers = public_request(PORTAL)
    if status != 401 or b"Platform administrator sign-in" not in body or b"Registered schools" in body or "no-store" not in headers.get("cache-control",""):
        raise RuntimeError("unauthenticated_portal_not_denied")
    status, _, headers = public_request(PORTAL+"?action=start")
    start = urlsplit(headers.get("location",""))
    query = parse_qs(start.query)
    if (status, start.scheme, start.netloc, start.path, query.get("client_id"), query.get("account_type"), query.get("redirect_uri")) != (
        302, "https", "auth.ieosuia.com", "/oauth/authorize", [CLIENT], ["admin"], [PORTAL]):
        raise RuntimeError("bad_admin_start")
    status, _, headers = public_request(start.geturl())
    if status != 302 or urlsplit(headers.get("location","")).path!="/guymhan/login":
        raise RuntimeError("central_admin_handoff_failed")
    status, _, headers = public_request(start.geturl().replace("account_type=admin","account_type=customer",1))
    if status not in (400,403,500) or headers.get("location"):
        raise RuntimeError("central_customer_realm_not_denied")
    status, _, _ = public_request(PORTAL+"?code=invalid&state=invalid")
    if status != 403:
        raise RuntimeError("unbound_callback_not_denied")


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--config",required=True)
    parser.add_argument("--resume-verified-portal",action="store_true")
    args=parser.parse_args()
    panel=CPanel(args.config)
    if panel.base!=APP+":2083" or panel.config.get("username")!="sxndfomx":
        raise RuntimeError("wrong_academixy_hosting_account")
    run=ROOT/"storage/deployments"/("guymhan-"+datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"))
    run.mkdir()
    result={"status":"STARTED","auth_files":[],"portal_uploaded":False,"auth_front_controller_restored":False}
    portal=(ROOT/"api/platform/guymhan.php").read_bytes()
    public_directory=HOST+"/guymhan"
    ftp=None
    try:
        ftp,_,root=connect()
        originals={path:read_remote(ftp,root+"/"+path) for path in PINS}
        if {path:sha(data) for path,data in originals.items()}!=PINS or any(
            name.startswith("013_") for name in names(ftp,root+"/database/migrations")
        ):
            raise RuntimeError("central_live_baseline_changed")
        candidates=auth_candidates(originals)
        for path,data in originals.items():
            (run/(path.replace("/","--")+".rollback")).write_bytes(data)
        for path,data in {**candidates,"academixy-portal.php":portal}.items():
            file=run/path.replace("/","--")
            file.write_bytes(data)
            subprocess.run(["php","-l",str(file)],capture_output=True,check=True)
        if not args.resume_verified_portal:
            if any(row.get("file")=="guymhan" for row in panel.listing(HOST)):
                raise RuntimeError("guymhan_directory_already_exists")
            panel.mkdir(HOST,"guymhan",permissions="0755")
            panel.upload_new(public_directory,"index.php",portal,overwrite=False)
        value=panel.call("Fileman","get_file_content",{"dir":public_directory,"file":"index.php"})["content"].encode()
        if args.resume_verified_portal:
            evidence=ROOT/"storage/deployments/qr-hosted-lifecycle-0bcebec2134f9f38"
            proof=json.loads((evidence/"lifecycle.json").read_text())
            finished=json.loads((evidence/"result.json").read_text())
            if (proof!={"status":"GUYMHAN_SOURCE_HASH_READ","sha256":sha(portal)}
                or finished.get("cleanup")!="verified" or sha(value)!="6632cb52770d62412ca68865c3f6453ac431120aed44dacaf5c96544ebb4673b"):
                raise RuntimeError("portal_server_hash_proof_unverified")
        elif value!=portal:
            raise RuntimeError("portal_bytes_not_verified")
        result["portal_uploaded"]=True
        status,body,_=public_request(PORTAL)
        if status!=401 or b"Platform administrator sign-in" not in body:
            raise RuntimeError("new_portal_does_not_deny_anonymous_users")
        for path,data in candidates.items():
            if read_remote(ftp,root+"/"+path)!=originals[path]:
                raise RuntimeError("central_source_drift")
            write_remote(ftp,root+"/"+path,data)
            result["auth_files"].append(path)
        path="/internal/academixy-admin-client-"+secrets.token_hex(10)
        proof=secrets.token_urlsafe(48)
        installer=provision_branch(originals["index.php"],path,proof)
        if read_remote(ftp,root+"/index.php")!=originals["index.php"]:
            raise RuntimeError("central_front_controller_drift")
        try:
            write_remote(ftp,root+"/index.php",installer)
            status,body,_=public_request(ISSUER+path,method="POST",headers={"X-IEOSUIA-Release-Admission":proof})
            result["registration_http"]=status
            if status!=200 or json.loads(body)!={"status":"ADMIN_CLIENT_REGISTERED"}:
                raise RuntimeError("client_registration_failed")
        finally:
            if read_remote(ftp,root+"/index.php")==installer:
                write_remote(ftp,root+"/index.php",originals["index.php"])
            result["auth_front_controller_restored"]=read_remote(ftp,root+"/index.php")==originals["index.php"]
        if not result["auth_front_controller_restored"]:
            raise RuntimeError("temporary_registration_branch_not_reconciled")
        write_remote(ftp,root+"/"+MIGRATION,(AUTH/"apps/auth"/MIGRATION).read_bytes())
        check_live()
        result.update(status="DEPLOYED_AND_PUBLIC_GATES_VERIFIED", portal_sha=sha(portal),
                      auth_hashes={path:sha(data) for path,data in candidates.items()})
    except Exception as error:
        result.update(status="STOPPED_RECONCILE",error_type=type(error).__name__)
        if isinstance(error,RuntimeError):
            result["stage_error"]=str(error)
    finally:
        if ftp:
            ftp.close()
        (run/"receipt.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
        print(json.dumps({"evidence":str(run),**result}))
    return 0 if result["status"]=="DEPLOYED_AND_PUBLIC_GATES_VERIFIED" else 1


if __name__=="__main__":
    raise SystemExit(main())
