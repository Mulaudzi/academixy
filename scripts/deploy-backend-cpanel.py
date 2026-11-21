"""Deploy the new Academixy API directory through cPanel HTTPS with byte readback."""
import base64
import datetime
import hashlib
import json
from pathlib import Path
import urllib.request
import uuid
import zipfile

from cpanel_deployment import CPanel, ROOT

stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
evidence = ROOT / 'storage' / 'deployments' / f'{stamp}-backend'
evidence.mkdir(parents=True, exist_ok=False)

roots = ['config', 'controllers', 'middleware', 'routes', 'services', 'vendor', 'database']
files = [ROOT / 'api' / '.htaccess', ROOT / 'api' / 'index.php']
for name in roots:
    files.extend(path for path in (ROOT / 'api' / name).rglob('*') if path.is_file())
files = sorted(set(files))
for path in files:
    if path.name.startswith('.env') or path.suffix.lower() in {'.log'}:
        raise RuntimeError(f'Private or runtime file entered deployment set: {path}')

manifest = {}
for path in files:
    relative = path.relative_to(ROOT).as_posix()
    manifest[relative] = hashlib.sha256(path.read_bytes()).hexdigest()
(evidence / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')

archive = evidence / 'academixy-api.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
    for path in files:
        bundle.write(path, path.relative_to(ROOT).as_posix())

panel = CPanel()
document_root = '/home/sxndfomx/public_html'
if any(item.get('file') == 'api' for item in panel.listing_including_hidden(document_root)):
    raise RuntimeError('Remote api path already exists; refusing first-deployment overwrite')

remote_archive = f'.academixy-api-{uuid.uuid4().hex}.zip'
panel.upload_new(document_root, remote_archive, archive.read_bytes())
panel.extract_zip('public_html/' + remote_archive, document_root)

encoded_manifest = base64.b64encode(json.dumps(manifest, separators=(',', ':')).encode()).decode()
probe_name = f'.academixy-readback-{uuid.uuid4().hex}.php'
probe = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
$manifest=json_decode(base64_decode('{encoded_manifest}'),true,512,JSON_THROW_ON_ERROR);
$root='/home/sxndfomx/public_html/';$mismatches=[];
foreach($manifest as $relative=>$expected){{$path=$root.$relative;$actual=is_file($path)?hash_file('sha256',$path):null;if($actual!==$expected)$mismatches[$relative]=['expected'=>$expected,'actual'=>$actual];}}
echo json_encode(['checked'=>count($manifest),'mismatches'=>$mismatches],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''.encode()
panel.upload_new(document_root, probe_name, probe)
cleanup = []
try:
    request = urllib.request.Request('https://academixy.com/' + probe_name, headers={'User-Agent': 'Academixy-backend-readback/1'})
    with urllib.request.urlopen(request, timeout=30) as response:
        readback = json.loads(response.read(8 * 1024 * 1024))
    if readback.get('checked') != len(manifest) or readback.get('mismatches'):
        raise RuntimeError('Remote backend byte readback failed')
finally:
    for path in [document_root + '/' + probe_name, document_root + '/' + remote_archive]:
        panel.call('Fileman', 'delete_file', {'path': path})
        cleanup.append(path.rsplit('/', 1)[-1])

state = {
    'status': 'BACKEND_FILES_DEPLOYED_BYTE_VERIFIED',
    'target': document_root + '/api',
    'files': len(manifest),
    'archive_sha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
    'manifest_sha256': hashlib.sha256((evidence / 'manifest.json').read_bytes()).hexdigest(),
    'remote_readback': readback,
    'temporary_remote_files_deleted': cleanup,
    'database_initialized': False,
    'api_activated': False,
}
(evidence / 'deployment-state.json').write_text(json.dumps(state, indent=2), encoding='utf-8')
print(json.dumps({'evidence': str(evidence), **state}, indent=2))
