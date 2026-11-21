"""Export nonsecret verification evidence after running the local checks."""
import datetime
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def read(path):
    data = (ROOT / path).read_bytes()
    return data.decode('utf-16' if data.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig')


names = ['smoke', 'core-workflows', 'core-contracts', 'core-baseline', 'core-security',
         'core-auth', 'core-advanced', 'core-registration', 'core-documents',
         'core-archive', 'core-browser', 'core-forms', 'core-learning-browser',
         'core-role-browser', 'core-built-browser']
suites = []
for name in names:
    data = json.loads(read('storage/local/' + ('smoke-results' if name == 'smoke' else name) + '.json'))
    results = []
    for row in data['results']:
        status = row.get('status')
        if isinstance(status, int):
            status = 'PASS' if status == 200 and row.get('success') else 'FAIL'
        results.append({'name': row.get('name', row.get('route', row.get('path', 'Check'))), 'status': status})
    suites.append({'suite': name, 'recorded_at': data.get('at', data.get('checked_at')), 'results': results})
results = [row for suite in suites for row in suite['results']]
php = json.loads(read('storage/local/php-all-syntax.json'))
ts = read('storage/local/typescript-final.txt')


def lint_summary(name):
    return next((line.strip() for line in read('storage/local/' + name).splitlines() if 'problems (' in line), 'No findings')


evidence = {
    'recorded_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'scope': 'Local synthetic core checks; accounting and communications excluded. Latest affected suites rerun after fixes. No production acceptance or deployment.',
    'checks': {'total': len(results), 'passed': sum(r['status'] == 'PASS' for r in results), 'failed': sum(r['status'] != 'PASS' for r in results)},
    'build': {'status': 'PASS' if 'built in' in read('storage/local/build-final.txt') else 'FAIL'},
    'php_syntax': {'files': len(php), 'failed': [r['file'] for r in php if r['status'] != 'PASS']},
    'tooling_typescript': {'status': 'FAIL' if 'error TS' in read('storage/local/typescript-tooling-final.txt') else 'PASS'},
    'typescript': {'status': 'FAIL' if 'error TS' in ts else 'PASS', 'errors': len(re.findall(r'^src/.*error TS', ts, re.M))},
    'full_source_lint': {'summary': lint_summary('full-lint-final.txt')},
    'selected_core_lint': {'summary': lint_summary('core-lint-final.txt')},
    'dependency_audit': json.loads(read('storage/local/dependency-audit-final.json'))['metadata']['vulnerabilities'],
    'suites': suites,
}
(ROOT / 'docs/audits/2026-11-10-CORE-VERIFICATION.json').write_text(json.dumps(evidence, indent=2) + '\n', encoding='utf-8')
print(json.dumps({key: value for key, value in evidence.items() if key != 'suites'}, indent=2))
