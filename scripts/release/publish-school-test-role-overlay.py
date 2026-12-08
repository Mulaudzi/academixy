"""Publish a rehearsed, exact Test role overlay, then use the private operator."""
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import time
from uuid import uuid4
from urllib.error import HTTPError
from urllib.request import Request

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'scripts'))
from cpanel_deployment import CPanel

BASE = ROOT/'storage/deployments/test-role-live-readback-20261130'
HOST = '/home/sxndfomx/public_html'
PRIVATE = '/home/sxndfomx/academixy-private-config'
CONFIG = 'C:/IEOSUIA/GitHub/academixy/config/cpanel.local.json'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def record(path, obj):
    with path.open('x', encoding='utf-8') as stream:
        json.dump(obj, stream, indent=2)
        stream.flush()
        os.fsync(stream.fileno())


def main():
    panel = CPanel(CONFIG)
    if (panel.base, panel.config['username']) != ('https://academixy.com:2083', 'sxndfomx'):
        raise RuntimeError('Unexpected Academixy hosting account')
    if panel.call('DomainInfo','single_domain_data',{'domain':'academixy.com'}).get('documentroot') != HOST:
        raise RuntimeError('Unexpected Academixy document root')
    package = BASE/'candidate'
    manifest = json.loads((package/'manifest.json').read_bytes())
    report = json.loads((BASE/'overlay-chrome-rehearsal.json').read_bytes())
    evidence = report.get('test_role_switcher', [{}])[0]
    if (report.get('status') != 'ready' or report.get('loopback_only') is not True or len(evidence.get('checks', [])) != 9
        or not all(v.get('read_only') is True and v.get('school_override_denied') is True for v in evidence['checks'])
        or not evidence.get('original_sign_in_restored') or not evidence.get('other_tab_kept_original_sign_in')):
        raise RuntimeError('Exact overlay Chrome acceptance is required')
    rehearsed = report.get('role_overlay_pins')
    if rehearsed != manifest['candidate']:
        raise RuntimeError('Chrome evidence does not identify this exact release')

    candidate = manifest['candidate']
    expected_php = {'api/index.php','api/middleware/AuthMiddleware.php','api/controllers/AuthController.php',
                    'api/routes/api.php','api/services/SchoolRoleTest.php'}
    if (set(p for p in candidate if p.endswith('.php')) != expected_php or len(candidate) != 8 or 'index.html' not in candidate
        or not all(p in expected_php or p == 'index.html' or re.fullmatch(r'assets/(?:index|DashboardLayout)-test-role-[a-f0-9]{12}\.js', p) for p in candidate)):
        raise RuntimeError('Candidate exceeds the role-switcher file allowlist')
    files = {p:(package/p).read_bytes() for p in candidate}
    if any(sha(files[p]) != h for p,h in candidate.items()):
        raise RuntimeError('Role release files drifted')

    def read(path, root=HOST):
        parent,_,name = path.rpartition('/')
        return panel.call('Fileman','get_file_content',{'dir':root+('/'+parent if parent else ''),'file':name})['content'].encode()

    def upload(path, data, overwrite=False):
        parent,_,name = path.rpartition('/')
        panel.upload_new(HOST+('/'+parent if parent else ''), name, data, overwrite=overwrite)

    def present(path):
        parent,_,name = path.rpartition('/')
        return any(item.get('file') == name for item in panel.listing(HOST+('/'+parent if parent else '')))

    def probe(path, expected, body=None):
        request = Request('https://academixy.com'+path, data=body,
            headers={'Accept-Encoding':'identity','Cache-Control':'no-cache','Content-Type':'application/json'})
        try:
            response = panel.opener.open(request,timeout=20)
        except HTTPError as error:
            response = error
        with response:
            if response.status not in expected: raise RuntimeError('Unexpected response for '+path)
            return response.read(2500000)

    previous = {}
    callback = 'api/controllers/CentralAuthController.php'
    if sha(read(callback)) != manifest['baseline'][callback]:
        raise RuntimeError('Central Auth callback dependency drift')
    for path in expected_php | {'index.html'}:
        if path in manifest['baseline']:
            previous[path] = read(path)
            if sha(previous[path]) != manifest['baseline'][path]:
                raise RuntimeError('Hosting baseline drift: '+path)
        elif present(path):
            raise RuntimeError('Role service target already exists')
    for path in sorted(p for p in manifest['baseline'] if p.endswith('.js')):
        if sha(probe('/assets/'+path,{200})) != manifest['baseline'][path]:
            raise RuntimeError('Public asset baseline drift')
    if not all(not present(path) for path in sorted(p for p in candidate if p.startswith('assets/'))):
        raise RuntimeError('An output asset already exists')

    nonce = uuid4().hex
    directory = BASE/('release-'+nonce[:14])
    directory.mkdir()
    operator_tools = runpy.run_path(str(ROOT/'scripts/release/run-qr-hosted-preflight.py'))
    cron, jobs, signature = (operator_tools[name] for name in ('cron','jobs','signature'))
    prior_cron = jobs(panel)
    record(directory/'release-intent.json', {'candidate':candidate,'baseline':manifest['baseline'],'nonce':nonce})
    print(json.dumps({'status':'WRITING_REVIEWED_TEST_ROLE_FILES','evidence':str(directory)}),flush=True)
    attempted = []
    try:
        order = (['api/services/SchoolRoleTest.php'] + sorted(path for path in candidate if path.startswith('assets/')) +
                 ['api/middleware/AuthMiddleware.php','api/controllers/AuthController.php','api/index.php','api/routes/api.php','index.html'])
        for path in order:
            if path in previous and read(path) != previous[path]: raise RuntimeError('Concurrent live release')
            attempted.append(path)
            upload(path, files[path], path in previous)
            if read(path) != files[path]: raise RuntimeError('Uploaded bytes differ: '+path)
        if probe('/?role_switch_release='+nonce,{200}) != files['index.html']: raise RuntimeError('Public index did not change exactly')
        for path in (p for p in candidate if p.startswith('assets/')):
            if probe('/'+path,{200}) != files[path]: raise RuntimeError('Public asset verification failed')
        probe('/api/auth/me',{401})
        probe('/api/auth/test-role',{401},b'{}')
        probe('/api/communication/bulk-send',{401,503},b'{}')
    except Exception:
        result = {}
        for path in reversed(attempted):
            if path not in previous: continue
            try:
                if read(path) == files[path]:
                    upload(path, previous[path], True)
                result[path] = read(path) == previous[path]
            except Exception: result[path] = False
        record(directory/'publication-stopped.json',{'restored':result})
        raise
    record(directory/'published-disabled.json',{'readback':candidate,'public_auth_denied':True})

    source = (ROOT/'scripts/release/prepare-school-test-profiles.php').read_text(encoding='utf-8')
    anchor = "if (PHP_SAPI !== 'cli') exit;\n"
    if source.count(anchor) != 1: raise RuntimeError('Unexpected role operator source')
    stage = (
        'foreach (json_decode(\''+json.dumps(candidate,separators=(',',':'))+'\', true, 512, JSON_THROW_ON_ERROR) as $path=>$pin) {\n'
        "    if (!hash_equals($pin, (string)hash_file('sha256', '/home/sxndfomx/public_html/'.$path))) {"
        " throw new RuntimeException('Role test release pin differs.'); }\n}\n"
        "define('ACADEMIXY_ROLE_TEST_OVERLAY_VERIFIED', true);\n"
    )
    staged = source.replace(anchor,anchor+stage,1).encode()
    script = directory/'operator.php'
    script.write_bytes(staged)
    subprocess.run(['php','-l',str(script)],check=True,capture_output=True)
    name = 'school-test-role-'+nonce+'.php'
    result_name = 'school-test-role-'+nonce+'.json'
    panel.upload_new(PRIVATE,name,staged)
    panel.chmod('academixy-private-config/'+name,'0600')
    if read(name,PRIVATE) != staged: raise RuntimeError('Private operator readback failed')
    deadline = int(time.time())+140
    runner = (
        "for runner in /opt/cpanel/ea-php83/root/usr/bin/php /opt/cpanel/ea-php82/root/usr/bin/php "
        "/opt/cpanel/ea-php84/root/usr/bin/php /usr/local/bin/php /usr/bin/php; do "
        "[ -x \"$runner\" ] && [ \"$(\"$runner\" -n -r 'echo PHP_SAPI;' 2>/dev/null)\" = cli ] && "
        f'{{ "$runner" -d display_errors=0 -d log_errors=0 {PRIVATE}/{name} cdb8e45382e08; exit; }}; done'
    )
    command = (
        f'(umask 077; cd {PRIVATE} && [ "$(date +\\%s)" -lt {deadline} ]'
        f' && mkdir school-test-role-{nonce}.lock'
        f' && {{ ({runner}) > {result_name}.partial 2>&1; mv {result_name}.partial {result_name}; }}) >/dev/null 2>&1'
    )
    record(directory/'activation-intent.json',{'operator_sha256':sha(staged),'deadline':deadline,'receipt':result_name})
    receipt = None
    try:
        if signature(jobs(panel)) != signature(prior_cron): raise RuntimeError('Existing cron configuration changed')
        cron(panel,'add_line',command=command,minute='*',hour='*',day='*',month='*',weekday='*')
        while time.time() < deadline:
            if any(item.get('file') == result_name for item in panel.listing(PRIVATE)):
                raw = read(result_name,PRIVATE)
                try:
                    value = json.loads(raw)
                    if value.get('status') == 'ROLE_TEST_ACTIVATED' and value.get('profiles') == 9:
                        receipt = value
                except (ValueError,AttributeError):
                    pass
                if receipt is None:
                    record(directory/'operator-stopped.json',{'receipt_length':len(raw),'receipt_sha256':sha(raw)})
                break
            time.sleep(5)
    finally:
        current = jobs(panel)
        owned = [item for item in current if nonce in item['command']]
        if signature([item for item in current if nonce not in item['command']]) != signature(prior_cron):
            raise RuntimeError('Unrelated cron configuration changed; reconcile without further writes')
        if owned:
            if len(owned) != 1 or owned[0]['command'] != command:
                raise RuntimeError('Private job identity could not be verified')
            cron(panel,'remove_line',line=int(owned[0]['count']))
        if signature(jobs(panel)) != signature(prior_cron):
            raise RuntimeError('Private job cleanup could not be verified')
    if receipt is None: raise RuntimeError('The code is published disabled, but activation is unconfirmed')
    record(directory/'result.json',{'status':'ROLE_TEST_LIVE','operator':receipt,'cron_cleanup':True,
        'deployed':candidate,'anonymous_authorization_denied':True})
    print(json.dumps({'status':'ROLE_TEST_LIVE','profiles':9,'evidence':str(directory)}))


if __name__ == '__main__':
    main()
