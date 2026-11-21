"""Bounded synthetic-run provenance, retained-volume teardown proof and final handoff."""
from pathlib import Path
import datetime, hashlib, json, re, subprocess, sys

root = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1]).resolve()
action = sys.argv[2]
if run.parent != root / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Invalid isolated checkpoint scope')
project = 'academixy-checkpoint-' + run.name.lower()
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def write(p, value):
    with p.open('x', encoding='utf-8') as f:
        if isinstance(value, str):
            f.write(value)
        else:
            json.dump(value, f, indent=2)

def execute(command):
    result = subprocess.run(command, cwd=root, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if result.returncode:
        raise RuntimeError('Read-only provenance command failed: ' + command[0])
    return result.stdout.strip()

if action == 'snapshot':
    proof = read(run / 'autonomous-final-source-proof.json')
    command = ['docker', 'exec', project + '-web-1', 'php', '-r', '$out=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator("/opt/academixy/api"))as$p)if($p->isFile()&&$p->getExtension()==="php")$out["api/".substr($p->getPathname(),strlen("/opt/academixy/api/"))]=hash_file("sha256",$p->getPathname());echo json_encode($out);']
    runtime = json.loads(execute(command))
    # Only original first-party API inputs; installed vendor libraries are outside this proof.
    current = {p: runtime.get(p) for p in proof['host_sha256']}
    host = {p: sha(root / p) for p in current}
    write(run / 'api-source-handoff.json', {'matched': current == host, 'files': len(host), 'host_sha256': host, 'runtime_sha256': current, 'command': command})
    if current != host:
        raise SystemExit('API runtime drift')
    images = {}
    for name in [project + '-web', project + '-tests', 'academixy-checkpoint-20261112t092705z-tests']:
        images[name] = execute(['docker', 'image', 'inspect', '--format', '{{.Id}}', name])
    gd = execute(['docker', 'exec', project + '-web-1', 'php', '-r', 'echo json_encode(["php"=>PHP_VERSION,"gd"=>gd_info(),"gd_sha256"=>hash_file("sha256",ini_get("extension_dir")."/gd.so")]);'])
    versions = execute(['docker', 'run', '--rm', '--network', 'none', '--entrypoint', 'node', project + '-tests', '-e', 'console.log(JSON.stringify({node:process.version,playwright:require("@playwright/test/package.json").version,vite:require("vite/package.json").version}));'])
    write(run / 'runtime-provenance.json', {'images': images, 'web': json.loads(gd), 'runner': json.loads(versions), 'scope': 'No environment values inspected; cached browser stack with current application and rebuilt GD; cold path not certified'})
    print('Fresh API source and image/runtime provenance recorded')
elif action == 'retention':
    ids = ['20261111T170409Z','20261111T203320Z','20261111T232744Z','20261111T233259Z','20261111T233652Z','20261112T062248Z','20261112T081608Z','20261112T092705Z',run.name]
    rows = []
    for identifier in ids:
        command = ['docker','volume','ls','-q','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]
        volumes = execute(command).split()
        rows.append({'checkpoint': identifier, 'volumes': volumes, 'command': command, 'passed': len(volumes) == 1})
    containers = execute(['docker','ps','-aq','--filter','label=com.docker.compose.project='+project]).split()
    record = {'passed': all(r['passed'] for r in rows) and not containers, 'checkpoints': rows, 'current_project_containers': containers, 'scope': 'Only current project containers/network removed, without --volumes; all nine checkpoint database volumes retained'}
    write(run / 'retained-volumes-final.json', record)
    print(json.dumps({'passed': record['passed'], 'volumes': len(rows), 'containers': len(containers)}))
    if not record['passed']:
        raise SystemExit(1)
elif action == 'publish':
    gate = read(run / 'gates/autonomous-b1-verified.json')
    retention = read(run / 'retained-volumes-final.json')
    if gate['status'] != 'PASS' or not retention['passed']:
        raise SystemExit('Passing gate and retained teardown required')
    prefix = root / 'docs/audits/2026-11-12-AUTONOMOUS-3H'
    verification = {'status': 'PASS_WITH_LIMITATIONS', 'scope': 'One bounded nonfinancial private-photo batch after completed checkpoint 3C; local synthetic evidence only', 'window': read(run / 'autonomous-window.json'), 'evidence': run.relative_to(root).as_posix(), 'gate': gate, 'retention': retention, 'runtime': read(run / 'runtime-provenance.json'), 'release_ready': False, 'deployed': False}
    write(Path(str(prefix) + '-VERIFICATION.json'), verification)
    report = '''# Academixy: autonomous three-hour follow-on

Local functional acceptance passed with limitations. This is not staging/production readiness or certification of every feature. No deployment occurred. Finance, fees, payments, payroll, email, SMS and messaging implementation remained excluded. Only synthetic isolated Docker data was used.

The authorized window was 2026-11-12 11:03:57–14:03:57 UTC (13:03:57–16:03:57 Johannesburg). Checkpoint 3C was completed before this window. This window delivered one substantial private-account-photo batch, regression verification, build/evidence hardening and a documented handoff. Slow cold package transport consumed substantial time; additional feature batches were not attempted near the deadline.

## Implemented

- Account settings now uses a dedicated self-photo endpoint that actually persists the current private photo. Upload succeeds independently of the unrelated information Save button; unsaved text stays unsaved. Cancel makes no upload. Upload/save controls serialize and late results after logout cannot restore the old profile or show a success toast.
- Both middleware layers permit the narrowly scoped own-avatar operation. Other-user uploads, foreign schools, forged ownership/public flags and ordinary-user general-upload access remain denied. The new authenticated download route serves only the current managed photo to its owner or existing authorized school readers.
- Real PNG/JPEG/GIF/WebP files are decoded and normalized to a maximum 512px PNG, with 5 MiB and 4096px input limits. GIF uses its first frame. New private bytes, metadata and users.avatar are handled transactionally; replacements retire the previous managed photo. General profile updates cannot overwrite the photo link with stale/arbitrary URLs. No destructive schema migration was added.
- Local PHP/GD now supports JPEG and WebP. The cached runner replaces its entire inherited dist directory, preventing stale hashed assets from surviving a frontend replacement. Docker package operations have finite timeouts/retries; their cold path still requires independent verification.
- Evidence capture refuses existing logs/receipts and preserves real nonzero command exits.

Implementation: api/controllers/UploadController.php, UserManagementController.php; api/services/UploadPathService.php; api/middleware/{ApplicationContractScope,CoreScope}.php; api/routes/api.php; src/lib/api.ts; src/components/settings/UserAccountSettings.tsx. Synthetic helpers are in scripts/autonomous; container changes are in docker/checkpoint and .dockerignore. See the exact changed-file manifest, measured against the dirty starting tree, not HEAD.

## Verified results

| Check | Actual result |
|---|---|
| Application, tooling and test TypeScript | All pass, zero errors |
| ESLint | Zero errors, 21 retained warnings |
| First-party PHP syntax | 97/97 |
| Production build and dependency audit | Pass; zero locked dependency advisories |
| Original core verification | 213/213 assertions, all 17 stages |
| Security / module isolation / Apache boundaries | 193 / 24 / 20, all pass |
| Storage / migration-recovery scenarios | 29 / 19, all pass |
| Navigation / user-room SQL / malformed JSON | 24 / 30 / 3, all pass |
| Original browser suite | 108/108 across Chromium, Firefox and WebKit; zero skipped/flaky/unexpected |
| Preserved 3C focused checks | 9 lifecycle + 1 role + 12 action + 4 profile-browser cases, all pass |
| Supplemental user archive | 1 pass |
| New photo API and SQL | 20/20; all nine own-user roles, four formats, isolation, validation, replacement and concurrency |
| New actual compiled photo UI | 9/9; staff, driver and parent, cancel/reload/replacement/validation/committed-response interruption |
| Genuine database failure and recovery | Failure preserves old link/row/files and removes newly written file; removing the guarded synthetic trigger restores upload |
| Evidence protection | 3/3, including duplicate-command prevention and real exit 7 preservation |
| Build bounds probes | apt configuration parses; real child deadline exits 124 as expected |
| Source/payload identity | 97 PHP inputs and 323 app/test inputs match; complete 64-file served frontend matches final runner |

The nine API roles do not imply every role/format/browser combination was tested. The photo browser cases run Chromium; the preserved 108-test suite covers all three engines. Counts above overlap and must not be summed into an independent feature count. Existing test assertions, package locks, TypeScript/ESLint/Playwright configuration, migrations and previous audit reports were preserved byte-for-byte.

## Evidence and reproducibility

Evidence root: storage/checkpoints/20261112T110533Z. `gates/autonomous-b1-verified.json` is the final passing gate. Exact executed commands, exits, durations and logs are in each outer receipt, container/phase3a-1/run-phase3a.json, autonomous-regression-phase3a-1.json and container/phase3c-1/runner.json. New scenarios are under container/avatar-api-2, container/avatar-browser-2 and container/photo-failure-*.json. runtime-provenance.json records actual image IDs and software/GD versions without secrets. original-source/ and its manifest retain 776 starting inputs. final-handoff.json checks the final manifest and preservation.

The canonical cold browser build stalled on package transport and was interrupted. Its failed receipt is retained. A previously verified Playwright 1.57 browser stack was reused, with current source and the actual rebuilt PHP/GD module. The current web/init images were built normally. No core persistence was mocked. The subsequent timeout-hardened cold dependency path was not rerun: parser/deadline probes are narrower evidence. A clean cold build is therefore an outstanding release blocker.

Use scripts/checkpoint/run.py to prepare a NEW synthetic run; do not reuse these receipt names or initialize an existing database. Normal entry points remain the canonical Compose runner. scripts/autonomous/regress.py deliberately uses the explicitly built cached runner without rebuilding; scripts/autonomous/run.py runs the new photo scenarios. CachedRunner.Dockerfile requires explicit verified CACHED_RUNNER and TESTED_WEB image inputs. The failure trigger helper is CLI-only, checkpoint-marker/subject/database guarded, and its trigger was removed before teardown. Never point these helpers at live data.

All failures remain visible: the initial legacy-route assumption, ordinary-user photo 403 until both scope guards were updated, multipart route.fetch forwarding failure corrected in the browser test using the genuine fetch/response, sanitized error-text assertion correction, invalid cached-image FROM argument, interrupted canonical build, and inherited stale asset gate failure. The final cached image removed the unused inherited asset; actual app/backend source did not change after the passing regressions. No check was disabled to obtain success.

The 3C narrative incorrectly described legacy POST /api/upload as unsupported and named the route registry incorrectly. The alias is registered and can store a file, but did not set users.avatar. api/routes/api.php is the real registry. Original reports are preserved; docs/audits/2026-11-12-CHECKPOINT-3C-ERRATA.md records this correction.

## Limits and next work

The complete 3C action inventory remains the baseline; this report adds bounded evidence for the private-photo workflow, not blanket acceptance of its surrounding modules. Remaining warnings, UI-only actions, unsupported transportation/provider paths and untested contracts remain unresolved. Ordered work is in the companion BACKLOG.md.

Nine historical/current checkpoint database volumes are retained. Only this run's containers and network were stopped, without deleting volumes. Production configuration and real credentials were not changed. The retained data, logs and snapshots are private local evidence and must not be published wholesale.
'''
    write(Path(str(prefix) + '.md'), report)
    backlog = '''# Ordered remaining work

Severity describes launch risk; excluded modules require an explicit scope decision rather than an assumed pass. Preserve the full checkpoint-3C backlog/action inventory alongside this delta.

| Priority | Exact files / area | Acceptance criteria |
|---|---|---|
| P0 | docker/checkpoint/Dockerfile, CachedRunner.Dockerfile, scripts/checkpoint/run.py | Fresh canonical cold build completes with bounded networking; repeat original integration/browser gates on that image and record provenance without cached fallback. |
| P0 | src/components/shared/ResourcePage.tsx and its actual callers; verify its current repository path before changes | Review request/form leases across identity, school, filter, modal and unmount changes. Real browser-held requests must prove no cross-school stale response or false mutation success; do not replace persistence with placeholders. |
| P0 | docs/audits/2026-11-12-CHECKPOINT-3C-ACTION-COVERAGE.json; src/pages/*, api/routes/api.php | Prioritize each remaining launch action, trace UI to role-scoped API/SQL and assert reload/readback. UI-only/static/provider actions remain explicitly incomplete. |
| P0 decision, implementation excluded | src/pages/{AccountingLedger,FeeStructures,Invoices,Payments,Payroll,BulkMessaging}.tsx; src/pages/Communications/*; corresponding controllers in prior inventory | Decide launch exclusions/visibility. No financial or provider readiness implied; implement only under later authorization with server-side contracts and separate evidence. |
| P1 | src/components/settings/UserAccountSettings.tsx | Recover gracefully when a legacy photo is missing/invalid instead of failing the entire profile. Verify actual blob errors, retry and identity interruption. |
| P1 | api/controllers/UploadController.php, api/services/UploadPathService.php | Decide photo removal, EXIF orientation and retention policy. Test quota boundary with concurrent general uploads, replace races, storage-denied/commit failures and hard process interruption. Current controlled INSERT rollback evidence does not prove crash recovery/orphan reconciliation. |
| P1 | Same photo files and scripts/autonomous/avatar-browser.mjs | Extend actual UI coverage to additional roles and engines; test accessibility/keyboard and image alpha/animated orientation behavior. No blanket nine-role/four-format/browser matrix claim. |
| P1 | src/pages/developer/AutomatedTestDashboard.tsx; six excluded business hook warnings listed in 3C | Repair unsafe conditional-hook design and scoped lifecycle separately; rerun meaningful lifecycle assertions. Do not add dependencies mechanically or disable rules. |
| P2 | Fourteen Fast Refresh warning locations in current lint output | Split component exports safely, preserve import contracts and rerun TS/lint/build/browser checks. |
| P2 | scripts/autonomous/gate.py, run.py, finish.py, photo-failure.php | Generalize named single-run acceptance inputs and document test-only runner lifecycle. Keep exclusive receipts, explicit image provenance and exact fixture restrictions. |

Next recommended batch: close the cold-build blocker, then investigate shared-resource and modal request lifetimes before expanding new features. Finance/payroll/messaging implementation stays excluded. Do not deploy based on this checkpoint.
'''
    # Resolve the shared-resource path from the actual checkout rather than inventing a location.
    candidates = list((root / 'src').rglob('ResourcePage.tsx'))
    if len(candidates) == 1:
        backlog = backlog.replace('src/components/shared/ResourcePage.tsx and its actual callers; verify its current repository path before changes', candidates[0].relative_to(root).as_posix() + ' and its callers')
    write(Path(str(prefix) + '-BACKLOG.md'), backlog)
    print('Published bounded report, verification and ordered backlog')
elif action == 'manifest':
    before = read(run / 'initial-state.json')['source_sha256']
    paths = execute(['git','ls-files','-co','--exclude-standard']).splitlines()
    excluded = {'docs/audits/2026-11-12-AUTONOMOUS-3H-CHANGED-FILES.json','docs/audits/2026-11-12-AUTONOMOUS-3H-CHANGED-FILES.md'}
    allowed = lambda p: not p.startswith(('storage/','config/')) and '.env' not in Path(p).name and '__pycache__' not in p and not p.endswith('.pyc') and p not in excluded
    changes = []
    for p in sorted(set(paths) | set(before)):
        if not allowed(p):
            continue
        after = sha(root / p) if (root / p).is_file() else None
        if before.get(p) != after:
            changes.append({'file':p,'change':'added' if p not in before else 'deleted' if after is None else 'modified','before_sha256':before.get(p),'after_sha256':after})
    record = {'scope':'Compared with the actual dirty post-3C starting tree, not HEAD; excludes private files, storage and Python caches','changes':changes,'count':len(changes),'additional_generated_files':sorted(excluded)}
    write(run / 'changed-files-final.json', record)
    write(root / sorted(excluded)[0], record)
    write(root / sorted(excluded)[1], '# Autonomous window changed files\n\nMeasured against the preserved dirty starting snapshot. Prior changes are not attributed to this batch. JSON companion contains exact before/after hashes.\n\n' + '\n'.join('- '+c['change']+': '+c['file'] for c in changes) + '\n\nThe two generated manifest files are listed separately to avoid recursive self-hashing.\n')
    print(str(len(changes)) + ' changed inputs plus two generated manifest files')
elif action == 'handoff':
    before = read(run / 'initial-state.json')['source_sha256']
    manifest = read(run / 'changed-files-final.json')
    protected = {p:h for p,h in before.items() if p.startswith(('docs/audits/','scripts/local/','tests/','api/database/')) and '__pycache__' not in p and not p.endswith('.pyc')}
    checks = {'manifest_current':all(sha(root/c['file']) == c['after_sha256'] if c['after_sha256'] else not (root/c['file']).exists() for c in manifest['changes']), 'historical_inputs_unchanged':all((root/p).is_file() and sha(root/p)==h for p,h in protected.items()), 'original_archive_preserved':all(sha(run/'original-source'/p)==h for p,h in read(run/'original-source-manifest.json').items()), 'gate_pass':read(run/'gates/autonomous-b1-verified.json')['status']=='PASS', 'retained_volumes':read(run/'retained-volumes-final.json')['passed'], 'no_project_containers':not execute(['docker','ps','-aq','--filter','label=com.docker.compose.project='+project])}
    for name in ['api-source-handoff.json','autonomous-verified-image-source-proof.json']:
        proof = read(run / name)
        checks[name] = proof['matched'] and all(sha(root/p)==h for p,h in proof['host_sha256'].items())
    result = subprocess.run(['git','diff','--check'],cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
    write(run/'final-diff-check.log', result.stdout+result.stderr)
    checks['diff_check'] = result.returncode == 0
    record = {'status':'PASS' if all(checks.values()) else 'FAIL','checks':checks,'protected_files':len(protected),'changed_files_including_manifests':manifest['count']+2,'generated_manifest_sha256':{p:sha(root/p) for p in manifest['additional_generated_files']},'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'release_ready':False,'deployed':False}
    write(run/'final-handoff.json',record)
    print(json.dumps(record,indent=2))
    if record['status']!='PASS':
        raise SystemExit(1)
else:
    raise SystemExit('Unknown action')
