"""Read-only final consistency checks; write one new handoff receipt."""
from pathlib import Path
import datetime
import hashlib
import json
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1]).resolve()
attempt = sys.argv[2]
receipt = sys.argv[3] if len(sys.argv) > 3 else 'final-handoff'
if not re.fullmatch(r'[a-z0-9-]+', receipt):
    raise SystemExit('Invalid receipt label')
if run.parent != root / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Invalid checkpoint path')

def read(p):
    return json.loads(p.read_text(encoding='utf-8'))

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

manifest_name = max(run.glob('changed-files-final*.json'), key=lambda p: p.stat().st_mtime).name
manifest = read(run / manifest_name)
checks = {}
checks['manifest_current'] = all(sha(root / c['file']) == c['after_sha256'] if c['after_sha256']
                                 else not (root / c['file']).exists() for c in manifest['changes'])
checks['additional_generated_files_exist'] = all((root / p).is_file() for p in manifest['additional_generated_files'])
before = read(run / 'initial-state.json')['source_sha256']
protected = {p: h for p, h in before.items() if p.startswith(('docs/audits/', 'scripts/local/', 'api/database/'))}
checks['historical_assertions_reports_and_migrations_unchanged'] = all((root / p).is_file() and sha(root / p) == h
                                                                  for p, h in protected.items())
checks['test_archive_preserved'] = all(sha(run / 'original-test-sources' / p) == h
                                       for p, h in read(run / 'original-test-sources.json').items())
checks['initial_lockfile_preserved'] = sha(run / 'original-source/package-lock.json') == before['package-lock.json']
for name in ['source', 'image-source']:
    proof = read(run / ('checkpoint3c-tested-' + name + '-proof.json'))
    checks[name + '_matches_current'] = proof['matched'] and all(sha(root / p) == h for p, h in proof['host_sha256'].items())
checks['gate_pass'] = read(run / 'gates' / (attempt + '-exit.json'))['status'] == 'PASS'
retained = read(run / 'retained-volumes-final.json')
checks['eight_volumes_retained'] = retained['passed'] and len(retained['checkpoints']) == 8
for row in retained['checkpoints']:
    result = subprocess.run(row['command'], capture_output=True, text=True, encoding='utf-8', errors='replace')
    checks['volume_' + row['checkpoint']] = result.returncode == 0 and result.stdout.split() == row['volumes']
command = ['docker', 'ps', '-aq', '--filter', 'label=com.docker.compose.project=academixy-checkpoint-' + run.name.lower()]
result = subprocess.run(command, capture_output=True, text=True, encoding='utf-8', errors='replace')
checks['no_project_containers'] = result.returncode == 0 and not result.stdout.strip()
result = subprocess.run(['git', 'diff', '--check'], cwd=root, capture_output=True, text=True, encoding='utf-8', errors='replace')
with (run / (receipt + '-diff-check.log')).open('x', encoding='utf-8') as f:
    f.write(result.stdout + result.stderr)
checks['diff_check'] = result.returncode == 0
record = {'status': 'PASS' if all(checks.values()) else 'FAIL',
          'checked_at': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'checks': checks,
          'manifest_file': manifest_name, 'protected_files': len(protected), 'source_changes_including_manifest_files': manifest['count'] + 2,
          'generated_manifest_sha256': {p: sha(root / p) for p in manifest['additional_generated_files']},
          'release_ready': False, 'deployed': False}
with (run / (receipt + '.json')).open('x', encoding='utf-8') as f:
    json.dump(record, f, indent=2)
print(json.dumps(record, indent=2))
raise SystemExit(0 if record['status'] == 'PASS' else 1)
