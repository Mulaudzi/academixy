"""Real child execution verifies exclusive evidence, not a mock of the capture implementation."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
out=run/'capture-guards';out.mkdir(exist_ok=False);results=[]
assert capture(out,'first',[sys.executable,'-c','print("Actual first success")'])==0
results.append({'name':'Real success captured','status':'PASS'})
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
before={p.name:sha(p) for p in out.iterdir()}
try:
    capture(out,'first',[sys.executable,'-c','from pathlib import Path;Path('+repr(str(out/'must-not-exist'))+').write_text("unexpected")'])
except FileExistsError:pass
else:raise AssertionError('Duplicate command accepted')
assert before=={p.name:sha(p)for p in out.iterdir()}
results.append({'name':'Duplicate cannot execute or overwrite original evidence','status':'PASS'})
assert capture(out,'nonzero',[sys.executable,'-c','print("Actual failure");raise SystemExit(7)'])==7
assert json.loads((out/'nonzero.json').read_text())['exit_code']==7
results.append({'name':'Genuine nonzero exit retained','status':'PASS'})
with(run/'capture-guard-results.json').open('x')as f:json.dump({'scope':'Real local child commands, no application or DB operations','results':results},f,indent=2)
