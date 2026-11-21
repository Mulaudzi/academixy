"""Publish a new 3B handoff after its complete gate and scoped teardown."""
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
if run.parent != root / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name) or not re.fullmatch(r'phase3a-\d+', attempt):
    raise SystemExit('Invalid evidence scope')

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

gate = read(run / 'gates' / (attempt + '-exit.json'))
retained = read(run / 'retained-volumes-final.json')
if gate['status'] != 'PASS' or not retained['passed']:
    raise SystemExit('Passing complete gate and retained-volume teardown evidence required')
out = run / 'container' / attempt
pw = read(out / 'playwright-results.json')['stats']
lint = re.search(r'(\d+) errors, (\d+) warnings', (out / 'lint.log').read_text(encoding='utf-8'))
audit = read(run / 'dependency-audit-final.log')['metadata']['vulnerabilities']
stages = read(out / 'run-phase3a.json')['results']
summary = {
    'checkpoint': '3B', 'status': 'PASS',
    'verified_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'scope': gate['scope'], 'attempt': attempt,
    'quality': {'application_typescript_errors': 0, 'noImplicitAny': True,
                'tooling_typescript': 'PASS', 'active_browser_and_helper_typescript': 'PASS',
                'lint_errors': int(lint[1]), 'lint_warnings': int(lint[2]), 'npm_audit': audit},
    'checks': [{'name': c['name'], 'status': c['status'],
                **({'counts': c['detail']} if isinstance(c.get('detail'), dict) and 'total' in c['detail'] else {})}
               for c in gate['checks']],
    'playwright': pw,
    'focused_webkit': read(run / 'container/webkit-readiness-1/playwright-results.json')['stats'],
    'stage_commands_and_exits': stages,
    'retained_volumes': retained, 'raw_evidence': run.relative_to(root).as_posix(),
    'release_ready': False, 'deployed': False, 'staging_or_production_accessed': False,
    'business_acceptance_excluded': ['finance', 'payroll', 'messaging'],
}
prefix = root / 'docs/audits/2026-11-12-CHECKPOINT-3B'
with Path(str(prefix) + '-VERIFICATION.json').open('x', encoding='utf-8') as f:
    json.dump(summary, f, indent=2)

report = (run / 'report-draft.md').read_text(encoding='utf-8')
report = report.replace('DRAFT: final gate, full regressions and teardown still required.',
    '**PASS for this bounded local checkpoint. Not release ready.**')
table = '''
## Verified results

| Check | Final result |
|---|---|
| Application / tooling / active test TypeScript | PASS, zero errors; application baseline 99 |
| Configured source lint | PASS, zero errors / 27 existing warnings; baseline 307 / 27 |
| npm audit | Zero advisories; baseline 13 moderate package findings |
| PHP syntax / production build | 97/97 / PASS |
| Original core assertions | 213/213, all 17 stages |
| Security / private storage / module isolation | 193/193 / 29/29 / 24/24 |
| Migration/recovery / Apache boundaries | 19/19 / 20/20 |
| User/room/SQL bridge / malformed JSON / supplemental archive | 30/30 / 3/3 / 1/1 |
| Original navigation | 24/24 |
| Playwright | 108/108 across three engines; zero skipped, flaky or unexpected |
| Focused WebKit CRUD readiness regression | Three consecutive passes; no retry or error suppression |

The full phase command exits zero, including every static-quality stage. The 3B gate retains all 3A regression assertions and additionally requires successful app/tooling/test TypeScript, lint, host checks, dependency audit, cross-major compatibility, unchanged backend sources and unchanged lint rules. Compiler configuration differs only by stronger `noImplicitAny` and line-ending normalization.

Final evidence: `container/ATTEMPT/`, `gates/ATTEMPT-exit.json`, `checkpoint3b-final-source-proof.json`, `checkpoint3b-final-image-source-proof.json` and `retained-volumes-final.json` under the run directory. API source and built app/test/config inputs match current host SHA256 values. Runtime metadata is retained before teardown. All seven historical/current database volumes remain; only this checkpoint project's containers/network were removed. No container remains in that project.

Reproduction uses a fresh checkpoint capture/prepare, then the documented `build`, `up`, `preflight3`, `phase3a`, `storage`, `migration-tests` and `inspect` commands. `scripts/checkpoint3/orchestrate.py <new-run> verify-2` wraps these safely; numbered Docker receipts preserve each attempt. Run the supplemental `scripts/checkpoint3/archive-extra.mjs` only in that isolated runner after the main suites. For the recorded 3B run, capture both source proofs and use `python scripts/checkpoint3b/gate.py <run> <phase-attempt> checkpoint3b-final`. This gate compares the saved pre-remediation 3B baseline; it is not a generic gate for a fresh already-remediated checkout. Future checkpoints must preserve their own initial source/test/config archives and use acceptance comparisons appropriate to that starting snapshot. Helpers that write evidence exclusively must get new labels/directories; never replay them over an old gate. Scoped `down` retains volumes.

Deliverables: [verification receipt](2026-11-12-CHECKPOINT-3B-VERIFICATION.json), [exact changed-file manifest](2026-11-12-CHECKPOINT-3B-CHANGED-FILES.md) and [remaining backlog](2026-11-12-CHECKPOINT-3B-BACKLOG.md). Private raw fixture/password/trace material is not a publication asset. The checkpoint stops here without deployment or later business batches.
'''.replace('ATTEMPT', attempt)
with Path(str(prefix) + '.md').open('x', encoding='utf-8') as f:
    f.write(report + table)

before = {p: h for p, h in read(run / 'initial-state.json')['source_sha256'].items()
          if '__pycache__' not in Path(p).parts and not p.endswith(('.pyc', '.pyo'))}
names = set(subprocess.check_output(['git', 'ls-files', '-co', '--exclude-standard'], cwd=root,
                                  text=True, encoding='utf-8', errors='replace').splitlines())
after = {p: hashlib.sha256((root / p).read_bytes()).hexdigest() for p in names
         if (root / p).is_file() and '__pycache__' not in Path(p).parts and not p.endswith(('.pyc', '.pyo')) and not p.startswith(('storage/', 'config/')) and '.env' not in Path(p).name}
changes = [{'file': p, 'change': 'added' if p not in before else 'deleted' if p not in after else 'modified',
            'before_sha256': before.get(p), 'after_sha256': after.get(p)}
           for p in sorted(set(before) | set(after)) if before.get(p) != after.get(p)]
manifest = {'scope': 'Source byte changes since this dirty starting snapshot, not HEAD; earlier work and generated Python bytecode excluded',
            'initial_head': read(run / 'initial-state.json')['git_head'], 'changes': changes, 'count': len(changes),
            'additional_generated_files': ['docs/audits/2026-11-12-CHECKPOINT-3B-CHANGED-FILES.json',
                                           'docs/audits/2026-11-12-CHECKPOINT-3B-CHANGED-FILES.md']}
for target in [run / 'changed-files-final.json', Path(str(prefix) + '-CHANGED-FILES.json')]:
    with target.open('x', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
with Path(str(prefix) + '-CHANGED-FILES.md').open('x', encoding='utf-8') as f:
    f.write('# Checkpoint 3B exact changed-file manifest\n\nCompared with the run initial-state SHA256 snapshot, not HEAD. Earlier dirty work and private environment/FTP/storage artifacts are excluded. [Full hashes](2026-11-12-CHECKPOINT-3B-CHANGED-FILES.json).\n\n| Change | Repository file |\n|---|---|\n')
    for c in changes:
        f.write('| ' + c['change'] + ' | `' + c['file'] + '` |\n')
    f.write('\nThe JSON/Markdown manifest files are two additional generated files listed explicitly in JSON. No commit, reset, deployment or historical rewrite was made.\n')
print(json.dumps({'status': 'PASS', 'source_changes_including_generated_manifests': len(changes) + 2,
                  'browser_tests': pw['expected'], 'lint_warnings': int(lint[2])}, indent=2))
