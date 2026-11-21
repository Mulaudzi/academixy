from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();label=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid checkpoint')
target=run/('orchestration-'+label+'.json')
if target.exists():raise SystemExit('Preserve prior attempt')
actions=['build','up','baseline3']if label=='baseline'else ['build','down','up','preflight3']if label.startswith('diagnose-')else['build','down','up','preflight3','phase3a','storage','migration-tests','inspect','phase3c']
stages=[]
for action in actions:
 command=[sys.executable,'scripts/checkpoint/run.py',str(run),action];r=subprocess.run(command,cwd=root)
 stages.append({'action':action,'command':command,'exit_code':r.returncode});target.write_text(json.dumps({'status':'RUNNING','stages':stages},indent=2))
 if r.returncode and action not in ['baseline3','phase3a']:
  target.write_text(json.dumps({'status':'FAILED','stages':stages},indent=2));raise SystemExit('Required action failed; retain volume and receipts')
target.write_text(json.dumps({'status':'AWAITING_REVIEW','stages':stages},indent=2))
