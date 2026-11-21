import concurrent.futures
import json
from pathlib import Path
import subprocess
import sys

files = [p for p in Path('api').rglob('*.php') if 'vendor' not in p.parts and 'uploads' not in p.parts]
def check(path):
    r = subprocess.run(['php', '-l', str(path)], capture_output=True, text=True)
    return {'file': path.as_posix(), 'exit_code': r.returncode, 'output': r.stdout + r.stderr}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(check, files))
Path('/artifacts/php-syntax.json').write_text(json.dumps({'scope': 'PHP files shipped in the runtime image; full source also checked separately on host', 'results': results}, indent=2))
print(str(len(results)) + ' runtime PHP files; ' + str(sum(r['exit_code'] != 0 for r in results)) + ' failed')
sys.exit(int(any(r['exit_code'] != 0 for r in results)))
