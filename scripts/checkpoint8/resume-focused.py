"""Resume only after independently diagnosed undefined ranking-tie expectations."""
from pathlib import Path
import hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
completion=read(max(run.glob('checkpoint8-regression-completion-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1])))
if completion['status']!='PASS'or not completion['runtime_unchanged']:raise SystemExit('Complete unchanged preceding regressions required')
failed=[r for r in read(run/'container/checkpoint8-api-1/results.json')['results']if r['status']!='PASS']
if len(failed)!=1 or failed[0]['name']!='Student and class report code aliases resolve the same scoped numeric history':raise SystemExit('Only the explicitly diagnosed report tie comparison permits this continuation')
diagnostic=read(run/'container/checkpoint8-alias-diagnostic-1/rows.json')
def canonical(rows):return {r['student_id']:{k:v for k,v in r.items()if k!='rank'}for r in rows}
if canonical(diagnostic['code'])!=canonical(diagnostic['numeric']):raise SystemExit('Canonical report rows differ; application investigation required')
for rows in [diagnostic['code'],diagnostic['numeric']]:
 if not all(float(a['average_percentage'])>=float(b['average_percentage'])for a,b in zip(rows,rows[1:])):raise SystemExit('Report numeric ordering differs; investigate')
drift=[p for p,h in completion['runtime_sha256'].items()if hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
if drift:raise SystemExit('Application/runtime changed; new full fresh run required')
if read(run/'checkpoint8-fixtures-1.json')['exit_code']!=0:raise SystemExit('Existing isolated fixture proof required; never reseed')
n=1
while(run/('candidate-focused-completion-'+str(n)+'.json')).exists():n+=1
path=run/('candidate-focused-completion-'+str(n)+'.json');record={'status':'RUNNING','original_failure':'container/checkpoint8-api-1/results.json','diagnostic':'container/checkpoint8-alias-diagnostic-1/rows.json','reason':'Equal-average rank order has no approved policy. Exact canonical student/aggregate values match; assert independent SQL values, descending averages and current positional format while reporting tie policy as blocked. Rerun all 30 API cases and all remaining academic checks.','runtime_unchanged':not drift,'stages':[]}
with path.open('x')as f:json.dump(record,f,indent=2)
commands=[[sys.executable,'scripts/checkpoint/run.py',str(run),'build']]+[[sys.executable,'scripts/checkpoint8/run.py',str(run),action]for action in ['api','sql','browser']]+[[sys.executable,'scripts/checkpoint8/restart.py',str(run),'default'],[sys.executable,'scripts/checkpoint8/proof.py',str(run),'checkpoint8-final-1'],[sys.executable,'scripts/checkpoint3c/asset-proof.py',str(run),'checkpoint8-final-1-assets.json']]
for command in commands:
 r=subprocess.run(command,cwd=root);record['stages'].append({'command':command,'exit_code':r.returncode});record['status']='FAILED'if r.returncode else'RUNNING';path.write_text(json.dumps(record,indent=2),encoding='utf-8')
 if r.returncode:raise SystemExit(r.returncode)
record['status']='PASS';path.write_text(json.dumps(record,indent=2),encoding='utf-8');print('All focused academic checks and exact runtime/restart proofs passed; original failure preserved')
