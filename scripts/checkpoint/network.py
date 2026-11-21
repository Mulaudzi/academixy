"""Prepare one fresh Windows checkpoint's internal network without global pool changes."""
from pathlib import Path
import datetime
import hashlib
import ipaddress
import json
import os
import re
import subprocess
import sys
from capture import ROOT, capture

run = Path(sys.argv[1]).resolve()
if run.parent != ROOT / 'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z', run.name):
    raise SystemExit('Exact newly prepared synthetic checkpoint required')
if os.name != 'nt':
    raise SystemExit('This optional helper requires Windows host route preflight')
if not (run / 'compose.env').is_file() or not (run / 'initial-state.json').is_file():
    raise SystemExit('Prepare a fresh checkpoint first')
if list(run.glob('docker-up-*.log')) or (run / 'network-preparation-1.json').exists():
    raise SystemExit('One-shot fresh network preparation only; preserve existing evidence')
snapshot = json.loads((run / 'initial-state.json').read_text(encoding='utf-8-sig'))
source = Path(__file__).resolve()
source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
if snapshot['source_sha256'].get(source.relative_to(ROOT).as_posix()) != source_hash:
    raise SystemExit('Network helper must match the fresh frozen snapshot')
project = 'academixy-checkpoint-' + run.name.lower()
name = project + '_isolated'
# Context metadata is local CLI configuration. Validate it before any daemon call;
# a Windows shell alone does not imply that Docker targets this computer.
if os.environ.get('DOCKER_HOST'):
    raise SystemExit('DOCKER_HOST override refused; a named local Windows Docker context is required')
context = subprocess.check_output(['docker', 'context', 'show'], text=True).strip()
endpoint = json.loads(subprocess.check_output(
    ['docker', 'context', 'inspect', context, '--format', '{{json .Endpoints.docker.Host}}'], text=True))
if endpoint not in {'npipe:////./pipe/dockerDesktopLinuxEngine', 'npipe:////./pipe/docker_engine'}:
    raise SystemExit('Only a local Windows Docker named-pipe endpoint is permitted')
docker = ['docker', '--context', context]
if subprocess.check_output(docker + ['info', '--format', '{{.OSType}}'], text=True).strip() != 'linux':
    raise SystemExit('Local Linux Docker engine required')
network_ids = subprocess.check_output(docker + ['network', 'ls', '-q'], text=True).split()
networks = json.loads(subprocess.check_output(docker + ['network', 'inspect', *network_ids], text=True))
if any(n['Name'] == name for n in networks):
    raise SystemExit('Owned network already exists; no adoption, replacement or deletion')
used = [ipaddress.ip_network(c['Subnet']) for n in networks
        for c in (n.get('IPAM', {}).get('Config') or []) if c.get('Subnet')]
route_command = ['powershell', '-NoProfile', '-Command',
                 '$ErrorActionPreference="Stop"; @(Get-NetRoute -AddressFamily IPv4 | Select-Object -ExpandProperty DestinationPrefix) | ConvertTo-Json']
prefixes = json.loads(subprocess.check_output(route_command, text=True))
if not isinstance(prefixes, list) or not prefixes:
    raise SystemExit('Complete host route inventory required')
host_routes = [ipaddress.ip_network(p) for p in prefixes if p != '0.0.0.0/0']
pool = ipaddress.ip_network('10.253.241.0/24')
subnet = next((s for s in pool.subnets(new_prefix=28)
               if all(n.version != 4 or not s.overlaps(n) for n in used + host_routes)), None)
if subnet is None:
    raise SystemExit('No non-overlapping subnet in the bounded test pool; nothing changed')
inventory = {'at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
             'source_sha256': source_hash, 'owned_project': project, 'owned_network': name,
             'docker_context': context, 'docker_endpoint': endpoint, 'docker_os_type': 'linux',
             'selected_subnet': str(subnet), 'host_route_command': route_command,
             'host_route_prefixes': prefixes,
             'existing_networks': [{'name': n['Name'], 'ipam': n.get('IPAM'),
                                    'containers': len(n.get('Containers', {}))} for n in networks],
             'scope': 'Create only this fresh project network; no global settings, adoption, deletion or other project changes'}
with (run / 'network-preflight-1.json').open('x', encoding='utf8') as f:
    json.dump(inventory, f, indent=2)
command = docker + ['network', 'create', '--driver', 'bridge', '--internal', '--subnet', str(subnet),
           '--label', 'com.docker.compose.project=' + project,
           '--label', 'com.docker.compose.network=isolated', name]
code = capture(run, 'explicit-network-create-1', command)
if code:
    raise SystemExit(code)
actual = json.loads(subprocess.check_output(docker + ['network', 'inspect', name], text=True))[0]
if not (actual['Internal'] is True and actual['Driver'] == 'bridge'
        and actual['Labels'].get('com.docker.compose.project') == project
        and actual['Labels'].get('com.docker.compose.network') == 'isolated'
        and actual['IPAM']['Config'][0]['Subnet'] == str(subnet)):
    raise SystemExit('Created network identity mismatch; preserve evidence, do not proceed')
with (run / 'network-preparation-1.json').open('x', encoding='utf8') as f:
    json.dump({'status': 'PASS_EXACT_OWNED_INTERNAL_NETWORK', **inventory,
               'network': {k: actual[k] for k in ['Name', 'Id', 'Internal', 'Driver', 'Labels', 'IPAM']}}, f, indent=2)
print('Prepared only the fresh owned internal network; retain its ID/IPAM readback after Compose up.')
