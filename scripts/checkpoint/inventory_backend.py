"""Source inventory only. SQL references and guards are evidence, not execution passes."""
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[2]
out = Path(sys.argv[1])
controllers = {}
for p in (root / 'api/controllers').glob('*.php'):
    text = p.read_text(encoding='utf-8-sig')
    declarations = list(re.finditer(r'(?:public|private|protected)\s+(?:static\s+)?function\s+(\w+)\s*\(([^)]*)\)', text))
    methods = {}
    for i, match in enumerate(declarations):
        body = text[match.start():declarations[i + 1].start() if i + 1 < len(declarations) else len(text)]
        tables = sorted(set(re.findall(r'\b(?:FROM|JOIN|INTO|UPDATE)\s+`?([A-Za-z_][A-Za-z0-9_]*)', body, re.I)))
        methods[match[1]] = {'line': text[:match.start()].count('\n') + 1, 'parameters': match[2],
                             'permission_calls': re.findall(r"requirePermission\(['\"]([^'\"]+)", body),
                             'direct_auth_guard': bool(re.search(r'authenticate\(|requirePermission\(|requireRole\(', body)),
                             'literal_sql_tables': tables, 'dynamic_sql': '{$' in body,
                             'prototype_signal': bool(re.search(r'\brand\(|mock|hardcoded', body, re.I))}
    controllers[p.stem] = {'file': p.relative_to(root).as_posix(), 'methods': methods}
text = (root / 'api/routes/api.php').read_text()
routes = []
for match in re.finditer(r"['\"]((?:GET|POST|PUT|DELETE|PATCH):[^'\"]+)['\"]\s*=>\s*([^\n]+)", text):
    handler = re.search(r'new\s+(\w+)\([^)]*\)\)\s*->\s*(\w+)', match[2])
    item = {'route': match[1], 'line': text[:match.start()].count('\n') + 1, 'handler': match[2].strip().rstrip(',')}
    if handler:
        cls, method = handler.groups()
        methods = controllers.get(cls, {}).get('methods', {})
        item.update(controller=cls, method=method, method_exists=method.lower() in [m.lower() for m in methods],
                    method_evidence=next((v for k, v in methods.items() if k.lower() == method.lower()), None))
    routes.append(item)
rbac = (root / 'api/middleware/RBACMiddleware.php').read_text()
permissions = {name: re.findall(r'ROLE_([A-Z_]+)', roles) for name, roles in re.findall(r"'([a-z_-]+\.[a-z_-]+)'\s*=>\s*\[([^]]*)\]", rbac)}
undefined = sorted({perm for c in controllers.values() for m in c['methods'].values() for perm in m['permission_calls'] if perm not in permissions})
migrations = [{'file': p.relative_to(root).as_posix(), 'automatic_core_manifest': p.parent.name == 'migrations' and p.name.startswith('20261110_'),
               'potential_destructive_statement': bool(re.search(r'\b(?:DROP|TRUNCATE)\s+(?:TABLE|DATABASE)', p.read_text(errors='replace'), re.I))}
              for p in (root / 'api/database').rglob('*') if p.suffix in ['.sql', '.php']]
data = {'scope': 'Static route/method/SQL/permission inventory; global CoreScope and role hierarchy must also be considered',
        'controllers': controllers, 'routes': routes, 'permission_matrix': permissions, 'undefined_permission_calls': undefined,
        'missing_handler_routes': [r for r in routes if r.get('method_exists') is False], 'migration_sources': migrations}
(out / 'backend-source-inventory.json').write_text(json.dumps(data, indent=2), encoding='utf-8')
print(json.dumps({'controllers': len(controllers), 'routes': len(routes), 'missing_handlers': [r['route'] for r in data['missing_handler_routes']], 'undefined_permissions': undefined, 'migration_sources': len(migrations)}))
