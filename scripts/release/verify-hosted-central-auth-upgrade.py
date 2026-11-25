"""Run the hosted Central Auth prefix-upgrade executor against owned disposable MariaDB."""
from pathlib import Path
import hashlib,json,os,secrets,shutil,socket,subprocess,tempfile,time,uuid,zipfile

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'storage'/'local'/'central-auth-upgrade-20261125';OUT.mkdir(parents=True,exist_ok=True)
RUN=OUT/('database-'+time.strftime('%Y%m%dT%H%M%SZ',time.gmtime()));RUN.mkdir()
SUPPLY=Path(r'C:\Users\venda\OneDrive\Documents\GitHub\invoiceieosuia\.local\staging-activation-20261123\portable-supply-chain.json')
supply=json.loads(SUPPLY.read_text(encoding='utf-8'));BIN=Path(supply['binary_root']);archive=Path(supply['owned_temp_root'])/'mariadb.zip'
if hashlib.sha256(archive.read_bytes()).hexdigest()!=supply['sha256'] or not supply.get('checksum_match'):raise RuntimeError('Portable MariaDB supply-chain proof failed')
with zipfile.ZipFile(archive) as package:
 for name in ['mariadbd.exe','mariadb.exe','mariadb-install-db.exe','mariadb-admin.exe']:
  member=next(item for item in package.namelist() if item.endswith('/bin/'+name))
  if hashlib.sha256(package.read(member)).digest()!=hashlib.sha256((BIN/name).read_bytes()).digest():raise RuntimeError('Portable MariaDB binary drift')
temp=Path(tempfile.mkdtemp(prefix='academixy-central-upgrade-'));password=secrets.token_urlsafe(40)
with socket.socket() as reservation:reservation.bind(('127.0.0.1',0));port=reservation.getsockname()[1]
safe_names={'PATH','SYSTEMROOT','WINDIR','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)','COMSPEC','PATHEXT'}
env={k:v for k,v in os.environ.items() if k.upper() in safe_names};env['MYSQL_PWD']=password
server=None;log=None;exit_code=1;result={'production_accessed':False,'loopback_only':True,'portable_mariadb':'11.4.13'}
def run(args,stdin=None,run_env=None,timeout=180):
 completed=subprocess.run(args,input=stdin,capture_output=True,text=True,encoding='utf-8',errors='replace',cwd=ROOT,env=run_env or env,timeout=timeout)
 if completed.returncode:raise RuntimeError((completed.stderr+completed.stdout).replace(password,'[redacted]')[-3000:])
 return completed.stdout
try:
 run([str(BIN/'mariadb-install-db.exe'),'--datadir='+str(temp/'data'),'--port='+str(port)])
 log=(RUN/'server.log').open('w',encoding='utf-8')
 server=subprocess.Popen([str(BIN/'mariadbd.exe'),'--no-defaults','--basedir='+str(BIN.parent),'--datadir='+str(temp/'data'),'--port='+str(port),'--bind-address=127.0.0.1','--skip-networking=0','--skip-log-bin','--log-error='+str(RUN/'server.err.log'),'--max-connections=10','--innodb-buffer-pool-size=64M','--sql-mode=STRICT_ALL_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'],stdout=log,stderr=log,env=env,creationflags=subprocess.CREATE_NO_WINDOW)
 for _ in range(300):
  if server.poll() is not None:break
  try:
   with socket.create_connection(('127.0.0.1',port),timeout=.2):break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('Owned MariaDB did not start')
 if server.poll() is not None:
  log.flush();raise RuntimeError('Owned MariaDB exited before listening with code '+str(server.returncode))
 no_password=dict(env);no_password.pop('MYSQL_PWD',None)
 cli=[str(BIN/'mariadb.exe'),'--no-defaults','--host=127.0.0.1','--protocol=tcp','--port='+str(port),'--user=root']
 database='academixy_local_centralauth25a'
 run(cli,"ALTER USER 'root'@'localhost' IDENTIFIED BY '"+password+"'; CREATE DATABASE "+database+" CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",no_password)
 receipts=temp/'private-receipts';receipts.mkdir()
 secret=secrets.token_urlsafe(48)
 config={'port':port,'database':database,'password':password,'receipt_directory':str(receipts),'admission_secret':secret,'admission_id':str(uuid.uuid4())}
 config_path=temp/'fixture.json';config_path.write_text(json.dumps(config),encoding='utf-8')
 completed=subprocess.run(['php','scripts/release/hosted-central-auth-upgrade.test.php',str(config_path)],capture_output=True,text=True,encoding='utf-8',errors='replace',cwd=ROOT,env=env,timeout=240)
 output=(completed.stdout+'\n'+completed.stderr).replace(password,'[redacted]').replace(secret,'[redacted]')
 (RUN/'php-command.txt').write_text(output,encoding='utf-8')
 if completed.returncode:raise RuntimeError(output[-3000:])
 report=json.loads(completed.stdout);result.update(report);exit_code=0
except Exception as error:result.update({'status':'FAIL','error_class':type(error).__name__,'error':str(error).replace(password,'[redacted]')})
finally:
 if server:
  try:run([str(BIN/'mariadb-admin.exe'),'--no-defaults','--host=127.0.0.1','--port='+str(port),'--user=root','shutdown'],timeout=20)
  except Exception:
   if server.poll() is None:server.terminate()
  try:server.wait(timeout=15)
  except subprocess.TimeoutExpired:server.kill();server.wait(timeout=10)
  result['owned_database_stopped']=server.poll() is not None
 if log:log.close()
 resolved=temp.resolve();parent=Path(tempfile.gettempdir()).resolve()
 if resolved.parent!=parent or not resolved.name.startswith('academixy-central-upgrade-') or temp.is_symlink():raise RuntimeError('Owned cleanup boundary mismatch')
 shutil.rmtree(temp);result['owned_temp_removed']=not temp.exists()
 (RUN/'report.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
 print(json.dumps({'exit':exit_code,'status':result.get('status'),'checks':len(result.get('checks',[])),'evidence':str(RUN),'error':result.get('error')}))
raise SystemExit(exit_code)
