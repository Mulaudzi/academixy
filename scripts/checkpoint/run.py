"""Scoped Docker lifecycle; down retains all database volumes and host evidence."""
from pathlib import Path
import json
import re
import subprocess
import sys
from capture import ROOT, capture

run = Path(sys.argv[1]).resolve()
action = sys.argv[2]
if run.parent != ROOT / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Refusing a directory outside the checkpoint allowlist')
project = 'academixy-checkpoint-' + run.name.lower()
compose = ['docker', 'compose', '-p', project, '--env-file', str(run / 'compose.env'), '-f', 'docker/checkpoint/compose.yaml']
commands = {
    'phase3c': compose + ['--profile','verify','run','--rm','--no-deps','tests','node','scripts/checkpoint3c/runner.mjs'],
    'preflight3': compose + ['--profile','verify','run','--rm','--no-deps','tests','node','scripts/checkpoint3/preflight-runner.mjs'],
    'baseline3': compose + ['--profile','verify','run','--rm','--no-deps','tests','node','scripts/checkpoint3/baseline-runner.mjs'],
    'phase3a': compose + ['--profile','verify','run','--build','--rm','tests','node','scripts/checkpoint/container-runner.mjs','--phase3a'],
    'build': compose + ['--profile', 'verify', 'build'],
    'up': compose + ['up', '-d', 'web', 'db', 'init', 'capture'],
    'verify': compose + ['--profile', 'verify', 'run', '--build', '--rm', 'tests'],
    'migration-tests': compose + ['run', '--rm', '--no-deps', 'init', 'php', '/opt/checkpoint/migration-tests.php'],
    'recover-main': compose + ['run', '--rm', '--no-deps', 'init', 'php', '/opt/checkpoint/recover-main.php'],
    'upgrade-successor': compose + ['--profile', 'verify', 'run', '--rm', '--no-deps', 'tests', 'php', 'scripts/checkpoint2/upgrade-successor.php'],
    'upgrade-main': compose + ['--profile', 'verify', 'run', '--rm', '--no-deps', 'tests', 'php', 'scripts/checkpoint2/upgrade-main.php'],
    'canonical-upgrade': compose + ['--profile', 'verify', 'run', '--rm', '--no-deps', 'tests', 'php', 'scripts/checkpoint2/migrate.php'],
    'matrix': compose + ['--profile', 'verify', 'run', '--rm', '--no-deps', 'tests', 'php', 'scripts/checkpoint2/permission-matrix.php'],
    'fresh-smoke': compose + ['--profile', 'verify', 'run', '--build', '--rm', 'tests', 'node', 'scripts/checkpoint/container-runner.mjs', '--fresh-smoke'],
    'phase2b': compose + ['--profile', 'verify', 'run', '--build', '--rm', 'tests', 'node', 'scripts/checkpoint/container-runner.mjs', '--phase2b'],
    'phase2a': compose + ['--profile', 'verify', 'run', '--build', '--rm', 'tests', 'node', 'scripts/checkpoint/container-runner.mjs', '--phase2a'],
    'storage': compose + ['exec', '-T', 'web', 'php', '/opt/checkpoint/storage-http.php'],
    'remaining': compose + ['--profile', 'verify', 'run', '--build', '--rm', 'tests', 'node', 'scripts/checkpoint/container-runner.mjs', '--remaining'],
    'launch-probes': compose + ['--profile', 'verify', 'run', '--build', '--rm', '-e', 'CHECKPOINT_PROBE_REPEAT=1', 'tests', 'node', 'scripts/checkpoint/launch-readonly.mjs'],
    'inspect': compose + ['--profile', 'verify', 'run', '--rm', '--no-deps', 'tests', 'php', 'scripts/checkpoint/inspect.php'],
    'status': compose + ['ps', '-a'],
    'logs': compose + ['logs', '--no-color'],
    'retain-check': compose + ['run', '--rm', '--no-deps', 'init'],
    'refusal-check': compose + ['run', '--rm', '--no-deps', '-e', 'CHECKPOINT_RUN=deliberately-wrong-synthetic-marker', 'init'],
    'restart': compose + ['restart', '--no-deps', 'web'],  # Ordered implementation below.
    'rejoin': compose + ['stop', 'init', 'db'],
    'down': compose + ['down'],
}
if action not in commands:
    raise SystemExit('Unknown lifecycle action')
numbers = [int(p.stem.rsplit('-', 1)[1]) for p in run.glob('docker-' + action + '-*.log') if p.stem.rsplit('-', 1)[1].isdigit()]
number = max(numbers, default=0) + 1
if action in ['phase2a','phase2b','fresh-smoke','phase3a','preflight3','phase3c']:
    offset = commands[action].index('tests')
    commands[action][offset:offset] = ['-e', 'CHECKPOINT_ATTEMPT=' + action + '-' + str(number)]
if action == 'restart':
    exit_code = capture(run, 'docker-restart-stop-' + str(number), compose + ['stop', 'init', 'db'])
    if exit_code == 0:
        exit_code = capture(run, 'docker-restart-web-' + str(number), compose + ['restart', '--no-deps', 'web'])
    if exit_code == 0:
        exit_code = capture(run, 'docker-restart-' + str(number), compose + ['up', '-d', 'db', 'init', 'capture'])
else:
    exit_code = capture(run, 'docker-' + action + '-' + str(number), commands[action])
if action == 'rejoin' and exit_code == 0:
    exit_code = capture(run, 'docker-rejoin-start-' + str(number), compose + ['up', '-d', 'db', 'init', 'capture'])
if action == 'up' and exit_code == 0:
    # Never start/rebuild dependent test services while bootstrap still owns schema DDL.
    exit_code = capture(run, 'docker-up-initwait-' + str(number), [sys.executable, 'scripts/checkpoint/wait-init.py', str(run)])
    if exit_code == 0:
        exit_code = capture(run, 'docker-up-health-' + str(number), compose + ['up', '-d', '--wait', 'web', 'db', 'capture'])
    else:
        capture(run, 'docker-up-init-failure-' + str(number), compose + ['logs', '--no-color', 'init'])
if action == 'restart' and exit_code == 0:
    exit_code = capture(run, 'docker-restart-health-' + str(number), compose + ['up', '-d', '--wait', 'web', 'db'])
if action == 'storage':
    source = run / 'runtime/checkpoint-2a-storage.json'
    if source.exists():
        (run / 'container' / ('storage-' + str(number) + '.json')).write_bytes(source.read_bytes())
sys.exit(exit_code)
