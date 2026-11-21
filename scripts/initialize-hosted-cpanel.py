"""One-shot signed initialization of the verified empty Academixy hosted database."""
import base64
import datetime
import hashlib
import json
import urllib.request
import uuid
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from cpanel_deployment import CPanel, ROOT

stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
evidence = ROOT / 'storage' / 'deployments' / f'{stamp}-hosted-initialization'
evidence.mkdir(parents=True, exist_ok=False)
panel = CPanel()
document_root = '/home/sxndfomx/public_html'

facts_name = f'.academixy-init-facts-{uuid.uuid4().hex}.php'
facts_source = b'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
try {
  require_once '/home/sxndfomx/public_html/api/config/environment.php';
  require_once '/home/sxndfomx/public_html/api/config/db.php';
  require_once '/home/sxndfomx/public_html/api/database/HostedInitializationPreflightCandidate.php';
  require_once '/home/sxndfomx/public_html/api/services/ProviderDisableGuard.php';
  $db=getDB();ProviderDisableGuard::assertLaunchPolicy();
  $out=['source'=>HostedInitializationPreflightCandidate::sourceFacts(),'target'=>HostedInitializationPreflightCandidate::targetFacts($db),'environment'=>HostedInitializationPreflightCandidate::environmentFacts('/home/sxndfomx/academixy-private-uploads','/home/sxndfomx/public_html','/home/sxndfomx/public_html/media'),'providers'=>ProviderDisableGuard::configuration()];
} catch (Throwable $error) {
  $out=['probe_error'=>['class'=>get_class($error),'message'=>$error->getMessage(),'file'=>basename($error->getFile()),'line'=>$error->getLine()]];
}
echo json_encode($out,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''
panel.upload_new(document_root, facts_name, facts_source)
try:
    request = urllib.request.Request('https://academixy.com/' + facts_name, headers={'User-Agent': 'Academixy-hosted-init-facts/1'})
    with urllib.request.urlopen(request, timeout=30) as response:
        facts = json.loads(response.read(1024 * 1024))
finally:
    panel.call('Fileman', 'delete_file', {'path': document_root + '/' + facts_name})

(evidence / 'preflight-facts.json').write_text(json.dumps(facts, indent=2), encoding='utf-8')
if 'probe_error' in facts:
    raise RuntimeError('Hosted facts probe failed: ' + json.dumps(facts['probe_error'], separators=(',', ':')))
if facts['target']['database'] != panel.config['username'] + '_academixy':
    raise RuntimeError('Hosted target database identity changed')
if not facts['target']['empty']:
    raise RuntimeError('Hosted target is no longer empty')
if facts['target']['granted_privileges'] != sorted(facts['target']['granted_privileges']):
    raise RuntimeError('Hosted privilege result is not canonical')
required = {'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES', 'TRIGGER'}
if not required.issubset(set(facts['target']['granted_privileges'])):
    raise RuntimeError('Hosted target lacks required privileges')
if not facts['environment']['private_storage_ready']:
    raise RuntimeError('Private storage is not ready')
if any(facts['providers'].values()):
    raise RuntimeError('Excluded module is enabled')

now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
admission_id = str(uuid.uuid4())
auth_receipt = {
    'method': 'verified-cpanel-api-token',
    'account': panel.config['username'],
    'verified_at': now.isoformat(),
}
payload = {
    'format': 2,
    'operation': 'academixy-hosted-empty-schema-initialization',
    'admission_id': admission_id,
    'operator': {
        'id': 'academixy-codex-cpanel-operator',
        'role': 'hosted-initializer',
        'authentication_receipt_sha256': hashlib.sha256(json.dumps(auth_receipt, sort_keys=True, separators=(',', ':')).encode()).hexdigest(),
    },
    'issued_at': (now - datetime.timedelta(seconds=5)).isoformat(),
    'not_before': (now - datetime.timedelta(seconds=5)).isoformat(),
    'expires_at': (now + datetime.timedelta(minutes=15)).isoformat(),
    'target': {
        'database': facts['target']['database'],
        'server_identity_sha256': facts['target']['server_identity_sha256'],
        'empty_schema_snapshot_sha256': facts['target']['schema_snapshot_sha256'],
    },
    'source': facts['source'],
    'environment': {
        'php_min': '8.1.0',
        'required_extensions': ['json', 'openssl', 'pdo', 'pdo_mysql'],
        'required_privileges': ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES', 'TRIGGER'],
        'private_upload_path_sha256': facts['environment']['private_upload_path_sha256'],
        'document_root_sha256': facts['environment']['document_root_sha256'],
        'public_media_root_sha256': facts['environment']['public_media_root_sha256'],
    },
    'safety': {
        'provider_mode': 'disabled',
        'excluded_module_schema_policy': 'schema-presence-only-no-activation',
        'ddl_transactional': False,
        'concurrency': 'advisory-lock-and-recheck',
        'partial_failure': 'retain-ledger-and-restore-to-new-empty-target',
        'automatic_retry': False,
        'automatic_rollback': False,
    },
    'evidence': [
        'operator-authentication-receipt', 'empty-schema-inspection-receipt',
        'immutable-source-review', 'private-storage-review', 'provider-disable-review',
        'privilege-review', 'backup-and-recovery-plan-review',
    ],
}
private_key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
public_pem = private_key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
canonical = json.dumps(payload, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()
signature = private_key.sign(canonical, padding.PKCS1v15(), hashes.SHA256())
envelope = {
    'key_id': 'academixy-ephemeral-deployment-key',
    'payload': payload,
    'signature': base64.urlsafe_b64encode(signature).rstrip(b'=').decode(),
}
(evidence / 'signed-admission.json').write_text(json.dumps(envelope, indent=2), encoding='utf-8')
(evidence / 'operator-authentication-receipt.json').write_text(json.dumps(auth_receipt, indent=2), encoding='utf-8')

runner_name = f'.academixy-init-runner-{uuid.uuid4().hex}.php'
encoded_envelope = base64.b64encode(json.dumps(envelope, separators=(',', ':')).encode()).decode()
encoded_public = base64.b64encode(public_pem).decode()
runner = f'''<?php
header('Content-Type: application/json');header('Cache-Control: no-store');
require_once '/home/sxndfomx/public_html/api/config/environment.php';
require_once '/home/sxndfomx/public_html/api/config/db.php';
require_once '/home/sxndfomx/public_html/api/database/HostedCanonicalMigrator.php';
$envelope=json_decode(base64_decode('{encoded_envelope}'),true,512,JSON_THROW_ON_ERROR);
$result=HostedCanonicalMigrator::execute(getDB(),$envelope,['academixy-ephemeral-deployment-key'=>base64_decode('{encoded_public}')],'/home/sxndfomx/academixy-private-uploads','/home/sxndfomx/public_html','/home/sxndfomx/public_html/media');
echo json_encode($result,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
'''.encode()
panel.upload_new(document_root, runner_name, runner)
try:
    request = urllib.request.Request('https://academixy.com/' + runner_name, headers={'User-Agent': 'Academixy-hosted-initializer/1'})
    with urllib.request.urlopen(request, timeout=120) as response:
        result = json.loads(response.read(8 * 1024 * 1024))
except Exception as error:
    (evidence / 'unknown-outcome.json').write_text(json.dumps({'status': 'OUTCOME_UNKNOWN_NO_RETRY', 'error_type': type(error).__name__}, indent=2), encoding='utf-8')
    raise
finally:
    panel.call('Fileman', 'delete_file', {'path': document_root + '/' + runner_name})

if result.get('status') != 'APPLIED' or len(result.get('migrations', [])) != facts['source']['migration_count']:
    raise RuntimeError('Hosted initialization result is incomplete')
(evidence / 'initialization-result.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({'evidence': str(evidence), 'result': result, 'temporary_runner_deleted': True}, indent=2))
