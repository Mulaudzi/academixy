"""Hash explicit frozen source archives; ignored nested Git folders cannot supply an empty proof."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
first=root/'storage/checkpoints'/json.loads((run/'batch-provenance.json').read_text())['batch_start_run'];proof={}
for kind,reference,key in [('baseline9',first/'initial-state.json','source_sha256'),('legacy7',root/'storage/checkpoints/20261112T195052Z/legacy-provenance.json','source_archive_sha256')]:
 meta=json.loads((run/(kind+'-provenance.json')).read_text());source=Path(meta['source']);pins=json.loads(reference.read_text())[key]
 if len(pins)<1000:raise SystemExit('Incomplete archive pin set refused')
 drift=[p for p,h in pins.items()if not(source/p).is_file()or hashlib.sha256((source/p).read_bytes()).hexdigest()!=h];proof[kind]={'passed':not drift,'reference':str(reference),'pin_field':key,'files':len(pins),'source_root':str(source),'source_sha256':pins,'drift':drift};print(kind+': '+str(len(pins))+' pinned files; '+str(len(drift))+' drift',flush=True)
 if drift:raise SystemExit('Frozen source drift; preserve and investigate')
n=1
while(run/('frozen-source-archive-proof-'+str(n)+'.json')).exists():n+=1
with(run/('frozen-source-archive-proof-'+str(n)+'.json')).open('x')as f:json.dump(proof,f,indent=2)
