"""Identify this checkpoint's source changes without exposing file contents or conflating earlier dirty work."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint path')
before=json.loads((run/'initial-state.json').read_text())['source_sha256']
names=set(subprocess.check_output(['git','ls-files','-co','--exclude-standard'],cwd=root,text=True).splitlines())
after={p:hashlib.sha256((root/p).read_bytes()).hexdigest()for p in names if(root/p).is_file() and not p.startswith(('storage/','config/')) and '.env'not in Path(p).name}
changes=[{'file':p,'change':'added'if p not in before else'deleted'if p not in after else'modified','before_sha256':before.get(p),'after_sha256':after.get(p)}for p in sorted(set(before)|set(after))if before.get(p)!=after.get(p)]
result={'comparison':'Actual source SHA256 versus start-of-checkpoint snapshot, not HEAD; pre-existing dirty work is excluded','initial_head':json.loads((run/'initial-state.json').read_text())['git_head'],'changes':changes,'count':len(changes)}
with(run/'checkpoint2-changed-files.json').open('x')as f:json.dump(result,f,indent=2)
dest=root/'docs/audits/2026-11-12-CHECKPOINT-2-CHANGED-FILES.md'
with dest.open('x',encoding='utf-8')as f:
    f.write('# Checkpoint 2 changed-file inventory\n\nCompared byte hashes with `storage/checkpoints/20261111T203320Z/initial-state.json`, including files already dirty at the start. Unchanged pre-existing work is excluded. No private environment/FTP contents or generated storage artifacts are included. Full before/after hashes are retained in `checkpoint2-changed-files.json`.\n\n')
    f.write('| Change | File |\n|---|---|\n')
    for c in changes:f.write('| '+c['change']+' | `'+c['file']+'` |\n')
    f.write('\nThis inventory document is generated after the hash comparison and is an additional new file. Raw receipts, synthetic backups and retained volumes are evidence outside this source list. No commit was made.\n')
print(str(len(changes))+' source changes plus generated inventory document')
