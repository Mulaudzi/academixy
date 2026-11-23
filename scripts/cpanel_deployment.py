"""Verified HTTPS cPanel operations, without printing private credentials."""
import base64
import json
import os
from pathlib import Path
import urllib.parse
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

class CPanel:
    def __init__(self, config_path=None):
        selected = Path(config_path or os.environ.get('ACADEMIXY_CPANEL_CONFIG') or ROOT / 'config/cpanel.local.json')
        self.config = json.loads(selected.read_text(encoding='utf-8-sig'))
        self.base = self.config['base_url'].rstrip('/')
        parsed = urllib.parse.urlsplit(self.base)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path:
            raise ValueError('HTTPS origin required')
        if self.config.get('api_token'):
            self.auth = 'cpanel ' + self.config['username'] + ':' + self.config['api_token']
        else:
            self.auth = 'Basic ' + base64.b64encode((self.config['username'] + ':' + self.config['password']).encode()).decode()
        self.opener = urllib.request.build_opener(NoRedirect)

    def call(self, module, function, params=None):
        url = self.base + '/execute/' + module + '/' + function
        if params:
            url += '?' + urllib.parse.urlencode(params)
        request = urllib.request.Request(url, headers={'Authorization': self.auth})
        with self.opener.open(request, timeout=30) as response:
            result = json.loads(response.read(8 * 1024 * 1024))
        if result.get('status') != 1 or result.get('errors'):
            raise RuntimeError(module + '/' + function + ' API refused request')
        return result.get('data')

    def listing(self, path):
        return self.call('Fileman', 'list_files', {'dir': path, 'include_mime': 0, 'include_permissions': 1, 'show_hidden': 1})

    def listing_including_hidden(self, path):
        params = {'cpanel_jsonapi_user': self.config['username'], 'cpanel_jsonapi_apiversion': 2,
                  'cpanel_jsonapi_module': 'Fileman', 'cpanel_jsonapi_func': 'listfiles',
                  'dir': path, 'showdotfiles': 1, 'types': 'dir|file'}
        request = urllib.request.Request(self.base + '/json-api/cpanel?' + urllib.parse.urlencode(params), headers={'Authorization': self.auth})
        with self.opener.open(request, timeout=30) as response:
            result = json.loads(response.read(1048576))['cpanelresult']
        if result.get('event', {}).get('result') != 1 or result.get('error'):
            raise RuntimeError('Hidden file listing failed')
        return result.get('data')

    def mkdir(self, parent, name, *, permissions='0755'):
        if '/' in name or name in ('', '.', '..'):
            raise ValueError('Single directory name required')
        if permissions not in ('0700', '0750', '0755'):
            raise ValueError('Unsupported directory permissions')
        params = {'cpanel_jsonapi_user': self.config['username'], 'cpanel_jsonapi_apiversion': 2,
                  'cpanel_jsonapi_module': 'Fileman', 'cpanel_jsonapi_func': 'mkdir',
                  'path': parent, 'name': name, 'permissions': permissions}
        request = urllib.request.Request(self.base + '/json-api/cpanel?' + urllib.parse.urlencode(params), headers={'Authorization': self.auth})
        with self.opener.open(request, timeout=30) as response:
            result = json.loads(response.read(1048576))['cpanelresult']
        if result.get('event', {}).get('result') != 1 or result.get('error'):
            raise RuntimeError('Directory creation not confirmed')
        return result

    def chmod(self, relative_home_path, permissions):
        if relative_home_path.startswith('/') or '..' in relative_home_path.split('/'):
            raise ValueError('Home-relative path required')
        if permissions not in ('0600', '0640', '0644', '0700', '0750', '0755'):
            raise ValueError('Unsupported permissions')
        params = {'cpanel_jsonapi_user': self.config['username'], 'cpanel_jsonapi_apiversion': 2,
                  'cpanel_jsonapi_module': 'Fileman', 'cpanel_jsonapi_func': 'fileop',
                  'op': 'chmod', 'sourcefiles': relative_home_path, 'metadata': permissions,
                  'doubledecode': 1}
        request = urllib.request.Request(self.base + '/json-api/cpanel?' + urllib.parse.urlencode(params), headers={'Authorization': self.auth})
        with self.opener.open(request, timeout=30) as response:
            result = json.loads(response.read(1048576))['cpanelresult']
        if result.get('event', {}).get('result') != 1 or result.get('error') or any(item.get('result') != 1 for item in result.get('data', [])):
            raise RuntimeError('Permission change not confirmed')
        return result

    def extract_zip(self, relative_home_path, destination):
        if relative_home_path.startswith('/') or '..' in relative_home_path.split('/'):
            raise ValueError('Home-relative archive path required')
        params = {'cpanel_jsonapi_user': self.config['username'], 'cpanel_jsonapi_apiversion': 2,
                  'cpanel_jsonapi_module': 'Fileman', 'cpanel_jsonapi_func': 'fileop',
                  'op': 'extract', 'sourcefiles': relative_home_path, 'destfiles': destination,
                  'doubledecode': 1}
        request = urllib.request.Request(self.base + '/json-api/cpanel?' + urllib.parse.urlencode(params), headers={'Authorization': self.auth})
        with self.opener.open(request, timeout=60) as response:
            result = json.loads(response.read(8 * 1024 * 1024))['cpanelresult']
        if result.get('event', {}).get('result') != 1 or result.get('error') or any(item.get('result') != 1 for item in result.get('data', [])):
            raise RuntimeError('Archive extraction not confirmed')
        return result

    def upload_new(self, directory, filename, data, *, overwrite=False):
        if '/' in filename or filename in ('', '.', '..'):
            raise ValueError('Single file name required')
        boundary = 'AcademixyDeployment' + uuid.uuid4().hex
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="dir"\r\n\r\n{directory}\r\n'
                f'--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\n{1 if overwrite else 0}\r\n'
                f'--{boundary}\r\nContent-Disposition: form-data; name="file-1"; filename="{filename}"\r\n'
                'Content-Type: application/octet-stream\r\n\r\n').encode() + data + f'\r\n--{boundary}--\r\n'.encode()
        request = urllib.request.Request(self.base + '/execute/Fileman/upload_files', data=body,
            headers={'Authorization': self.auth, 'Content-Type': 'multipart/form-data; boundary=' + boundary}, method='POST')
        with self.opener.open(request, timeout=45) as response:
            result = json.loads(response.read(1048576))
        if result.get('status') != 1 or result.get('errors'):
            error = RuntimeError('Upload not confirmed; inspect destination before any retry')
            error.api_response = result
            raise error
        return result
