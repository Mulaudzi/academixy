"""Prepare only synthetic secrets and an isolated Compose project, never host .env files."""
from pathlib import Path
import re
import secrets
import sys

ROOT = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1]).resolve()
if run.parent != ROOT / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Expected a checkpoint directory under repository storage/checkpoints')
for name in ['runtime', 'runtime/private-uploads', 'runtime/mail', 'runtime/rate-limit', 'providers', 'container', 'secrets']:
    (run / name).mkdir(parents=True, exist_ok=True)
for name in ['root-db-password', 'runtime-db-password', 'migration-db-password', 'jwt-secret']:
    path = run / 'secrets' / name
    if not path.exists():
        path.write_text(secrets.token_hex(32), encoding='utf-8')
        path.chmod(0o600)
project = 'academixy-checkpoint-' + run.name.lower()
(run / 'compose.env').write_text('CHECKPOINT_RUN=' + run.name + '\nARTIFACTS_DIR=' + run.as_posix() + '\nCOMPOSE_PROJECT_NAME=' + project + '\n', encoding='utf-8')
print('Prepared isolated project ' + project + '; generated secrets were not printed.')
