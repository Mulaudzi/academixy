"""One authenticated read-only cPanel directory inspection using private config."""
import base64
import datetime
import json
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
config = json.loads((ROOT / 'config/cpanel.local.json').read_text(encoding='utf-8-sig'))
base = config['base_url'].rstrip('/')
parsed = urllib.parse.urlsplit(base)
if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path:
    raise ValueError('Use an HTTPS control-panel origin without embedded credentials')
if not config.get('username') or not (config.get('api_token') or config.get('password')):
    raise ValueError('Save cPanel username and API token or password in private config first')
OUT = ROOT / 'storage/deployments' / datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
OUT.mkdir(parents=True, exist_ok=False)
query = urllib.parse.urlencode({'dir': config['frontend_remote_directory'], 'include_mime': 0, 'include_permissions': 1, 'include_hash': 0})
url = base + '/execute/Fileman/list_files?' + query
if config.get('api_token'):
    authorization = 'cpanel ' + config['username'] + ':' + config['api_token']
else:
    authorization = 'Basic ' + base64.b64encode((config['username'] + ':' + config['password']).encode()).decode()
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
opener = urllib.request.build_opener(NoRedirect)
record = {'scope': 'One HTTPS authenticated directory read; no upload or database access', 'endpoint': base + '/execute/Fileman/list_files'}
try:
    req = urllib.request.Request(url, headers={'Authorization': authorization})
    with opener.open(req, timeout=20) as response:
        data = response.read(1048577)
        record['http_status'] = response.status
        try:
            result = json.loads(data)
        except ValueError:
            record['result'] = 'NON_JSON_NO_AUTHENTICATED_API_PROOF'
        else:
            record['api_status'] = result.get('status')
            record['api_errors_present'] = bool(result.get('errors'))
            if result.get('status') == 1:
                record['directory_data'] = result.get('data')
except urllib.error.HTTPError as error:
    record['http_status'] = error.code
except Exception as error:
    record['error_type'] = type(error).__name__
(OUT / 'https-authenticated-inspection.json').write_text(json.dumps(record, indent=2), encoding='utf-8')
print(json.dumps({'evidence': str(OUT), **record}, indent=2))
