"""Numbered, bounded local-only workflow evidence; never resets data or starts providers."""
from pathlib import Path
import datetime, hashlib, json, re, subprocess, sys
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/checkpoint'))
from capture import capture
run = Path(sys.argv[1]).resolve()
action = sys.argv[2]
allowed = {'baseline-browser': 'baseline-browser.mjs', 'student-search-probe': 'student-search-probe.mjs', 'student-search': 'student-search.mjs', 'student-class-projection': 'student-class-projection.mjs', 'assignment-total-input': 'assignment-total-input.mjs', 'assignment-browser': 'assignment-browser.mjs', 'assignment-contracts': 'assignment-contracts.mjs', 'admission-contracts': 'admission-contracts.mjs', 'admissions-browser': 'admissions-browser.mjs'}
if run.parent != ROOT / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name) or action not in allowed:
    raise SystemExit('Exact isolated run and bounded workflow action required')
assert (ROOT / 'scripts/workflowbatch' / allowed[action]).is_file()
n = 1
while (run / f'workflow-{action}-{n}.json').exists() or (run / f'workflow-{action}-{n}.log').exists():
    n += 1
label = f'workflow-{action}-{n}'
(run / 'container' / label).mkdir(exist_ok=False)
inputs = {}
for base in ['api', 'src', 'scripts/workflowbatch']:
    for path in (ROOT / base).rglob('*'):
        if path.is_file() and not any(part in ['vendor','__pycache__','uploads'] for part in path.parts) and not path.name.startswith('.env'):
            inputs[path.relative_to(ROOT).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
with (run / (label + '-inputs.json')).open('x', encoding='utf8') as f:
    json.dump(inputs, f, indent=2)
command = ['docker','compose','-p','academixy-checkpoint-' + run.name.lower(),'--env-file',str(run / 'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/' + label,'-v',str(ROOT / 'scripts/workflowbatch') + ':/workspace/scripts/workflowbatch:ro','tests','timeout','900','node','scripts/workflowbatch/' + allowed[action]]
raise SystemExit(capture(run, label, command))
