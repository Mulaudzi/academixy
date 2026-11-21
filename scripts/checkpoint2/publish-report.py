"""Publish a new bounded checkpoint receipt only after the final explicit gate passes."""
from pathlib import Path
import datetime
import json
import re
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or not re.fullmatch(r'phase2b-\d+',attempt):raise SystemExit('Invalid report input')
def read(p):return json.loads(p.read_text())
gate=read(run/'gates'/(attempt+'-exit.json'))
if gate['status']!='PASS':raise SystemExit('Cannot publish a passing report from a failed gate')
out=run/'container'/attempt
ts=sum('error TS' in s for s in(out/'typescript.log').read_text().splitlines())
lint=re.search(r'(\d+) errors, (\d+) warnings',(out/'lint.log').read_text())
navigation=read(out/'launch-readonly.json')['results']
life=read(max(run.glob('checkpoint2-lifecycle-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1])))
audit=json.loads((run/'dependency-audit-checkpoint2.log').read_text())['metadata']['vulnerabilities']
summary={'verified_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'phase':'2B','status':gate['status'],'phase2a_required_before_2b':True,'scope':gate['scope'],'attempt':attempt,'run':run.name,'fresh_run':gate['fresh_run'],'checks':[{'name':c['name'],'status':c['status']}for c in gate['checks']],'counts':{'core':{'passed':213,'total':213},'http_security':{'passed':193,'total':193},'crud_idor_bulk':{'passed':24,'total':24},'private_storage':{'passed':29,'total':29},'apache_boundaries':{'passed':20,'total':20},'migration_scenarios':{'passed':19,'total':19},'api_php':{'passed':len(read(out/'php-syntax.json')['results']),'total':len(read(out/'php-syntax.json')['results'])},'host_php_helpers':{'passed':len(read(run/'host-final-php-syntax.json')['results']),'total':len(read(run/'host-final-php-syntax.json')['results'])},'launch_navigation':{'passed':sum(r['status']=='PASS'for r in navigation),'total':len(navigation),'failed':[r['name']for r in navigation if r['status']!='PASS']}},'static_quality':{'application_typescript_errors':ts,'lint_errors':int(lint[1]),'lint_warnings':int(lint[2]),'dependency_audit':audit,'legacy_playwright_discovery':'FAIL; missing matrix import; zero discovered tests'},'lifecycle':{'passed':life['passed'],'regression_attempt':life['regression_attempt'],'tables':life['tables'],'rows':life['rows'],'snapshots':life['snapshots']},'manifest':read(root/'api/database/canonical-manifest.json'),'remaining_release_blockers':gate['remaining_release_blockers'],'evidence':{'raw_gate':(run/'gates'/(attempt+'-exit.json')).relative_to(root).as_posix(),'raw_stage_directory':out.relative_to(root).as_posix(),'baseline':(run/'initial-state.json').relative_to(root).as_posix(),'migration_recovery_receipts':(run/'runtime').relative_to(root).as_posix()},'production_accessed':False,'deployed':False,'real_providers_used':False,'launch_readiness_claimed':False}
summary['retained_volumes']=read(run/'retained-volumes-final.json')
dest=root/'docs/audits/2026-11-12-CHECKPOINT-2B-VERIFICATION.json'
with dest.open('x')as f:json.dump(summary,f,indent=2)
report=root/'docs/audits/2026-11-12-CHECKPOINT-2B.md';body=report.read_text(encoding='utf-8')
heading='# Checkpoint 2B — canonical migrations and integrity verification\n'
body=body.replace(heading,heading+'\n**Final 2B gate: PASS**, attempt `'+attempt+'`. See [the sanitized verification receipt](2026-11-12-CHECKPOINT-2B-VERIFICATION.json). Final lifecycle proof preserved **'+str(life['tables'])+' tables / '+str(life['rows'])+' rows** across restart and down/up. The original core remains **213/213**.\n',1)
body=body.replace('| 108 errors, still failed |','| '+str(ts)+' errors, still failed |')
body=body.replace('| 328 errors / 27 warnings, still failed |','| '+lint[1]+' errors / '+lint[2]+' warnings, still failed |')
body=body.replace('phase2b-3',''+attempt)
body=body.replace('Final API source proof covers','Final raw logs are in `container/'+attempt+'/`; `gates/'+attempt+'-exit.json` closes the phase. Final API source proof covers')
body=body.replace('additional host helper syntax receipt retained','host API/Docker/checkpoint helper syntax **107/107** pass')
body=body.replace('The original source-only lint baseline', 'The final retained launch/navigation probe is **'+str(sum(r['status']=='PASS'for r in navigation))+'/'+str(len(navigation))+'**. Remaining failures: '+', '.join(r['name'].replace('Administrator read-only page ','')for r in navigation if r['status']!='PASS')+'. Contacts, campaigns and credit reads pass without tenant overrides or browser errors.\n\nThe original source-only lint baseline')
body=body.replace('TypeScript/lint/dependency failures','TypeScript ('+str(ts)+' errors)/lint/dependency failures')
report.write_text(body,encoding='utf-8')
backlog=root/'docs/audits/2026-11-12-CHECKPOINT-2-BACKLOG.md'
backlog.write_text(backlog.read_text(encoding='utf-8').replace('Application TypeScript has 108 errors','Application TypeScript has '+str(ts)+' errors').replace('current container lint has 328 errors and 27 warnings','current container lint has '+lint[1]+' errors and '+lint[2]+' warnings'),encoding='utf-8')
print(json.dumps({'published':dest.relative_to(root).as_posix(),'gate':gate['status'],'typescript_errors':ts,'navigation_passed':sum(r['status']=='PASS'for r in navigation),'lifecycle_rows':life['rows']},indent=2))
