"""Wait for this exact in-session regression, then advance to supported-workflow gates."""
from pathlib import Path
import datetime,json,re,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid isolated run')
deadline=time.monotonic()+2700;path=run/'checkpoint6-regression-1.json'
while time.monotonic()<deadline:
 try:status=json.loads(path.read_text(encoding='utf8'))['status']
 except(FileNotFoundError,json.JSONDecodeError):status='RUNNING'
 if status=='PASS':raise SystemExit(subprocess.run([sys.executable,'scripts/autonomous/verify-supported.py',str(run)],cwd=ROOT).returncode)
 if status=='FAILED':raise SystemExit('Original regression failed; preserved receipt requires diagnosis before advancing')
 time.sleep(5)
raise SystemExit('Bounded gate wait expired; no test or mutation was started')
