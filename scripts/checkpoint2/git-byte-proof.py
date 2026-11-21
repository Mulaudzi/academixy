"""Verify Git filters preserve accepted migration bytes, without staging or committing anything."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint path')
manifest=json.loads((root/'api/database/canonical-manifest.json').read_text())
names={'api/database/'+k for e in manifest['migrations']for k in [e['file'],*e.get('dependencies',{})]}|{'api/database/canonical-baseline.json'}
names|={e['source']for e in json.loads((root/'api/database/canonical-provenance.json').read_text())['tables']}
results=[]
for name in sorted(names):
    filtered=subprocess.check_output(['git','hash-object','--path='+name,name],cwd=root,text=True).strip()
    raw=subprocess.check_output(['git','hash-object','--no-filters',name],cwd=root,text=True).strip()
    results.append({'file':name,'status':'PASS'if filtered==raw else'FAIL','sha256':hashlib.sha256((root/name).read_bytes()).hexdigest(),'git_filtered_object':filtered,'git_raw_object':raw})
data={'scope':'Git clean filters preserve exact pinned/provenance source bytes; no staging, commit or content changes','results':results}
with(run/'git-byte-preservation.json').open('x')as f:json.dump(data,f,indent=2)
print(str(len(results))+' byte-preservation checks; '+str(sum(r['status']!='PASS'for r in results))+' failed')
raise SystemExit(any(r['status']!='PASS'for r in results))
