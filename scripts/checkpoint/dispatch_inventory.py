"""Join source UI events to API contracts without claiming lexical edges are test passes."""
import json
from pathlib import Path
import re
import sys

out = Path(sys.argv[1])
ui = json.loads((out / 'ui-source-inventory.json').read_text())
api = json.loads((out / 'backend-source-inventory.json').read_text())


def pattern(text):
    if not text:
        return None
    text = text.strip()
    if text[0] not in "'\"`":
        return None
    text = re.sub(r'\$\{[^}]*\}', '{dynamic}', text)
    text = re.sub(r"['\"]\s*\+\s*[^'\"]+\s*\+\s*['\"]", '{dynamic}', text)
    text = re.sub(r"['\"]\s*\+.*$", '{dynamic}', text)
    text = text.strip("'\"`").split('?')[0]
    return re.sub(r'^/api(?=/)', '', text)


def resolve(method, url):
    matches = []
    for route in api['routes']:
        verb, endpoint = route['route'].split(':', 1)
        if verb != method or not url:
            continue
        regex = '^/' + re.sub(r'\\\{[^}]+\\\}', '[^/]+', re.escape(endpoint)) + '$'
        if re.match(regex, url):
            evidence = route.get('method_evidence') or {}
            permissions = evidence.get('permission_calls', [])
            matches.append({'route': route['route'], 'controller': route.get('controller'), 'method': route.get('method'),
                            'method_exists': route.get('method_exists'), 'tables': evidence.get('literal_sql_tables', []),
                            'permissions': {p: api['permission_matrix'].get(p, 'UNDEFINED') for p in permissions},
                            'guard_note': 'Also inspect CoreScope; direct permission calls alone are not the complete authorization policy'})
    return matches


def calls(calls):
    edges = []
    for call in calls:
        name = call['client_method']
        if name in ['get', 'post', 'put', 'delete', 'request']:
            method = name.upper() if name != 'request' else 'GET'
            options = ' '.join(call.get('arguments', [])[1:])
            override = re.search(r"method:\s*['\"](GET|POST|PUT|PATCH|DELETE)", options)
            if override:
                method = override[1]
            url = pattern(next(iter(call.get('arguments', [])), None))
            edges.append({'client': name, 'method': method, 'url_pattern': url, 'routes': resolve(method, url)})
        else:
            for endpoint in call.get('endpoints', []):
                url = pattern(endpoint.get('endpoint'))
                edges.append({'client': name, 'method': endpoint['method'], 'url_pattern': url, 'routes': resolve(endpoint['method'], url)})
            if not call.get('endpoints'):
                edges.append({'client': name, 'method': None, 'url_pattern': None, 'routes': [], 'unresolved': True})
    return edges


rows = []
for module in ui['modules']:
    for event in module['ui_actions']:
        edges = calls(event['api_calls'])
        rows.append({'file': module['file'], 'line': event['line'], 'ui_routes': module['routes'], 'event': event['event'],
                     'handler': event['handler'] if re.fullmatch(r'[\w.]+', event['handler']) else 'inline callback',
                     'dispatch': edges, 'status': 'broken' if any(r.get('method_exists') is False for e in edges for r in e['routes']) else 'untested',
                     'test_acceptance': 'No runtime pass inferred from static matching; see feature matrix and dated test artifacts'})
    for config in module['resource_configs']:
        endpoint = config.get('endpoint')
        if not isinstance(endpoint, str):
            continue
        defaults = ['developer', 'owner', 'master', 'admin']
        for action, method, url, role_key in [('list/refresh/page', 'GET', endpoint, None), ('create', 'POST', endpoint, 'createRoles'), ('edit/save', 'PUT', endpoint + '/{id}', 'editRoles'), ('delete', 'DELETE', endpoint + '/{id}', 'deleteRoles')]:
            rows.append({'file': module['file'], 'line': 1, 'ui_routes': module['routes'], 'event': 'ResourcePage ' + action,
                         'handler': 'src/components/core/ResourcePage.tsx', 'frontend_roles': config.get(role_key, defaults) if role_key else 'authenticated; actual list permissions apply',
                         'dispatch': [{'method': method, 'url_pattern': url, 'routes': resolve(method, url)}], 'fields': config.get('fields', []),
                         'status': 'untested', 'test_acceptance': 'Generic resource expansion; runtime acceptance only for named cases in suite evidence'})
(out / 'ui-api-action-map.json').write_text(json.dumps({'scope': 'Every enumerated JSX event plus static ResourcePage expansion. State-only controls and helper/modal dispatch without a lexical endpoint remain explicitly untested. Runtime status is in the curated feature matrix.', 'actions': rows}, indent=2), encoding='utf-8')
lines = ['# Exhaustive UI event and API dispatch index', '',
         'Source enumeration includes routed and unrouted components. This is a static map, not a claim that every control works. An empty endpoint means UI-only state/navigation or unresolved helper/modal dispatch; consult its exact file/line and the module matrix. Backend policy includes CoreScope as well as controller guards. The JSON companion contains fields, role arrays and SQL references.', '',
         '| Source | UI route / event | Handler | Resolved HTTP contract | Persistence / roles | Status |', '|---|---|---|---|---|---|']
for row in rows:
    endpoints = '; '.join(str(e.get('method') or '?') + ' ' + str(e.get('url_pattern') or 'dynamic/unresolved') for e in row['dispatch']) or 'UI state/navigation or helper dispatch; unresolved'
    tables = sorted({t for e in row['dispatch'] for r in e.get('routes', []) for t in r.get('tables', [])})
    permissions = sorted({p for e in row['dispatch'] for r in e.get('routes', []) for p in r.get('permissions', {})})
    policy = ', '.join(tables) + ('; RBAC: ' + ', '.join(permissions) if permissions else '; inspect global guard / handler')
    values = [row['file'] + ':' + str(row['line']), ', '.join(row['ui_routes']) + ' / ' + row['event'], row['handler'], endpoints, policy, row['status']]
    lines.append('| ' + ' | '.join(str(v).replace('|', '\\|').replace('\n', ' ') for v in values) + ' |')
(out / 'UI_ACTION_INDEX.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
print(json.dumps({'enumerated_action_entries': len(rows), 'entries_with_static_endpoint': sum(any(e.get('url_pattern') for e in r['dispatch']) for r in rows), 'unresolved_or_ui_only_entries': sum(not any(e.get('url_pattern') for e in r['dispatch']) for r in rows)}))
