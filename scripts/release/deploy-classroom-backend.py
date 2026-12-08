"""Back up, migrate and publish the hash-pinned Academixy classroom backend."""
import hashlib
import json
from pathlib import Path
import re
import runpy
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from cpanel_deployment import CPanel

PRIVATE = "/home/sxndfomx/academixy-private-config"
WEB = "/home/sxndfomx/public_html"
VERSION = "20261130_learning_classrooms"
ORIGIN = "https://academixy.com"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    fixture = ROOT / "storage/local/learning-system-artifacts/live-classroom-preflight"
    pins = json.loads((fixture / "report.json").read_bytes())
    panel = CPanel("C:/IEOSUIA/GitHub/academixy/config/cpanel.local.json")
    if (panel.base, panel.config["username"]) != (ORIGIN + ":2083", "sxndfomx"):
        raise RuntimeError("Wrong hosting target")

    def read(root, path):
        folder, name = path.rsplit("/", 1) if "/" in path else ("", path)
        return panel.call("Fileman", "get_file_content", {
            "dir": root + ("/" + folder if folder else ""), "file": name,
        })["content"].encode()

    def upload(root, path, data, overwrite=False):
        folder, name = path.rsplit("/", 1) if "/" in path else ("", path)
        panel.upload_new(root + ("/" + folder if folder else ""), name, data, overwrite=overwrite)
        if read(root, path) != data:
            raise RuntimeError("Unexpected cPanel readback for " + path)

    def probe(path, method="GET"):
        request = Request(ORIGIN+path, method=method, data=b"{}" if method=="POST" else None,
                          headers={"Content-Type":"application/json", "Cache-Control":"no-cache"})
        try:
            result = panel.opener.open(request, timeout=15)
        except HTTPError as error:
            result = error
        with result:
            return result.status, json.loads(result.read(65536))

    routes_path = "api/routes/api.php"
    manifest_path = "api/database/canonical-manifest.json"
    replaced = {path:read(WEB,path) for path in (routes_path,manifest_path)}
    release = {routes_path:(fixture/"api.php").read_bytes(), manifest_path:(fixture/"canonical-manifest.json").read_bytes()}
    for path, key in ((routes_path,"routes"),(manifest_path,"manifest")):
        if sha(replaced[path].replace(b"\r\n",b"\n")) != pins["baseline_"+key+"_sha256"]:
            raise RuntimeError("Live release drift: "+path)
        if sha(release[path]) != pins["candidate_"+key+"_sha256"]:
            raise RuntimeError("Candidate drift: "+path)
    manifest = json.loads(release[manifest_path])
    old = {entry["version"]:entry["sha256"] for entry in json.loads(replaced[manifest_path])["migrations"]}
    entry = manifest["migrations"][-1]
    migration_path = "api/database/" + entry["file"]
    migration = (ROOT/migration_path).read_bytes()
    if entry["version"] != VERSION or sha(migration) != entry["sha256"] or len(old)!=30:
        raise RuntimeError("Wrong migration")
    for path in (migration_path,"api/services/AcademixyJaas.php","api/services/ClassLearningAccess.php",
                 "api/services/LearningPdf.php","api/services/LearningAssessmentDraft.php","api/controllers/ClassroomController.php"):
        data = (ROOT/path).read_bytes().replace(b"\r\n",b"\n")
        if path == migration_path and data != migration:
            raise RuntimeError("Migration byte normalization would change hash")
        release[path]=data
    for path in release.keys()-replaced.keys():
        folder,name=path.rsplit("/",1)
        if any(row.get("file")==name for row in panel.listing(WEB+"/"+folder)):
            raise RuntimeError("Already published: "+path)
    env = read(PRIVATE,"api.env")
    required = [b"ACADEMIXY_JAAS_PILOT_ENABLED=false",b"ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED=false"]
    if not all(re.search(rb"(?m)^"+re.escape(line)+rb"\r?$",env) for line in required):
        raise RuntimeError("Pilot must remain switched off during publication")
    database=re.findall(rb"(?m)^DB_NAME=([A-Za-z0-9_]+)\r?$",env)
    if len(database)!=1: raise RuntimeError("Cannot verify target database")
    if probe("/api/ping")[0]!=200 or probe("/api/learning/classrooms")[0]!=404:
        raise RuntimeError("Unexpected live routes")

    tag="classroom-release-"+uuid4().hex[:16]
    receipt_name=tag+".json"
    local=fixture/tag
    local.mkdir()
    private_backup=PRIVATE+"/"+tag+"-rollback"
    panel.mkdir(PRIVATE,tag+"-rollback",permissions="0700")
    for path, data in replaced.items():
        upload(private_backup,path.replace("/","_"),data)
        panel.chmod("academixy-private-config/"+tag+"-rollback/"+path.replace("/","_"),"0600")

    # Reuse the existing production backup operator's bound DB, dump and readback.
    source=(ROOT/"scripts/release/academixy-qr-hosted-backup.php").read_text()
    source=source[:source.index("    $summary = ")]
    source=source.replace("!== 23","!== 30").replace("qr-production-backup-","classroom-production-backup-")
    extra=r"""
    require $api.'/database/CanonicalMigrator.php';
    $expected=json_decode('EXPECTED_LEDGER',true,512,JSON_THROW_ON_ERROR);
    $version='VERSION_PIN';
    $pin='MIGRATION_PIN';
    $stage='classroom_ledger';
    $lock='academixy-prod-canonical-migration';
    $q=$db->prepare('SELECT GET_LOCK(?,0)');$q->execute([$lock]);
    if ((int)$q->fetchColumn()!==1) throw new RuntimeException();
    $actual=$db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
    $runs=$db->query("SELECT version,sha256 FROM canonical_migration_runs WHERE status='APPLIED'")->fetchAll(PDO::FETCH_KEY_PAIR);
    if ($actual!=$expected || $runs!=$expected || (int)$db->query('SELECT COUNT(*) FROM canonical_migration_runs')->fetchColumn()!==count($expected)
        || getenv('ACADEMIXY_JAAS_PILOT_ENABLED')!=='false' || getenv('ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED')!=='false') throw new RuntimeException();
    $last=$db->prepare('SELECT schema_fingerprint FROM canonical_migration_runs WHERE version=?');
    $last->execute([array_key_last($expected)]);
    if (!hash_equals((string)$last->fetchColumn(),CanonicalMigrator::fingerprint($db))) throw new RuntimeException();
    $file=$api.'/database/migrations/'.$version.'.php';
    if (realpath($file)!==$file || hash_file('sha256',$file)!==$pin) throw new RuntimeException();
    $stage='classroom_ddl';
    $db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status) VALUES(?,?,'STARTED')")->execute([$version,$pin]);
    (require $file)($db);
    foreach (['live_classrooms','live_classroom_admissions','live_classroom_presence','class_learning_resources','assignment_submission_documents','school_learning_ai_budget'] as $table) {
        $db->query('SELECT 1 FROM '.$table.' LIMIT 0');
    }
    $db->query('SELECT rubric FROM assignments LIMIT 0');
    $db->beginTransaction();
    $db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version,$pin]);
    $db->prepare("UPDATE canonical_migration_runs SET status='APPLIED',step_count=1,finished_at=NOW(),schema_fingerprint=? WHERE version=? AND sha256=?")
       ->execute([CanonicalMigrator::fingerprint($db),$version,$pin]);
    $db->commit();
    echo json_encode(['status'=>'CLASSROOM_SCHEMA_VERIFIED','backup_dir'=>basename($directory),'backup_sha256'=>$hash,'migration_sha256'=>$pin]).PHP_EOL;
} catch(Throwable $failure) {
    if(isset($db)&&$db->inTransaction()) $db->rollBack();
    echo json_encode(['status'=>'STOPPED','stage'=>$stage,'type'=>get_class($failure)]).PHP_EOL;
    exit(1);
}
"""
    source+=extra.replace("EXPECTED_LEDGER",json.dumps(old,separators=(",",":"))).replace("VERSION_PIN",VERSION).replace("MIGRATION_PIN",entry["sha256"])
    (local/"operator.php").write_bytes(source.encode())
    subprocess.run(["php","-l",str(local/"operator.php")],check=True,capture_output=True)
    for path in release.keys()-replaced.keys():
        upload(WEB,path,release[path])
    upload(PRIVATE,tag+".php",source.encode())
    panel.chmod("academixy-private-config/"+tag+".php","0600")
    ops=runpy.run_path(str(ROOT/"scripts/release/run-qr-hosted-preflight.py"))
    cron,jobs,signature=(ops[n] for n in ("cron","jobs","signature"))
    prior=jobs(panel)
    deadline=int(time.time())+180
    runner=(
        f'for php in /opt/cpanel/ea-php83/root/usr/bin/php /opt/cpanel/ea-php82/root/usr/bin/php /opt/cpanel/ea-php84/root/usr/bin/php /usr/local/bin/php /usr/bin/php; do '
        f'[ -x "$php" ] && {{ "$php" {PRIVATE}/{tag}.php {sha(database[0])}; exit; }}; done'
    )
    command=(f'(umask 077; cd {PRIVATE} && [ "$(date +\\%s)" -lt {deadline} ] && mkdir {tag}.once'
             f' && {{ ({runner}) > {receipt_name}.partial 2>&1; mv {receipt_name}.partial {receipt_name}; }}) >/dev/null 2>&1')
    (local/"intent.json").write_text(json.dumps({"tag":tag,"candidate":{p:sha(b) for p,b in release.items()}},indent=2))
    print("Private production snapshot and classroom migration started",flush=True)
    response=None
    try:
        cron(panel,"add_line",command=command,minute="*",hour="*",day="*",month="*",weekday="*")
        while time.time()<deadline:
            if any(item.get("file")==receipt_name for item in panel.listing(PRIVATE)):
                lines=read(PRIVATE,receipt_name).decode().strip().splitlines()
                response=json.loads(lines[-1])
                break
            time.sleep(5)
    finally:
        found=[row for row in jobs(panel) if row.get("command")==command]
        if len(found)==1: cron(panel,"remove_line",line=int(found[0]["count"]))
        if signature(jobs(panel))!=signature(prior): raise RuntimeError("Unrelated cron setup changed")
    (local/"schema-receipt.json").write_text(json.dumps(response,indent=2))
    if not response or response.get("status")!="CLASSROOM_SCHEMA_VERIFIED" or response.get("migration_sha256")!=entry["sha256"]:
        raise RuntimeError("Migration did not verify: "+str(response))
    if read(WEB,manifest_path)!=replaced[manifest_path]: raise RuntimeError("Concurrent manifest change")
    upload(WEB,manifest_path,release[manifest_path],True)
    if read(WEB,routes_path)!=replaced[routes_path]: raise RuntimeError("Concurrent routing change")
    try:
        upload(WEB,routes_path,release[routes_path],True)
        results={"ping":probe("/api/ping")[0],"classrooms":probe("/api/learning/classrooms")[0],
                 "webhook":probe("/api/learning/jaas-events","POST")[0]}
        if results!={"ping":200,"classrooms":401,"webhook":401}:
            raise RuntimeError("Unexpected live smoke response: "+str(results))
    except Exception:
        if read(WEB,routes_path)==release[routes_path]: upload(WEB,routes_path,replaced[routes_path],True)
        raise
    (local/"publish-receipt.json").write_text(json.dumps(results,indent=2))
    print(json.dumps({"backend":"published_disabled","smoke":results,"receipt":str(local)}),flush=True)


if __name__=="__main__":
    main()
