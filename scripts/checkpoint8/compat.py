"""Wait for this batch's independent frozen lanes, then run unchanged CP7 and new CP8 rehearsals."""
from pathlib import Path
import json,re,sys,subprocess,time
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
meta={kind:json.loads((run/(kind+'-provenance.json')).read_text())for kind in ['legacy7','baseline9']}
while True:
 statuses={kind:json.loads((Path(row['run'])/'checkpoint6-regression-1.json').read_text())['status']for kind,row in meta.items()}
 if any(status=='FAILED'for status in statuses.values()):raise SystemExit('Frozen regression failed; preserve and investigate')
 if all(status=='PASS'for status in statuses.values()):break
 time.sleep(5)
seven=meta['legacy7'];nine=meta['baseline9'];source=Path(nine['source']);target=Path(nine['run'])
with(target/'legacy-provenance.json').open('x')as f:json.dump({'source_root':seven['source'],'run_root':seven['run']},f,indent=2)
stages=[]
for command,cwd in [([sys.executable,'scripts/checkpoint7/upgrade.py',str(target)],source),([sys.executable,'scripts/checkpoint7/upgrade.py',str(target),'cli'],source),([sys.executable,'scripts/checkpoint8/upgrade.py',str(run)],root),([sys.executable,'scripts/checkpoint8/restart.py',str(run),'legacy7'],root)]:
 r=subprocess.run(command,cwd=cwd);stages.append({'command':command,'cwd':str(cwd),'exit_code':r.returncode})
 (run/'compatibility-rehearsals.json').write_text(json.dumps({'status':'FAILED'if r.returncode else'RUNNING','stages':stages},indent=2))
 if r.returncode:raise SystemExit(r.returncode)
(run/'compatibility-rehearsals.json').write_text(json.dumps({'status':'PASS','stages':stages},indent=2))
