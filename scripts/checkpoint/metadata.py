"""Collect runtime topology/version evidence without inspecting or printing environment secrets."""
from pathlib import Path
import json
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
run = Path(sys.argv[1]).resolve()
if run.parent != root / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Invalid checkpoint artifact path')
project = 'academixy-checkpoint-' + run.name.lower()

def call(args):
    r = subprocess.run(args, cwd=root, capture_output=True, text=True, encoding='utf-8', errors='replace')
    return {'command': args, 'exit_code': r.returncode, 'output': r.stdout + r.stderr}

ids = subprocess.check_output(['docker', 'ps', '-aq', '--filter', 'label=com.docker.compose.project=' + project], text=True).split()
containers = []
networks = set()
for identifier in ids:
    data = json.loads(subprocess.check_output(['docker', 'inspect', identifier], text=True))[0]
    networks.update(data['NetworkSettings']['Networks'])
    containers.append({'name': data['Name'], 'image_id': data['Image'], 'state': data['State']['Status'],
                       'health': data['State'].get('Health', {}).get('Status'),
                       'port_bindings': data['HostConfig']['PortBindings'], 'effective_ports': data['NetworkSettings']['Ports'],
                       'network_mode': data['HostConfig']['NetworkMode'],
                       'mount_destinations': [m['Destination'] for m in data['Mounts']]})
network_evidence = []
for name in networks:
    data = json.loads(subprocess.check_output(['docker', 'network', 'inspect', name], text=True))[0]
    network_evidence.append({'name': name, 'internal': data['Internal'], 'driver': data['Driver']})
web = project + '-web-1'
commands = [call(['docker', 'exec', web, 'php', '-v']), call(['docker', 'exec', web, 'php', '-m']),
            call(['docker', 'exec', web, 'apache2ctl', '-M']), call(['docker', 'exec', web, 'apache2ctl', '-S']),
            call(['docker', 'exec', web, 'php', '-r', "echo json_encode(['upload_max_filesize'=>ini_get('upload_max_filesize'),'post_max_size'=>ini_get('post_max_size'),'display_errors'=>ini_get('display_errors'),'pdo_drivers'=>PDO::getAvailableDrivers()]);"])]
data = {'project': project, 'containers': containers, 'networks': network_evidence, 'runtime': commands}
(run / 'runtime-metadata.json').write_text(json.dumps(data, indent=2), encoding='utf-8')
print('Runtime topology and PHP/Apache metadata recorded without environment values.')
