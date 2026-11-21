"""Per-action evidence ledger. Source resolution never becomes a runtime pass by itself."""
from pathlib import Path
from collections import Counter,defaultdict
import hashlib,json,re,sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];source=Path(sys.argv[3]).resolve()
if run.parent!=root/'storage/checkpoints' or source.parent!=run or not re.fullmatch(r'phase3a-\d+',attempt):raise SystemExit('Invalid coverage scope')
def read(p):return json.loads(p.read_text(encoding='utf-8'))
ui=read(source/'ui-source-inventory.json');backend=read(source/'backend-source-inventory.json');actions=read(source/'ui-api-action-map.json')['actions'];out=run/'container'/attempt
pw=read(out/'playwright-results.json');browser_pass=pw.get('stats',{}).get('unexpected',1)==0 and pw.get('stats',{}).get('expected',0)==108
core=read(out/'core-forms.json')['results'];form_pass=all(r['status']=='PASS'for r in core)
for r in core:r['name']=r.get('name',r.get('route','')+' '+r.get('flow',''))
index=defaultdict(list)
for m in ui['modules']:
    for a in m['ui_actions']:index[(m['file'],a['line'],a['event'])].append(a)
occurrences=Counter()
service={'getUploadedFiles':('GET','/uploads/user','uploads.view'),'uploadPrivateFile':('POST','/uploads/file','uploads.create'),'deleteUploadedFile':('DELETE','/uploads/{id}','uploads.delete'),'downloadUploadedFile':('GET','/uploads/download/{id}','uploads.view')}
policy=backend['permission_matrix'];census=[]
for action in actions:
    item=dict(action);key=(item['file'],item['line'],item['event']);occurrences[key]+=1;raw=index[key].pop(0)if index[key]else{};text=raw.get('handler',item.get('handler',''));helpers=raw.get('called_helpers',[])
    item['source_occurrence']=occurrences[key]
    dispatch=list(item.get('dispatch',[]))
    for call in raw.get('api_calls',[]):
        if call['client_method']in service:
            method,path,permission=service[call['client_method']]
            if not any(d.get('method')==method and d.get('url_pattern')==path for d in dispatch):dispatch.append({'client':call['client_method'],'method':method,'url_pattern':path,'permission':permission,'roles':policy.get(permission,[]),'resolution':'Known authenticated SDK method; source plus exact HTTP/PW contract'})
    if item['file'].endswith('/Login.tsx')and item['event']=='onSubmit':dispatch.append({'method':'POST','url_pattern':'/auth/login','permission':'public authentication','roles':['ANONYMOUS'],'resolution':'AuthContext -> authenticated API client; real browser login evidence'})
    item['dispatch']=dispatch
    combined=' '.join([text,*helpers,*[str(d.get('url_pattern',''))for d in dispatch]])
    methods={d.get('method')for d in dispatch};provider=bool(re.search(r'purchase|sendCampaign|sendMessage|runPayroll|handleRecordPayment|handleRefund',combined,re.I))
    if provider:category='external_provider_or_excluded_financial_operation'
    elif any(d.get('method')not in ['GET',None]for d in dispatch):category='persisted_mutation_contract'
    elif dispatch:category='read_filter_or_download'
    elif re.search(r'navigate|window.open|window.location|href|goTo',combined,re.I):category='navigation'
    elif re.search(r'^(?:onDrag|onChange)|set[A-Z]|onClose|onCancel|toggle|preventDefault',item['event']+' '+combined):category='ui_only_state'
    else:category='unresolved_shared_or_dynamic_action'
    item['category']=category;item['status']='OPEN';item['runtime_evidence']=[]
    item['availability']='Source-visible action; actual enabling conditions and uncovered roles remain OPEN'
    if any(re.search(r'^/credits/(?:purchase|deduct)',str(d.get('url_pattern','')))for d in dispatch):
        item['category']='disabled_or_unsupported_operation';item['availability']='Browser settlement/deduction is deliberately unsupported and denied by backend policy; the UI is not accepted as a purchase flow'
        item['explicit_backend_policy']={'anonymous':401,'authenticated_browser_roles':403,'settlement_authority_activated':False}
    roles=set(item.get('frontend_roles',[]))
    for d in dispatch:
        roles.update(str(r).lower()for r in d.get('roles',[]))
        for route in d.get('routes',[]):
            for allowed in route.get('permissions',{}).values():roles.update(str(r).lower()for r in allowed)
    if 'master'in roles:roles.add('owner')
    item['applicable_roles']=sorted(roles)or['UNRESOLVED; page authority and callback context require verification']
    item['tenant_policy']='Server-selected active school and live membership; resource-specific CoreScope relationships still apply'
    item['expected_api_behavior']='No persistence inferred for UI state/navigation; enabled mutations require HTTP success and database readback. Anonymous 401, forbidden 403, hidden foreign record 404 as applicable. Unresolved success contracts stay open.'
    file=item['file'].lower();event=item['event'];handler=item.get('handler','')
    if browser_pass and file.endswith('/addusermodal.tsx')and event=='onSubmit':item['status']='VERIFIED_ADMIN_UI_AND_PERSISTENCE';item['runtime_evidence']=['CRUD Operations Verification / Chromium, Firefox, WebKit / real users row after reload']
    if browser_pass and file.endswith('/login.tsx')and event=='onSubmit':item['status']='VERIFIED_SYNTHETIC_LOGIN';item['runtime_evidence']=['Complete Matrix Test Execution; CRUD; Interactive; Error Handling / all three engines']
    if browser_pass and file.endswith('/communications/fileupload.tsx')and handler in ['handleUpload','handleFileSelect']:
        item['status']='VERIFIED_ADMIN_UI_AND_PERSISTENCE'if handler=='handleUpload'else'VERIFIED_UI_STATE';item['runtime_evidence']=['Interactive Elements Verification / all three engines / upload, reload and MariaDB readback']
    if browser_pass and file.endswith('/communications/fileupload.tsx')and any(name in text for name in ['downloadFile','deleteFile']):item['status']='VERIFIED_ADMIN_UI_AND_PERSISTENCE';item['runtime_evidence']=['Interactive Elements Verification / all three engines / exact bytes or deleted_at readback']
    if form_pass and event in ['ResourcePage create','ResourcePage edit/save']:
        entity=Path(item['file']).stem.lower()
        if any(entity in r['name'].lower()and r['status']=='PASS'for r in core):item['status']='VERIFIED_CORE_ADMIN_INSTANCE';item['runtime_evidence']=[r['name']for r in core if entity in r['name'].lower()and r['status']=='PASS'];item['role_coverage_limit']='Admin synthetic journey only; other listed roles remain unverified for this UI action'
    if provider:item['status']='OPEN_EXCLUDED_BUSINESS_ACCEPTANCE';item['runtime_evidence']=[]
    item['action_id']=hashlib.sha256((item['file']+':'+str(item['line'])+':'+event+':'+str(item['source_occurrence'])+':'+text).encode()).hexdigest()[:16]
    census.append(item)
summary={'evidence_attempt':attempt,'evidence_directory':out.relative_to(root).as_posix(),'mounted_routes':len(ui['routes']),'page_modules':sum(m['file'].startswith('src/pages/')for m in ui['modules']),'backend_bindings':len(backend['routes']),'source_jsx_events':sum(len(m['ui_actions'])for m in ui['modules']),'expanded_action_entries':len(census),'categories':dict(Counter(a['category']for a in census)),'status_counts':dict(Counter(a['status']for a in census)),'scope':'Per-action source/contract ledger. Verified labels apply only to named actors and assertions; all other actions remain OPEN. Backend room API acceptance is reported separately.'}
target=root/'docs/audits/2026-11-12-CHECKPOINT-3A-ACTION-COVERAGE.json'
mode='w'if'--refine'in sys.argv else'x'
with target.open(mode,encoding='utf-8')as f:json.dump({'summary':summary,'actions':census},f,indent=2)
with(run/'action-coverage-summary.json').open(mode)as f:json.dump(summary,f,indent=2)
print(json.dumps(summary,indent=2))
