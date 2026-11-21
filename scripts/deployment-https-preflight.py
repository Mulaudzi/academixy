"""Discover HTTPS hosting control panels without authentication or remote writes."""
from concurrent.futures import ThreadPoolExecutor
import datetime
import hashlib
import json
from pathlib import Path
import urllib.request
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'storage/deployments' / datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
OUT.mkdir(parents=True, exist_ok=False)

def inspect(url):
    try:
        try:
            response = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Academixy-HTTPS-deployment-preflight/1'}), timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            data = response.read(262145)
            return {'url': url, 'final_url': response.url, 'status': response.status,
                    'cpanel_marker': b'cpanel' in data.lower(), 'bytes': len(data),
                    'sha256': hashlib.sha256(data).hexdigest(), 'tls_verified': True}
    except Exception as error:
        reason = getattr(error, 'reason', None)
        return {'url': url, 'error_type': type(error).__name__,
                'reason_type': type(reason).__name__ if reason else None,
                'certificate_error': getattr(reason, 'verify_message', None)}

with ThreadPoolExecutor(max_workers=3) as pool:
    results = list(pool.map(inspect, ['https://academixy.com/cpanel', 'https://academixy.com:2083/', 'https://cpanel.academixy.com/']))
record = {'scope': 'Unauthenticated HTTPS panel discovery; no credentials sent or remote writes', 'results': results}
(OUT / 'https-panel-preflight.json').write_text(json.dumps(record, indent=2), encoding='utf-8')
print(json.dumps({'evidence': str(OUT), **record}, indent=2))
