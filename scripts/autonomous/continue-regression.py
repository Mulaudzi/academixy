"""One exact failed-setup continuation. Original failed chains remain failed receipts."""
from pathlib import Path
import hashlib,json,re,subprocess,sys,datetime
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid isolated run')
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
rows=read(run/'container/phase3c-1/lifecycle-results.json')['results'];failed=[r for r in rows if r['status']!='PASS']
if len(rows)!=9 or len(failed)!=1 or failed[0]['name']!='Logout during login cannot restore a late token' or 'Timeout' not in failed[0]['message']:raise SystemExit('This continuation admits only the diagnosed loading/setup failure')
proof=read(run/'before-lifecycle-test-repair-runtime-proof.json');assert proof['status']=='PASS'
protected={p:h for p,h in proof['current_source_sha256'].items()if p.startswith(('api/','src/','public/','tests/','docker/','scripts/local/','scripts/checkpoint/','scripts/checkpoint2/','scripts/checkpoint4/','scripts/checkpoint5/','scripts/checkpoint6/','scripts/checkpoint7/','scripts/checkpoint8/'))or p in ['package.json','package-lock.json','vite.config.ts','playwright.config.ts','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json']}
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in protected.items()),'Application or prior regressions changed; fresh run required'
assert hashlib.sha256((ROOT/'scripts/checkpoint3c/lifecycle.mjs').read_bytes()).hexdigest()=='1714ce8717e032bc5f94fa8d9765f54978399c9a96623414ea0bc042de8e6f45'
prefix=read(run/'container/phase3a-1/run-phase3a.json');assert all(x['exit_code']==0 for x in prefix['results'])
assert read(run/'docker-migration-tests-1.json')['exit_code']==0 and read(run/'docker-storage-1.json')['exit_code']==0 and read(run/'docker-inspect-1.json')['exit_code']==0
assert not (run/'runtime/workflow5-fixtures.json').exists(),'One-shot remaining fixtures already exist; inspect a numbered continuation instead'
label='test-setup-continuation-1';dest=run/(label+'.json')
record={'status':'RUNNING','scope':'Unchanged eight-file application, exact already-passing prefix plus corrected original nine lifecycle checks and every remaining preserved regression. Original FAILED chains retained. No release acceptance.','prefix':'container/phase3a-1/run-phase3a.json','failed_original':'container/phase3c-1/lifecycle-results.json','source_proof':'before-lifecycle-test-repair-runtime-proof.json','protected_inputs_sha256':protected,'stages':[]}
with dest.open('x',encoding='utf8')as f:json.dump(record,f,indent=2)
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify']
commands=[compose+['build','tests'],[sys.executable,'scripts/checkpoint/run.py',str(run),'phase3c']]
commands += [[sys.executable,'scripts/autonomous/run.py',str(run),a]for a in ['avatar-api','avatar-browser']]
commands += [[sys.executable,'scripts/checkpoint3c/supplemental.py',str(run),'archive'],[sys.executable,'scripts/checkpoint4/photo-failure.py',str(run)],[sys.executable,'scripts/checkpoint4/capture-guards.py',str(run)],[sys.executable,'scripts/checkpoint3c/supplemental.py',str(run),'readiness-contract-1']]
commands += [[sys.executable,'scripts/checkpoint4/run.py',str(run),a]for a in ['resources','browser']]
commands += [[sys.executable,'scripts/checkpoint5/run.py',str(run),a]for a in ['fixtures','api','modals','browser']]
commands += [[sys.executable,'scripts/checkpoint6/run.py',str(run),a]for a in ['fixtures','api','integrity','browser']]
commands += [[sys.executable,'scripts/checkpoint8/run.py',str(run),a]for a in ['fixtures','api','sql','browser']]
for n,command in enumerate(commands,1):
 code=capture(run,label+'-'+str(n),command);record['stages'].append({'command':command,'exit_code':code});record['status']='FAILED'if code else'RUNNING';record['updated_at']=datetime.datetime.now(datetime.timezone.utc).isoformat();dest.write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')
 if code:raise SystemExit(code)
record['status']='PASS';dest.write_text(json.dumps(record,indent=2)+'\n',encoding='utf8');print('Every preserved remaining gate passed; original failed setup receipt retained')
