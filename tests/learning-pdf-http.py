"""Exercise School Inbox's PDF upload helper over actual HTTP multipart requests.

Run once with PHP_ARGS=-n and once without, using a PHP build with fileinfo as
an optional extension. EXPECT_FILEINFO=0 or 1 ensures both modes are tested.
"""
import hashlib
import json
import os
from pathlib import Path
import shlex
import socket
import subprocess
import time
import urllib.error
import urllib.request

root = Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
php = os.environ.get('PHP_BIN', 'php')
args = shlex.split(os.environ.get('PHP_ARGS', ''))
expected_fileinfo = bool(int(os.environ['EXPECT_FILEINFO']))
server = subprocess.Popen([php, *args, '-S', f'127.0.0.1:{port}', '-t', str(root)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    url = f'http://127.0.0.1:{port}/tests/fixtures/learning-pdf-upload.php'
    for _ in range(100):
        try:
            urllib.request.urlopen(url, timeout=1).close()
            break
        except (OSError, urllib.error.URLError):
            time.sleep(.05)
    else:
        raise RuntimeError('PHP server did not start')

    pdf = b'%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n'
    pdf += (f'xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Root 1 0 R /Size 2 >>\nstartxref\n{len(pdf)}\n%%EOF\n').encode()
    def upload(data):
        boundary = 'academixy-test-boundary'
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="document"; filename="test.pdf"\r\nContent-Type: application/pdf\r\n\r\n'.encode() + data + f'\r\n--{boundary}--\r\n'.encode())
        request = urllib.request.Request(url, data=body, headers={'Content-Type': f'multipart/form-data; boundary={boundary}'})
        try:
            response = urllib.request.urlopen(request, timeout=5)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            result = json.load(response)
            assert result['fileinfo'] == expected_fileinfo, result
            return response.status, result

    status, result = upload(pdf)
    assert status == 200 and result['sha256'] == hashlib.sha256(pdf).hexdigest(), result
    for bad in (b'not a PDF', pdf + b' ' * (2 * 1024 * 1024)):
        status, result = upload(bad)
        assert status == 422, result
    if not expected_fileinfo:
        status, result = upload(pdf.replace(f'startxref\n{pdf.index(b"xref")}'.encode(), b'startxref\n999999'))
        assert status == 422, result
    print(f'School Inbox PDF upload helper HTTP checks passed (Fileinfo {"enabled" if expected_fileinfo else "disabled"}).')
finally:
    server.terminate()
    server.wait(timeout=5)
