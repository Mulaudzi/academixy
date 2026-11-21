"""Read hosting schema definitions only; never import SQL or modify databases."""
import datetime
import hashlib
import json
import re
from cpanel_deployment import CPanel, ROOT

OUT = ROOT / 'storage/deployments' / (datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '-backend-readonly')
OUT.mkdir(parents=True, exist_ok=False)
panel = CPanel()
result = {'scope': 'Hosting PHP and MySQL schema metadata only; no rows, migration, grant or database mutation', 'checks': {}}
try:
    result['checks']['php'] = panel.call('LangPHP', 'php_get_vhost_versions')
except Exception as error:
    result['checks']['php_error_type'] = type(error).__name__
try:
    dbs = panel.call('Mysql', 'list_databases')
    result['checks']['databases'] = [{'name': entry['database'], 'disk_usage': entry.get('disk_usage')} for entry in dbs]
    # The configured application's existing database only, never another project.
    dbname = panel.config['username'] + '_academixy'
    if dbname not in {entry['database'] for entry in dbs}:
        raise RuntimeError('Expected application database not listed')
    ddl = panel.call('Mysql', 'dump_database_schema', {'dbname': dbname})
    serialized = ddl if isinstance(ddl, str) else json.dumps(ddl)
    (OUT / 'database-schema.json').write_text(json.dumps(ddl, indent=2), encoding='utf-8')
    tables = sorted(set(re.findall(r'CREATE TABLE(?: IF NOT EXISTS)?\s+`?([a-zA-Z0-9_]+)', serialized, re.I)))
    result['checks']['schema'] = {'database': dbname, 'tables': tables, 'table_count': len(tables),
        'sha256': hashlib.sha256(serialized.encode()).hexdigest(), 'response_type': type(ddl).__name__,
        'insert_statements_present': bool(re.search(r'\bINSERT\s+INTO\b', serialized, re.I))}
    result['backend_status'] = 'SCHEMA_REQUIRES_COMPATIBILITY_REVIEW' if tables else 'NO_APPLICATION_TABLES_FOUND_IN_SCHEMA_RESPONSE'
except Exception as error:
    result['checks']['database_error_type'] = type(error).__name__
    result['backend_status'] = 'SCHEMA_UNVERIFIED'
(OUT / 'readiness.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({'evidence': str(OUT), **result}, indent=2))
