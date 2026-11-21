"""Repeat guarded photo rollback proof; always remove the exact synthetic trigger."""
from pathlib import Path
import re,sys
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps']
probe=lambda action:capture(run,'photo-failure-'+action,compose+['tests','node','scripts/autonomous/photo-failure.mjs',action])
fixture=lambda action:capture(run,'photo-failure-'+action,compose+['-v',str(root/'scripts/autonomous/photo-failure.php')+':/opt/academixy/scripts/autonomous/photo-failure.php:ro','init','php','/opt/academixy/scripts/autonomous/photo-failure.php',action])
if probe('prepare'):raise SystemExit(1)
if fixture('install'):raise SystemExit(1)
try:
    result=probe('verify')
finally:
    removed=fixture('remove')
if result or removed:raise SystemExit(1)
raise SystemExit(probe('recover'))
