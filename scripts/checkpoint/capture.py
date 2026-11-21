"""Non-destructive command capture for the November checkpoint (no credential output)."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]


def stamp():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def create_run():
    run = ROOT / 'storage' / 'checkpoints' / stamp()
    run.mkdir(parents=True, exist_ok=False)
    status = subprocess.check_output(['git', 'status', '--porcelain=v1'], cwd=ROOT, text=True)
    names = subprocess.check_output(['git', 'ls-files', '-co', '--exclude-standard'], cwd=ROOT, text=True).splitlines()
    files = {}
    for name in sorted(set(names)):
        path = ROOT / name
        if path.is_file() and not name.startswith(('storage/', 'config/')) and '.env' not in path.name:
            files[name] = sha(path)
    history = {p.relative_to(ROOT).as_posix(): sha(p) for p in (ROOT / 'docs/audits').glob('2026-11-10-*') if p.is_file()}
    data = {'created_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'git_head': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
            'git_status': status.splitlines(), 'source_sha256': files, 'historical_sha256': history,
            'scope': 'New isolated synthetic Docker checkpoint; no production access'}
    (run / 'initial-state.json').write_text(json.dumps(data, indent=2), encoding='utf-8')
    print(run)
    return run


def capture(run, name, command):
    # Interrupted and completed receipts are evidence; a retry needs a new label.
    if (run / (name + '.log')).exists() or (run / (name + '.json')).exists():
        raise FileExistsError('Existing checkpoint receipt preserved; choose a new label: ' + name)
    start = time.monotonic()
    with (run / (name + '.log')).open('xb') as log:
        result = subprocess.run(command, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, env=os.environ.copy())
    record = {'command': command, 'exit_code': result.returncode,
              'duration_seconds': round(time.monotonic() - start, 3),
              'recorded_at': datetime.datetime.now(datetime.timezone.utc).isoformat()}
    with (run / (name + '.json')).open('x', encoding='utf-8') as receipt:
        json.dump(record, receipt, indent=2)
    print(name + ': exit ' + str(result.returncode), flush=True)
    return result.returncode


if __name__ == '__main__':
    if sys.argv[1] == 'init':
        create_run()
    else:
        sys.exit(capture(Path(sys.argv[1]), sys.argv[2], sys.argv[3:]))
