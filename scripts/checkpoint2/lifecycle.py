"""Non-destructive restart/rejoin proof against an already verified synthetic checkpoint."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint path')
numbers=[int(p.stem.rsplit('-',1)[1])for p in run.glob('checkpoint2-lifecycle-*.json')if p.stem.rsplit('-',1)[1].isdigit()]
attempt=max(numbers,default=0)+1
target=run/('checkpoint2-lifecycle-'+str(attempt)+'.json')
status=json.loads((run/'orchestration-2b-successor.json').read_text())
if status['status']!='AWAITING_EXPLICIT_2B_EXIT_GATE':raise SystemExit('Wait for regression orchestration to finish')
regression_attempt=sys.argv[2]if len(sys.argv)>2 else'phase2b-2'
if not re.fullmatch(r'phase2b-\d+',regression_attempt):raise SystemExit('Invalid regression attempt')
regression=json.loads((run/'container'/regression_attempt/'run-phase2b.json').read_text())
required={'core-runner','phase2b-security','phase2b-crud','apache-boundaries'}
if any(r['exit_code']!=0 for r in regression['results'] if r['name'] in required):raise SystemExit('Scoped regression failed')
project='academixy-checkpoint-'+run.name.lower()
script=r'''require '/opt/academixy/api/config/db.php';$db=getDB();if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint')throw new RuntimeException('Wrong database');$map=[];foreach($db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $t){$rows=[];foreach($db->query("SELECT * FROM `$t`")->fetchAll(PDO::FETCH_ASSOC) as $r)$rows[]=json_encode($r,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);sort($rows,SORT_STRING);$map[$t]=['rows'=>count($rows),'sha256'=>hash('sha256',implode("\n",$rows))];}echo json_encode(['tables'=>$map,'migrations'=>$db->query('SELECT version,sha256 FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_ASSOC)]);'''
snapshots=[];commands=[]
def snapshot(label):
    args=['docker','exec',project+'-web-1','php','-r',script]
    r=subprocess.run(args,cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
    if r.returncode:raise RuntimeError('Snapshot failed')
    data=json.loads(r.stdout[r.stdout.index('{'):]);data['label']=label
    with(run/('lifecycle-'+str(attempt)+'-'+label+'.json')).open('x')as f:json.dump(data,f,indent=2)
    snapshots.append(data)
def action(name):
    args=[sys.executable,'scripts/checkpoint/run.py',str(run),name]
    r=subprocess.run(args,cwd=root);commands.append({'command':args,'exit_code':r.returncode})
    if r.returncode:raise RuntimeError('Lifecycle action failed: '+name)
passed=False;error=None
try:
    snapshot('before')
    for name in ['restart','retain-check']:action(name)
    snapshot('after-restart')
    for name in ['down','up','retain-check']:action(name)
    snapshot('after-rejoin')
    passed=all(s['tables']==snapshots[0]['tables'] and s['migrations']==snapshots[0]['migrations']for s in snapshots[1:]) and len(snapshots)==3
except Exception as e:error=str(e)
result={'passed':passed,'regression_attempt':regression_attempt,'scope':'Synthetic canonical database; every table row digest and migration checksum unchanged across restart and down/up; no volume deletion','tables':len(snapshots[0]['tables'])if snapshots else 0,'rows':sum(t['rows']for t in snapshots[0]['tables'].values())if snapshots else 0,'snapshots':[s['label']for s in snapshots],'commands':commands,'error':error}
with target.open('x')as f:json.dump(result,f,indent=2)
print(json.dumps(result,indent=2));raise SystemExit(0 if passed else 1)
