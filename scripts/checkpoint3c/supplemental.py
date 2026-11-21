"""Scoped extra checks; every command gets an exclusive receipt and preserves the database."""
from pathlib import Path
import re,sys,json,subprocess
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','tests']
if action in ['quality','quality-2','quality-3','quality-4','quality-5']:
 suffix='-'+action.rsplit('-',1)[1] if action!='quality' else ''
 for name,args in [('app',['node','node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.app.json']),('tooling',['node','node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.node.json']),('tests',['node','node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.checkpoint.json']),('lint',['node','node_modules/eslint/bin/eslint.js','.'])]:
  if action=='quality-4' and name not in ['tests','lint']:continue
  if capture(run,'final-container-'+name+suffix,compose+args):raise SystemExit('Final quality failure; preserve receipt')
elif action=='archive':
 raise SystemExit(capture(run,'archive-supplemental',compose+['node','scripts/checkpoint3/archive-extra.mjs']))
elif action in ['browser-diagnose-1','browser-diagnose-2','browser-suite-repeat-1','readiness-contract-1','readiness-contract-2']:
 artifact=run/'container'/action
 artifact.mkdir(exist_ok=False)
 command=compose[:-1]+['-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+action]+compose[-1:]+['node','node_modules/@playwright/test/cli.js','test']
 if action.startswith('browser-diagnose-'):command+=['--project=firefox','--grep','No Critical Console Errors on Login Page','--repeat-each=3']
 if action.startswith('readiness-contract-'):command+=['--config','scripts/checkpoint3c/playwright.config.ts']
 raise SystemExit(capture(run,action,command))
elif action=='retention':
 ids=['20261111T170409Z','20261111T203320Z','20261111T232744Z','20261111T233259Z','20261111T233652Z','20261112T062248Z','20261112T081608Z',run.name];rows=[]
 for identifier in ids:
  cmd=['docker','volume','ls','-q','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]
  r=subprocess.run(cmd,capture_output=True,text=True,encoding='utf-8',errors='replace');rows.append({'checkpoint':identifier,'command':cmd,'volumes':r.stdout.split(),'passed':r.returncode==0 and len(r.stdout.split())==1})
 cmd=['docker','ps','-aq','--filter','label=com.docker.compose.project=academixy-checkpoint-'+run.name.lower()];r=subprocess.run(cmd,capture_output=True,text=True)
 record={'passed':all(row['passed'] for row in rows) and r.returncode==0 and not r.stdout.strip(),'checkpoints':rows,'current_project_containers':r.stdout.split(),'scope':'Only this project containers/network removed; eight retained volumes preserved'}
 with (run/'retained-volumes-final.json').open('x') as f:json.dump(record,f,indent=2)
 print(json.dumps({'passed':record['passed'],'retained':len(rows),'containers':len(record['current_project_containers'])}));raise SystemExit(0 if record['passed'] else 1)
else:raise SystemExit('Unknown action')
