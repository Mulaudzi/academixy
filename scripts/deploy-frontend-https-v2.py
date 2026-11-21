"""Deploy pinned frontend; preserve hosting settings, merge only backed-up .htaccess."""
import datetime
import hashlib
import json
from pathlib import Path, PurePosixPath
import urllib.request
from cpanel_deployment import CPanel, ROOT

SOURCE = ROOT / 'storage/deployments/20261118T083751Z'
manifest = json.loads((SOURCE / 'candidate-verification.json').read_text(encoding='utf-8'))
OUT = ROOT / 'storage/deployments' / (datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '-frontend')
OUT.mkdir(parents=True, exist_ok=False)
state = {'scope': '68 pinned compiled frontend files only; no API, database, credentials or uploads',
         'status': 'STARTED', 'uploaded': [], 'verified': [], 'existing_entries_preserved': ['media', 'php.ini', '.well-known', '.ftpquota', '.user.ini']}
def save():
    (OUT / 'deployment-state.json').write_text(json.dumps(state, indent=2), encoding='utf-8')
def digest(data):
    return hashlib.sha256(data).hexdigest()
def public_bytes(url):
    request = urllib.request.Request(url, headers={'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
    with urllib.request.urlopen(request, timeout=25) as response:
        if response.status != 200:
            raise RuntimeError('Unexpected public response')
        return response.read(4 * 1024 * 1024)
save()
try:
    if digest((SOURCE / 'academixy-frontend-candidate.zip').read_bytes()) != manifest['archive_sha256']:
        raise RuntimeError('Archive drift')
    panel = CPanel()
    target = panel.config['frontend_remote_directory'].rstrip('/')
    if target != '/home/' + panel.config['username'] + '/public_html':
        raise RuntimeError('Unexpected document root ownership')
    listing = panel.listing_including_hidden(target)
    state['before'] = listing
    if {entry['file'] for entry in listing} != {'media', 'php.ini', '.well-known', '.ftpquota', '.user.ini', '.htaccess', 'assets'}:
        raise RuntimeError('Remote root changed since inspection; no overwrite permitted')
    if panel.listing_including_hidden(target + '/assets'):
        raise RuntimeError('Previously created assets directory is no longer empty')
    original_htaccess = panel.call('Fileman', 'get_file_content', {'dir': target, 'file': '.htaccess'})['content'].encode()
    if digest(original_htaccess) != 'f571b92db89928507c5829d9c9e94d2751ef5793bb2c8642ebad2ebd3fc7fbbf':
        raise RuntimeError('Original hosting settings changed')
    (OUT / 'remote-htaccess.before').write_bytes(original_htaccess)
    expected = {item['path']: item for item in manifest['compiled_files']}
    if len(expected) != 68:
        raise RuntimeError('Unexpected package file set')
    for name, item in expected.items():
        path = PurePosixPath(name)
        if path.is_absolute() or '..' in path.parts or len(path.parts) > 2 or (len(path.parts) == 2 and path.parts[0] != 'assets'):
            raise RuntimeError('Package path outside allowlist')
        data = (SOURCE / 'candidate/dist' / name).read_bytes()
        if digest(data) != item['sha256']:
            raise RuntimeError('Compiled source drift')
    # Independent metadata checks only; no database connections or mutations.
    try:
        databases = panel.call('Mysql', 'list_databases')
        state['hosting_database_inventory'] = [{'database': item.get('database'), 'size': item.get('size')} for item in databases]
    except Exception as error:
        state['hosting_database_inventory_error'] = type(error).__name__
    # Retain the provider-generated PHP block byte-for-byte at the start.
    merged_htaccess = original_htaccess + b'\n# Academixy frontend release routing\n' + (SOURCE / 'candidate/dist/.htaccess').read_bytes()
    (OUT / 'remote-htaccess.after').write_bytes(merged_htaccess)
    expected['.htaccess'] = {'path': '.htaccess', 'bytes': len(merged_htaccess), 'sha256': digest(merged_htaccess)}
    state['htaccess_merge'] = {'original_sha256': digest(original_htaccess), 'merged_sha256': digest(merged_htaccess)}
    state['created_directories'] = []
    save()
    ordered = sorted(expected, key=lambda name: (name == 'index.html', name))
    for name in ordered:
        item = expected[name]
        path = PurePosixPath(name)
        state['pending_upload'] = name
        save()
        panel.upload_new(target + ('/' + str(path.parent) if str(path.parent) != '.' else ''), path.name,
                         merged_htaccess if name == '.htaccess' else (SOURCE / 'candidate/dist' / name).read_bytes(),
                         overwrite=(name == '.htaccess'))
        state['uploaded'].append(item)
        state.pop('pending_upload', None)
        save()
        if len(state['uploaded']) % 15 == 0 or name == 'index.html':
            print(json.dumps({'uploaded': len(state['uploaded']), 'of': len(expected)}), flush=True)
    for name in sorted(expected):
        if name == '.htaccess':
            data = panel.call('Fileman', 'get_file_content', {'dir': target, 'file': '.htaccess'})
            content = data['content'].encode()
        else:
            content = public_bytes('https://academixy.com/' + name)
        if digest(content) != expected[name]['sha256']:
            raise RuntimeError('Remote bytes differ: ' + name)
        state['verified'].append(name)
        save()
    for path in ('/', '/login', '/dashboard/settings'):
        content = public_bytes('https://academixy.com' + path)
        if digest(content) != expected['index.html']['sha256']:
            raise RuntimeError('SPA rewrite failed: ' + path)
    after = panel.listing(target)
    state['after'] = after
    for original in listing:
        if original['file'] in ('.htaccess', 'assets'):
            continue
        retained = next((entry for entry in after if entry['file'] == original['file']), None)
        if not retained or any(retained.get(key) != original.get(key) for key in ('size', 'mtime', 'nicemode', 'type')):
            raise RuntimeError('Existing entry changed unexpectedly')
    state['status'] = 'FRONTEND_DEPLOYED_68_FILES_BYTE_VERIFIED'
    state['limitations'] = ['API absent; login and database-backed workflows not active', 'Full regression npm audit blocker unresolved', 'Not launch readiness']
except BaseException as error:
    state['status'] = 'STOPPED_REVIEW_REQUIRED'
    state['error_type'] = type(error).__name__
    if isinstance(error, RuntimeError):
        state['error'] = str(error)
    if hasattr(error, 'api_response'):
        state['api_response'] = error.api_response
    raise
finally:
    save()
    print(json.dumps({'evidence': str(OUT), 'status': state['status'], 'uploaded': len(state['uploaded']), 'verified': len(state['verified'])}), flush=True)
