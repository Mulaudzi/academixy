"""Publish sanitized source contracts, never fixture data, credentials or raw logs."""
from pathlib import Path
import json
import sys

root = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1])
ui = json.loads((run / 'ui-source-inventory.json').read_text())
backend = json.loads((run / 'backend-source-inventory.json').read_text())
actions = json.loads((run / 'ui-api-action-map.json').read_text())['actions']

def cell(value):
    return str(value).replace('|', '\\|').replace('\n', ' ')

lines = ['# Source contract index, 11 November 2026', '',
         'Companion to the feature inventory and checkpoint report. This is a source census, not runtime acceptance. Source locations refer to this dirty worktree snapshot. SQL candidates are lexical, not a schema guarantee. Every endpoint also passes through `api/middleware/CoreScope.php`; direct handler permission calls alone are incomplete policy. An empty list means unresolved/shared dispatch or UI-only behavior, not permission or persistence acceptance.', '',
         '## All page modules', '',
         '| Source | Mounted routes | Actions / API sites | Resource endpoint / wrapper contracts | Status / test evidence |',
         '|---|---|---|---|---|']
for module in ui['modules']:
    if not module['file'].startswith('src/pages/'):
        continue
    edges = [e for a in actions if a['file'] == module['file'] for e in a['dispatch']]
    endpoints = sorted({str(e.get('method')) + ' ' + str(e.get('url_pattern')) for e in edges if e.get('url_pattern')})
    # Include API sites reached by effects/helpers as well as directly mapped events.
    for call in module['api_calls']:
        for c in call['endpoints']:
            endpoints.append(c['method'] + ' ' + c['endpoint'] + ' via api.' + call['client_method'])
        if not call['endpoints']:
            endpoints.append('api.' + call['client_method'] + ' (see exact source call at line ' + str(call['line']) + ')')
    for config in module['resource_configs']:
        endpoints.append('ResourcePage ' + str(config.get('endpoint', 'dynamic')))
    values = [module['file'], ', '.join(module['routes']) or 'Unrouted retained source',
              str(len(module['ui_actions'])) + ' / ' + str(len(module['api_calls'])),
              '; '.join(sorted(set(endpoints))) or 'UI/static/shared helper; inspect imports in JSON',
              'Partial/untested at module level; named accepted core cases in runtime receipts, specific defects in feature matrix']
    lines.append('| ' + ' | '.join(map(cell, values)) + ' |')
lines += ['', '## Every API binding', '',
          'Permission names map to exact role arrays below. No listed permission does not imply public access: check global scope and controller constructor. `literal_sql_tables` can omit helper queries. Missing methods are broken; all other bindings remain untested unless a named current receipt exercises them.', '',
          '| HTTP contract / route line | Handler / method line | SQL table candidates | Direct permission calls | Status |',
          '|---|---|---|---|---|']
for route in backend['routes']:
    ev = route.get('method_evidence') or {}
    handler = route.get('controller', 'dynamic binding') + '.' + route.get('method', '?')
    values = [route['route'] + ' (`api/routes/api.php:' + str(route['line']) + '`)',
              handler + ':' + str(ev.get('line', '?')), ', '.join(ev.get('literal_sql_tables', [])),
              ', '.join(ev.get('permission_calls', [])) or 'Global scope/constructor/inline guards',
              'Broken: handler missing' if route.get('method_exists') is False else 'Untested binding; see named core runtime assertions']
    lines.append('| ' + ' | '.join(map(cell, values)) + ' |')
lines += ['', '## Permission role arrays', '', '| Permission | Configured roles |', '|---|---|']
for permission, roles in sorted(backend['permission_matrix'].items()):
    lines.append('| ' + permission + ' | ' + ', '.join(roles) + ' |')
lines += ['', 'Undefined permission calls: ' + ', '.join(backend['undefined_permission_calls']), '',
          '## Migration sources', '', '| File | In automatic core manifest | Destructive-statement lexical signal |', '|---|---|---|']
for m in backend['migration_sources']:
    lines.append('| ' + m['file'] + ' | ' + str(m['automatic_core_manifest']) + ' | ' + str(m['potential_destructive_statement']) + ' |')
lines += ['', '## Every enumerated UI action', '',
          'These entries include change/keyboard/open-state handlers and generic ResourcePage expansions. Blank endpoint mappings remain explicitly unresolved or UI-only; there is no fabricated API mapping. Test status is per named receipt, not per event count. The JSON companion includes fields, helper references and policy arrays.', '',
          '| Source | Route / event | HTTP candidates | Persistence candidates / permission | Status |', '|---|---|---|---|---|']
for a in actions:
    edges = a['dispatch']
    refs = [r for e in edges for r in e.get('routes', [])]
    values = [a['file'] + ':' + str(a['line']), ', '.join(a['ui_routes']) + ' / ' + a['event'],
              '; '.join(str(e.get('method') or '?') + ' ' + str(e.get('url_pattern') or 'dynamic/unresolved') for e in edges) or 'UI state/helper unresolved',
              ', '.join(sorted({t for r in refs for t in r.get('tables', [])})) + '; ' + ', '.join(sorted({p for r in refs for p in r.get('permissions', {})})),
              a['status']]
    lines.append('| ' + ' | '.join(map(cell, values)) + ' |')
path = root / 'docs/audits/2026-11-11-SOURCE-CONTRACT-INDEX.md'
path.write_text('\n'.join(lines) + '\n', encoding='utf-8')
print('Published source contract census: ' + str(len(ui['routes'])) + ' routes, ' + str(len(backend['routes'])) + ' API bindings, ' + str(len(actions)) + ' action entries.')
