"""Real HTTP/PHP/PDO race and outage recovery checks for the disabled Invoices connector."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPRedirectHandler
import hashlib, json, os, secrets, shutil, socket, subprocess, tempfile, threading, time, uuid, zipfile

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'storage'/'local'/'invoices-integration-20261124'; OUT.mkdir(parents=True,exist_ok=True)
RUN=OUT/('http-races-'+time.strftime('%Y%m%dT%H%M%SZ',time.gmtime())); RUN.mkdir()
SUPPLY=Path(r'C:\Users\venda\OneDrive\Documents\GitHub\invoiceieosuia\.local\staging-activation-20261123\portable-supply-chain.json')
supply=json.loads(SUPPLY.read_text(encoding='utf-8')); BIN=Path(supply['binary_root']); archive=Path(supply['owned_temp_root'])/'mariadb.zip'
if hashlib.sha256(archive.read_bytes()).hexdigest()!=supply['sha256'] or not supply.get('checksum_match'): raise RuntimeError('Portable MariaDB supply-chain proof failed')
with zipfile.ZipFile(archive) as package:
    for name in ['mariadbd.exe','mariadb.exe','mariadb-install-db.exe','mariadb-admin.exe']:
        member=next(item for item in package.namelist() if item.endswith('/bin/'+name))
        if hashlib.sha256(package.read(member)).digest()!=hashlib.sha256((BIN/name).read_bytes()).digest(): raise RuntimeError('Portable MariaDB binary drift')

used_ports=set()
def port():
    while True:
        with socket.socket() as sock: sock.bind(('127.0.0.1',0)); value=sock.getsockname()[1]
        if value not in used_ports:
            used_ports.add(value)
            return value

temp=Path(tempfile.mkdtemp(prefix='academixy-invoice-http-races-'))
db_port,provider_port,api_a_port,api_b_port=port(),port(),port(),port()
password=secrets.token_urlsafe(40); state_key=secrets.token_hex(32); client_secret=secrets.token_hex(32)
database='academixy_local_invhttprace24a'; processes=[]; server=None; log=None; provider=None; exit_code=1
safe_names={'PATH','SYSTEMROOT','WINDIR','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)','COMSPEC','PATHEXT'}
base_env={k:v for k,v in os.environ.items() if k.upper() in safe_names}; base_env['MYSQL_PWD']=password
checks=[]
def check(name,condition,details=None):
    if not condition: raise RuntimeError('FAIL '+name+((': '+json.dumps(details)) if details else ''))
    checks.append({'name':name,'status':'PASS','details':details or {}})
def run(args,stdin=None,env=None,timeout=180):
    completed=subprocess.run(args,input=stdin,capture_output=True,text=True,encoding='utf-8',errors='replace',cwd=ROOT,env=env or base_env,timeout=timeout)
    if completed.returncode: raise RuntimeError((completed.stderr+completed.stdout).replace(password,'[redacted]').replace(client_secret,'[redacted]')[-3000:])
    return completed.stdout
def wait_port(value,label):
    for _ in range(600):
        try:
            with socket.create_connection(('127.0.0.1',value),timeout=.15): return
        except OSError: time.sleep(.05)
    raise RuntimeError(f'{label} did not start on owned loopback port')
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl): return None
opener=build_opener(NoRedirect)
def http(base,path,method='GET',body=None,token=None,headers=None,timeout=20):
    data=None if body is None else json.dumps(body).encode()
    request_headers={'Accept':'application/json',**({'Content-Type':'application/json'} if data else {}),**({'Authorization':'Bearer '+token} if token else {}),**(headers or {})}
    req=Request(base+path,data=data,method=method,headers=request_headers)
    try: response=opener.open(req,timeout=timeout); raw=response.read(); status=response.status; response_headers=dict(response.headers)
    except HTTPError as error: raw=error.read(); status=error.code; response_headers=dict(error.headers)
    try: payload=json.loads(raw or b'{}')
    except Exception: payload={'raw':raw.decode(errors='replace')}
    return status,payload,response_headers

class ProviderState:
    lock=threading.Lock(); profile_seen=threading.Event(); profile_release=threading.Event(); hold_profile=False; outage=False
    starts=[]; calls=[]; token='inv_token_'+('T'*43); connection='22222222-2222-4222-8222-222222222222'
provider_state=ProviderState()
fixture_identity={'iss':'https://auth.ieosuia.test','account_type':'customer','sub':'11111111-1111-4111-8111-111111111111'}
pilot_start_fields={'redirect_uri','state','code_challenge','scopes','external_organization','protocol_version','expected_identity'}
class ProviderHandler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def respond(self,status,payload):
        raw=json.dumps(payload,separators=(',',':')).encode(); self.send_response(status); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def handle_request(self):
        length=int(self.headers.get('Content-Length','0')); raw=self.rfile.read(length) if length else b''
        body=json.loads(raw) if raw else {}; path=self.path.split('?',1)[0]
        with provider_state.lock: provider_state.calls.append({'method':self.command,'path':path,'authorization':self.headers.get('Authorization','').split(' ',1)[0]})
        if self.headers.get('Authorization','') not in {'Basic '+__import__('base64').b64encode(('academixy-http-race:'+client_secret).encode()).decode(),'Bearer '+provider_state.token}: return self.respond(401,{'error':'unauthorized'})
        if path=='/api/external/v1/authorization-requests':
            if set(body)!=pilot_start_fields or type(body.get('protocol_version')) is not int or body['protocol_version']!=3 or body.get('expected_identity')!=fixture_identity:
                return self.respond(400,{'error':'invalid_pilot_identity_binding'})
            request_id=str(uuid.uuid4());
            with provider_state.lock: provider_state.starts.append({'request_id':request_id,'payload':body,'idempotency_key':self.headers.get('Idempotency-Key')})
            return self.respond(200,{'request_id':request_id,'authorization_url':f'http://127.0.0.1:{provider_port}/consent/{request_id}','expires_in':600})
        if path=='/api/external/v1/token': return self.respond(200,{'access_token':provider_state.token,'token_type':'Bearer','expires_in':300,'scope':'invoices.profile.read invoices.documents.read'})
        if path=='/api/external/v1/profile':
            provider_state.profile_seen.set()
            if provider_state.hold_profile and not provider_state.profile_release.wait(15): return self.respond(503,{'error':'gate_timeout'})
            return self.respond(200,{'connection_id':provider_state.connection,'identity':fixture_identity,'external_organization':'school_INVHTTP24001A','company':{'reference':'SYNTHETIC-COMPANY-001','name':'Synthetic Company','currency':'ZAR'},'expires_epoch':int(time.time())+300})
        if path=='/api/external/v1/introspect':
            if provider_state.outage: return self.respond(503,{'error':'provider_unavailable'})
            return self.respond(200,{'active':True,'connection_id':provider_state.connection,'external_organization':'school_INVHTTP24001A','expires_epoch':int(time.time())+300,'scope':'invoices.profile.read invoices.documents.read'})
        if path=='/api/external/v1/revoke':
            if provider_state.outage: return self.respond(503,{'error':'provider_unavailable'})
            return self.respond(200,{'revoked':True})
        return self.respond(404,{'error':'not_found'})
    do_GET=handle_request; do_POST=handle_request

report={'production_accessed':False,'loopback_only':True,'database':database,'portable_mariadb':'11.4.13','checks':checks}
try:
    run([str(BIN/'mariadb-install-db.exe'),'--datadir='+str(temp/'data'),'--port='+str(db_port)])
    log=(RUN/'mariadb.log').open('w',encoding='utf-8')
    server=subprocess.Popen([str(BIN/'mariadbd.exe'),'--no-defaults','--console','--datadir='+str(temp/'data'),'--port='+str(db_port),'--bind-address=127.0.0.1','--skip-log-bin','--max-connections=24','--innodb-buffer-pool-size=64M','--sql-mode=STRICT_ALL_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'],stdout=log,stderr=log,env=base_env,creationflags=subprocess.CREATE_NO_WINDOW)
    wait_port(db_port,'MariaDB')
    no_password=dict(base_env); no_password.pop('MYSQL_PWD',None)
    cli=[str(BIN/'mariadb.exe'),'--no-defaults','--host=127.0.0.1','--protocol=tcp','--port='+str(db_port),'--user=root']
    run(cli,"ALTER USER 'root'@'localhost' IDENTIFIED BY '"+password+"'; CREATE DATABASE "+database+" CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",no_password)
    fixture_config=temp/'fixture.json'; fixture_config.write_text(json.dumps({'port':db_port,'database':database,'password':password}),encoding='utf-8')
    fixture=json.loads(run(['php','scripts/local/invoices-integration-http-fixture.php',str(fixture_config)]))
    api=temp/'api'; shutil.copytree(ROOT/'api',api,ignore=shutil.ignore_patterns('.env.local','uploads'))
    shutil.copy2(ROOT/'scripts/local/invoices-integration-http-router.php',api/'router.php')
    env_text='\n'.join([
        'APP_ENV=local','ACADEMIXY_CHECKPOINT=isolated-synthetic-v1','DB_HOST=127.0.0.1','DB_PORT='+str(db_port),'DB_NAME='+database,'DB_USERNAME=root','DB_PASSWORD='+password,
        'JWT_SECRET='+secrets.token_hex(32),'APP_URL=http://127.0.0.1:'+str(api_a_port),'FRONTEND_URL=http://127.0.0.1:5173','INVOICES_INTEGRATION_ENABLED=true',
        'INVOICES_INTEGRATION_BASE_URL=http://127.0.0.1:'+str(provider_port)+'/api','INVOICES_INTEGRATION_CLIENT_ID=academixy-http-race','INVOICES_INTEGRATION_CLIENT_SECRET='+client_secret,
        'INVOICES_INTEGRATION_CALLBACK_URI=http://127.0.0.1:'+str(api_a_port)+'/api/integrations/invoices/callback','INVOICES_INTEGRATION_STATE_KEY='+state_key,
        'INVOICES_INTEGRATION_SCHOOL_CODE=INVHTTP24001A',
        'INVOICES_INTEGRATION_PROTOCOL_VERSION=3','AUTH_ISSUER='+fixture_identity['iss'],
    ])+'\n'; (api/'.env.local').write_text(env_text,encoding='utf-8')
    provider=ThreadingHTTPServer(('127.0.0.1',provider_port),ProviderHandler); provider_thread=threading.Thread(target=provider.serve_forever,daemon=True); provider_thread.start()
    for label,value in [('a',api_a_port),('b',api_b_port)]:
        handle=(RUN/f'api-{label}.log').open('w',encoding='utf-8'); process=subprocess.Popen(['php','-S',f'127.0.0.1:{value}','-t',str(api),str(api/'router.php')],cwd=ROOT,stdout=handle,stderr=handle,env=base_env,creationflags=subprocess.CREATE_NO_WINDOW); processes.append((process,handle))
    wait_port(provider_port,'synthetic provider'); wait_port(api_a_port,'API worker A'); wait_port(api_b_port,'API worker B')
    api_a=f'http://127.0.0.1:{api_a_port}'; api_b=f'http://127.0.0.1:{api_b_port}'
    status,login,_=http(api_a,'/api/auth/login','POST',{'email':fixture['email'],'password':fixture['password']}); check('synthetic administrator obtains a real API session',status==200 and isinstance(login.get('data',{}).get('token'),str),{'status':status}); token=login['data']['token']
    run(cli+[database,'-e',"UPDATE schools SET school_code='invhttp24001a' WHERE code='IHR24'"])
    status,_,_=http(api_a,'/api/integrations/invoices/start','POST',{'return_path':'/settings'},token,{'Idempotency-Key':'HttpWrongSchool0001'})
    check('case-mismatched school is denied before any provider request',status==403 and not provider_state.starts,{'status':status})
    run(cli+[database,'-e',"UPDATE schools SET school_code='INVHTTP24001A' WHERE code='IHR24'"])
    run(cli+[database,'-e',"UPDATE users SET identity_issuer='https://wrong-issuer.example.invalid' WHERE user_code='INVHTTPUSR001'"])
    status,_,_=http(api_a,'/api/integrations/invoices/start','POST',{},token,{'Idempotency-Key':'HttpWrongIssuer0001'})
    check('unrelated issuer is denied before any provider request',status==403 and not provider_state.calls,{'status':status})
    run(cli+[database,'-e',"UPDATE users SET identity_issuer='https://auth.ieosuia.test' WHERE user_code='INVHTTPUSR001'"])
    provider_state.hold_profile=True
    status,started,_=http(api_a,'/api/integrations/invoices/start','POST',{'return_path':'/settings','protocol_version':1,'expected_identity':{'sub':'browser-supplied'}},token,{'Idempotency-Key':'HttpRaceInitiation0001'}); check('v3 start emits only the server-resolved expected identity',status==200 and started.get('success') is True and provider_state.starts[-1]['payload']['expected_identity']==fixture_identity,{'status':status})
    state=provider_state.starts[-1]['payload']['state']; callback_result={}
    fingerprint=run(cli+[database,'--batch','--skip-column-names','-e','SELECT request_fingerprint FROM invoice_integration_pending']).strip()
    if len(fingerprint)!=64 or any(c not in '0123456789abcdef' for c in fingerprint): raise RuntimeError('Unexpected fixture fingerprint')
    run(cli+[database,'-e',"UPDATE invoice_integration_pending SET request_fingerprint=REPEAT('0',64)"])
    rejected,_,headers=http(api_a,'/api/integrations/invoices/callback?state='+state+'&code=inv_code_'+('K'*43))
    check('v3 callback rejects pending rows without a matching v3 fingerprint before token exchange',
          rejected==302 and 'invoices=authority_changed' in headers.get('Location','') and not any(c['path'].endswith('/token') for c in provider_state.calls))
    run(cli+[database,'-e',"UPDATE invoice_integration_pending SET request_fingerprint='"+fingerprint+"'"])
    def callback(): callback_result['response']=http(api_a,'/api/integrations/invoices/callback?state='+state+'&code=inv_code_'+('K'*43),timeout=25)
    callback_thread=threading.Thread(target=callback); callback_thread.start(); check('callback reached provider profile latency gate',provider_state.profile_seen.wait(10))
    status,revoked,_=http(api_b,'/api/integrations/invoices/revoke','POST',{},token); check('second PHP worker revokes processing first callback',status==200 and revoked.get('data',{}).get('provider_revocation')=='PENDING_CALLBACK_TERMINATION',{'status':status,'body':revoked})
    provider_state.profile_release.set(); callback_thread.join(20); check('held callback terminates after concurrent revoke',not callback_thread.is_alive() and callback_result['response'][0]==302,{'status':callback_result.get('response',(None,))[0]})
    sql="SELECT CONCAT((SELECT status FROM invoice_integration_pending ORDER BY id DESC LIMIT 1),'|',(SELECT COUNT(*) FROM invoice_integrations))"
    race_state=run(cli+[database,'--batch','--skip-column-names','-e',sql]).strip(); check('controller-backed revoke wins with no connection persisted',race_state=='FAILED|0',{'database_state':race_state})
    provider_state.hold_profile=False; provider_state.profile_seen.clear(); provider_state.profile_release.set()
    status,started,_=http(api_a,'/api/integrations/invoices/start','POST',{'return_path':'/settings'},token,{'Idempotency-Key':'HttpRaceInitiation0002'}); check('fresh authorization starts after cancelled race',status==200 and started.get('success') is True)
    state=provider_state.starts[-1]['payload']['state']; callback_status,_,callback_headers=http(api_a,'/api/integrations/invoices/callback?state='+state+'&code=inv_code_'+('L'*43),timeout=20); check('real callback persists an active connection',callback_status==302 and 'invoices=connected' in callback_headers.get('Location',''),{'status':callback_status,'location':callback_headers.get('Location')})
    status,active,_=http(api_b,'/api/integrations/invoices/status',token=token); check('second PHP worker verifies active provider authority',status==200 and active.get('data',{}).get('status')=='ACTIVE',{'status':status,'body':active})
    provider_state.outage=True
    status,outage,_=http(api_a,'/api/integrations/invoices/status',token=token); check('provider outage fails status verification closed',status==503 and outage.get('success') is False,{'status':status})
    active_state=run(cli+[database,'--batch','--skip-column-names','-e',"SELECT status FROM invoice_integrations LIMIT 1"]).strip(); check('status outage does not corrupt the last active grant',active_state=='ACTIVE',{'status':active_state})
    status,local_revoke,_=http(api_b,'/api/integrations/invoices/revoke','POST',{},token); check('privilege-reducing local revoke succeeds during provider outage',status==200 and local_revoke.get('data',{}).get('provider_revocation')=='PENDING_EXPIRY',{'status':status,'body':local_revoke})
    provider_state.outage=False
    status,after,_=http(api_a,'/api/integrations/invoices/status',token=token); check('provider recovery cannot resurrect a locally revoked connection',status==200 and after.get('data',{}).get('status')=='REVOKED',{'status':status,'body':after})
    audit_raw=run(cli+[database,'--batch','--skip-column-names','-e',"SELECT action,COALESCE(new_values,'{}') FROM audit_logs WHERE action LIKE 'invoices.integration.%' ORDER BY id"])
    audit_rows=[line.split('\t',1) for line in audit_raw.splitlines() if line.strip()]
    actions=[row[0] for row in audit_rows]; audit_text='\n'.join(row[1] for row in audit_rows)
    check('request, connection and revocation decisions have durable audit evidence',actions.count('invoices.integration.requested')==2 and actions.count('invoices.integration.connected')==1 and actions.count('invoices.integration.revoked')==2,{'actions':actions})
    check('audit evidence contains no delegated token or confidential client secret',provider_state.token not in audit_text and client_secret not in audit_text)
    check('provider traffic used only Basic client auth or delegated Bearer auth',all(call['authorization'] in {'Basic','Bearer'} for call in provider_state.calls),{'calls':provider_state.calls})
    report.update({'passed':len(checks),'failed':0,'provider_calls':provider_state.calls,'audit_actions':actions,'schema_fingerprint':hashlib.sha256(run(cli+[database,'--batch','--skip-column-names','-e',"SELECT CONCAT(TABLE_NAME,':',COUNT(*)) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() GROUP BY TABLE_NAME ORDER BY TABLE_NAME"]).encode()).hexdigest()}); exit_code=0
except Exception as error:
    report.update({'passed':len(checks),'failed':1,'error_class':type(error).__name__,'error':str(error).replace(password,'[redacted]').replace(client_secret,'[redacted]').replace(state_key,'[redacted]')})
finally:
    if provider: provider.shutdown(); provider.server_close()
    for process,handle in processes:
        if process.poll() is None: process.terminate()
        try: process.wait(timeout=10)
        except subprocess.TimeoutExpired: process.kill(); process.wait(timeout=5)
        handle.close()
    if server:
        try: run([str(BIN/'mariadb-admin.exe'),'--no-defaults','--host=127.0.0.1','--port='+str(db_port),'--user=root','shutdown'],timeout=15)
        except Exception:
            if server.poll() is None: server.terminate()
        try: server.wait(timeout=15)
        except subprocess.TimeoutExpired: server.kill(); server.wait(timeout=5)
        report['owned_database_stopped']=server.poll() is not None
    if log: log.close()
    resolved=temp.resolve(); parent=Path(tempfile.gettempdir()).resolve()
    if resolved.parent!=parent or not resolved.name.startswith('academixy-invoice-http-races-') or temp.is_symlink(): raise RuntimeError('Owned cleanup boundary mismatch')
    shutil.rmtree(temp); report['owned_temp_removed']=not temp.exists()
    (RUN/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps({'exit':exit_code,'passed':report.get('passed'),'failed':report.get('failed'),'evidence':str(RUN),'error':report.get('error')}))
raise SystemExit(exit_code)
