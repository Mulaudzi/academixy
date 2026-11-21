"""Read-only evidence admission and local handoff; never starts services or changes data."""
from pathlib import Path
import datetime, hashlib, json, re, subprocess, sys

ROOT = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1]).resolve()
if run.parent != ROOT / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Exact synthetic checkpoint required')
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
rel = lambda p: p.relative_to(ROOT).as_posix()
def execute(command):
    return subprocess.check_output(command, cwd=ROOT, text=True, encoding='utf8', errors='replace').strip()
def write_once(path, data):
    with path.open('x', encoding='utf8') as f:
        json.dump(data, f, indent=2)

review_path = ROOT / 'storage/checkpoints/autonomous-final-source-review-20261113T010058Z/source-and-restore-review.json'
review = read(review_path)
manifest = review['application_manifest']
assert len(manifest) == 12
for name, item in manifest.items():
    assert sha(ROOT / name) == item['reviewed_current_sha256'], name
    assert sha(ROOT / item['original_receipt_path']) == item['original_sha256'], name
repair = review['legacy_repair']
assert sha(ROOT / repair['path']) == repair['current_sha256']
first = ROOT / 'storage/checkpoints/20261112T231811Z'
initial = read(first / 'initial-state.json')
allowed = set(manifest) | {repair['path']}
protected = {p: h for p, h in initial['source_sha256'].items() if p not in allowed}
drift = [p for p, h in protected.items() if not (ROOT / p).is_file() or sha(ROOT / p) != h]
assert not drift, drift
head = execute(['git', 'rev-parse', 'HEAD'])
assert head == initial['git_head']

checks = []
def admit(name, path, kind='results'):
    data = read(path)
    rows = data[kind]
    if name == 'core-baseline':
        assert rows and all(row.get('status') == 200 and row.get('success') is True for row in rows), name
    else:
        assert rows and all(row.get('status') == 'PASS' for row in rows), name
    item = {'name': name, 'status': 'PASS', 'assertions': len(rows), 'receipt': rel(path), 'sha256': sha(path)}
    checks.append(item)
    return item

assert read(run / 'checkpoint6-regression-1.json')['status'] == 'PASS'
assert read(run / 'supported-workflows-1.json')['status'] == 'FAILED'
assert read(run / 'supported-dispatch-continuation-1.json')['status'] == 'PASS'
for stage in read(run / 'supported-workflows-1.json')['stages'][:-1]:
    assert stage['exit_code'] == 0
assert len(read(run / 'supported-workflows-1.json')['stages']) == 15
for stage in read(run / 'supported-dispatch-continuation-1.json')['stages']:
    assert stage['exit_code'] == 0

phase = run / 'container/phase3a-1'
core_names = ['smoke-results'] + ['core-' + n for n in ['advanced','archive','auth','baseline','browser','built-browser','contracts','documents','forms','learning-browser','registration','role-browser','security','workflows']]
core = [admit(name, phase / (name + '.json')) for name in core_names]
assert sum(x['assertions'] for x in core) == 213
for name in ['checkpoint-2b-crud','checkpoint-2b-security','checkpoint3-contracts']:
    admit(name, phase / (name + '.json'))
for path in sorted((run / 'container/phase3c-1').glob('*results.json')):
    admit('phase3c-' + path.stem, path)
for name in ['api','sql','browser']:
    admit('checkpoint8-' + name, run / f'container/checkpoint8-{name}-1/results.json')
targeted = []
for folder in sorted((run / 'container').glob('engine-*')):
    candidates = list(folder.glob('*results.json'))
    if not candidates and (folder / 'results.json').exists():
        candidates = [folder / 'results.json']
    assert len(candidates) == 1, folder
    targeted.append(admit(folder.name, candidates[0]))
assert len(targeted) == 17 and sum(x['assertions'] for x in targeted) == 379

syntax = read(run / 'container/php-syntax.json')['results']
assert len(syntax) == 103 and all(x['exit_code'] == 0 for x in syntax)
quality = {}
for name in ['typescript','tooling-typescript','test-typescript','lint','build']:
    receipt = phase / (name + '.receipt.json')
    quality[name] = read(receipt)
    assert quality[name]['exit_code'] == 0
assert '21 problems (0 errors, 21 warnings)' in (phase / 'lint.log').read_text(encoding='utf8')
playwright = read(phase / 'playwright-results.json')['stats']
assert playwright['expected'] == 108 and not any(playwright[x] for x in ['unexpected','skipped','flaky'])
assert read(run / 'npm-audit-final-1.json')['exit_code'] == 0
audit_text = (run / 'npm-audit-final-1.log').read_text(encoding='utf8')
audit, _ = json.JSONDecoder().raw_decode(audit_text[audit_text.index('{'):])
assert audit['metadata']['vulnerabilities']['total'] == 0
runtime = read(run / 'final-runtime-proof.json')
assert runtime['status'] == 'PASS' and runtime['assets_matched'] and runtime['canonical_inputs_unchanged']
vendor = read(run / 'vendor-runtime-readback-2.json')
assert vendor['status'] == 'PASS' and vendor['files'] == 214 and vendor['syntax_files'] == 91
restore_pointer = read(run / 'runtime/candidate-restore-latest.json')
restoration = admit('actual-new-schema-and-media-restoration', run / 'runtime' / restore_pointer['results_file'])
restart = admit('coordinated-restart', run / 'container/checkpoint8-default-restart-1/results.json')
assert read(run / 'docker-down-1.json')['exit_code'] == 0

previous = read(ROOT / 'storage/checkpoints/20261112T212733Z/retained-volumes-final.json')['checkpoints']
identifiers = list(dict.fromkeys([row['checkpoint'] for row in previous] + ['20261112T231811Z','20261112T234657Z',run.name]))
retention = []
for identifier in identifiers:
    project = 'academixy-checkpoint-' + identifier.lower()
    volumes = execute(['docker','volume','ls','-q','--filter','label=com.docker.compose.project=' + project]).split()
    containers = execute(['docker','ps','-aq','--filter','label=com.docker.compose.project=' + project]).split()
    assert len(volumes) == 1 and not containers, identifier
    retention.append({'checkpoint': identifier, 'volumes': volumes, 'containers': containers})
write_once(run / 'retained-volumes-final.json', {'status':'PASS','scope':'Read-only inspection of21prior and3current batch projects; all24volumes retained, containers stopped without --volumes','checkpoints':retention})

record = {
    'status': 'PASS_WITH_OPEN_GATES', 'release_ready': False, 'deployed': False,
    'recorded_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'scope': 'Three local synthetic engineering batches; bounded existing-contract security, workflow and recovery evidence; not whole-platform acceptance',
    'git_head': head, 'dirty_start_preserved': True, 'evidence_root': rel(run),
    'application_manifest': manifest, 'legacy_test_setup_repair': repair,
    'protected_original_files': len(protected), 'unexpected_drift': drift,
    'source_review': rel(review_path), 'source_review_passed_checks': len(review['checks']),
    'original_recursive_regression': rel(run / 'checkpoint6-regression-1.json'),
    'failed_dispatch_preserved': rel(run / 'supported-workflows-1.json'),
    'positive_continuation': rel(run / 'supported-dispatch-continuation-1.json'),
    'core_assertions': 213, 'configured_playwright': playwright,
    'targeted_assertions': 379,
    'targeted_classification': {'real_api_sql':165, 'real_browser_workflow_assertions':123, 'component_http_boundary_assertions':84, 'csv_mixed_api_and_pure_encoder':7},
    'checks': checks, 'quality_commands': quality, 'application_php_syntax': 103,
    'lint_errors': 0, 'lint_warnings':21,
    'npm_audit': {'vulnerabilities':audit['metadata']['vulnerabilities'],'receipt':rel(run/'npm-audit-final-1.json'),'network':'standalone bridge; no mounts, env-file or provider credentials'},
    'php_vendor_proof': {'receipt':rel(run/'vendor-runtime-readback-2.json'),'files':214,'php_syntax_files':91,'version':vendor['php_version'],'clearance':False,'open_gates':['Unmaintained TCPDF6.x','No project Composer manifest/lock/reproducible PHP graph','Nonlocal PHPMailer/autoload absent; communications excluded']},
    'runtime_proof': {'receipt':rel(run/'final-runtime-proof.json'),'live_php':runtime['live_php_files'],'assets':runtime['asset_files'],'versions':runtime['versions'],'image_ids':runtime['image_ids']},
    'restoration': restoration, 'restart':restart, 'retained_volumes':len(retention),
    'policy_approvals':0, 'policy_decisions':42, 'publication_scenarios_accepted':0,
    'open_gates':['Publication/grading/privacy/identity decisions and separate implementation authorization','Complete role/action/persistence/recovery acceptance across remaining modules','Legacy fabricated/global helper metrics and unratified raw-result readers','PHP maintenance/dependency provenance packaging','Explicit release inclusion/exclusion and independent release review','21lint warnings and wider keyboard/mobile/performance acceptance'],
    'excluded_implementation':['finance','fees/payments/accounting','payroll','messaging/communications/providers'],
    'continuation': 'No process continues after this handoff; verify exact source and environment before any next batch.'
}
write_once(run / 'batch3-summary.json', record)
public = ROOT / 'docs/audits'
(public / 'AUTONOMOUS-LOCAL-VERIFICATION.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8')
print(json.dumps({k:record[k]for k in ['status','core_assertions','targeted_assertions','application_php_syntax','protected_original_files','unexpected_drift','retained_volumes','release_ready','deployed']},indent=2))
