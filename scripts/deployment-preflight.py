"""Read-only hosting preflight. Never prints credentials or reads remote private files."""
import datetime
import argparse
import ftplib
import hashlib
import json
from pathlib import Path
import ssl
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
config = json.loads((ROOT / 'config/ftp.local.json').read_text(encoding='utf-8-sig'))
parser = argparse.ArgumentParser()
parser.add_argument('--ftp-host', choices=['academixy.com'])
args = parser.parse_args()
ftp_host = args.ftp_host or config['host']
out = ROOT / 'storage/deployments' / datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
out.mkdir(parents=True, exist_ok=False)
record = {'scope': 'read-only HTTPS and configured FTPS; no database access or remote changes', 'https': [], 'ftp': {'tested_hostname': ftp_host}}
for url in ('https://academixy.com/', 'https://academixy.com/api/auth/me'):
    try:
        request = urllib.request.Request(url, headers={'User-Agent': 'Academixy-deployment-preflight/1'})
        try:
            response = urllib.request.urlopen(request, timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            data = response.read(1024 * 1024 + 1)
            item = {'url': url, 'status': response.status, 'final_url': response.url,
                    'content_type': response.headers.get('Content-Type'), 'bytes': len(data),
                    'sha256': hashlib.sha256(data).hexdigest(),
                    'Academixy_present': b'academixy' in data.lower(),
                    'Africa_Academy_present': b'africa academy' in data.lower(),
                    'hosting_interstitial': any(x in data.lower() for x in (b'account suspended', b'default web site page', b'cgi-sys/defaultwebpage'))}
            if url.endswith('/') and response.status == 200:
                (out / 'homepage-before.html').write_bytes(data)
            record['https'].append(item)
    except Exception as error:
        record['https'].append({'url': url, 'error_type': type(error).__name__})
ftp = None
try:
    if config['protocol'].lower() != 'ftps':
        raise ValueError('FTPS required')
    ftp = ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=15)
    ftp.connect(ftp_host, int(config['port']))
    ftp.login(config['username'], config['password'])
    ftp.prot_p()
    record['ftp']['authenticated_tls'] = True
    record['ftp']['login_directory'] = ftp.pwd()
    record['ftp']['login_entries'] = ftp.nlst()[:100]
    record['ftp']['targets'] = []
    for key in ('frontend_remote_directory', 'backend_remote_directory'):
        target = config[key]
        try:
            ftp.cwd(target)
            record['ftp']['targets'].append({'key': key, 'configured_path': target, 'resolved': ftp.pwd(), 'entries': ftp.nlst()[:100]})
        except Exception as error:
            record['ftp']['targets'].append({'key': key, 'configured_path': target, 'error_type': type(error).__name__})
except Exception as error:
    record['ftp']['error_type'] = type(error).__name__
    if isinstance(error, ssl.SSLCertVerificationError):
        record['ftp']['certificate_verify_code'] = error.verify_code
        record['ftp']['certificate_verify_message'] = error.verify_message
    # FTP response code only; no hostname, username, password or raw exception.
    record['ftp']['response_code'] = str(error)[:3] if str(error)[:3].isdigit() else None
finally:
    if ftp:
        ftp.close()
with (out / 'preflight.json').open('x', encoding='utf-8') as stream:
    json.dump(record, stream, indent=2)
print(json.dumps({'evidence': str(out), 'result': record}, indent=2))
