"""Produce sanitized checkpoint summary while retaining original receipts."""
from pathlib import Path
import hashlib
import json
import re
import sys
from datetime import datetime, timezone

root = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1]).resolve()
if run.parent != root / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Invalid checkpoint artifact path')
initial = json.loads((run / 'initial-state.json').read_text())
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
history = [{'file': p, 'unchanged': (root / p).is_file() and sha(root / p) == digest} for p, digest in initial['historical_sha256'].items()]
drift = [p for p, digest in initial['source_sha256'].items() if not (root / p).is_file() or sha(root / p) != digest]
commands = []
for p in sorted(run.glob('*.json')):
    data = json.loads(p.read_text())
    if isinstance(data, dict) and isinstance(data.get('command'), list):
        commands.append({'receipt': p.name, **data})
suites = []
container = run / 'container'
for p in sorted(container.glob('*.json')):
    if not (p.name.startswith('core-') or p.name in ['smoke-results.json', 'apache-boundaries.json', 'launch-readonly.json', 'launch-readonly-repeat.json']):
        continue
    data = json.loads(p.read_text())
    results = data.get('results', [])
    if not results or not all(isinstance(r, dict) for r in results):
        continue
    if p.name == 'core-verification-run.json':
        continue  # stage outcomes are not additional assertions
    passed = sum(r.get('status') == 'PASS' or (r.get('status') == 200 and r.get('success') is True) for r in results)
    suites.append({'suite': p.stem, 'total': len(results), 'passed': passed, 'failed': len(results) - passed,
                   'failures': [r for r in results if not (r.get('status') == 'PASS' or (r.get('status') == 200 and r.get('success') is True))]})
data = {'recorded_at': datetime.now(timezone.utc).isoformat(), 'artifact_run': run.name, 'git_head_at_start': initial['git_head'],
        'scope': 'First checkpoint only; isolated synthetic Docker tests. No production access/deployment or launch acceptance.',
        'historical_evidence': history, 'preexisting_file_drift_since_snapshot': drift, 'commands': commands, 'suites': suites,
        'host_php_syntax': {k: v for k, v in json.loads((run / 'baseline-php-syntax.json').read_text()).items() if k != 'results'},
        'host_typescript_errors': len(re.findall(r'error TS\d+', (run / 'baseline-typescript.log').read_text())),
        'host_source_lint': (run / 'baseline-source-lint.log').read_text().split('problems (')[-1].split(')')[0],
        'host_full_lint': (run / 'baseline-lint.log').read_text().split('problems (')[-1].split(')')[0],
        'audit': json.loads((run / 'baseline-audit.log').read_text())['metadata']['vulnerabilities']}
core = [s for s in suites if s['suite'].startswith('core-') or s['suite'] == 'smoke-results']
data['historical_core_set_reproduction'] = {k: sum(s[k] for s in core) for k in ['total', 'passed', 'failed']}
if (container / 'run.json').exists():
    data['container_gates'] = json.loads((container / 'run.json').read_text())
if (container / 'run-remaining.json').exists():
    data['remaining_gates'] = json.loads((container / 'run-remaining.json').read_text())
if (run / 'lifecycle-verification.json').exists():
    data['lifecycle'] = json.loads((run / 'lifecycle-verification.json').read_text())
(run / 'checkpoint-summary.json').write_text(json.dumps(data, indent=2), encoding='utf-8')
(root / 'docs/audits/2026-11-11-CHECKPOINT-VERIFICATION.json').write_text(json.dumps(data, indent=2), encoding='utf-8')
print(json.dumps({'historical_files': len(history), 'historical_unchanged': all(h['unchanged'] for h in history), 'preexisting_changed_files': drift, 'suites': [{k: v for k, v in s.items() if k != 'failures'} for s in suites]}, indent=2))
if not all(h['unchanged'] for h in history):
    raise SystemExit('Historical evidence changed; investigate before reporting')
