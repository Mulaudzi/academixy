"""Fictional payment window on its own loopback port. No account details or external transport."""
from contextlib import closing, contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import html
import json
import os
import re
import secrets
import sqlite3
import threading
from time import time


@contextmanager
def hosted_rehearsal(directory):
    root=Path(directory).resolve(strict=True)
    assert root.parent==Path(os.environ['ACADEMIXY_OPS_TEST_DIR']).resolve(strict=True)
    assert root.name.startswith('academixy-learning-')
    database=root/'fictional-portal.sqlite'
    class Checkout(BaseHTTPRequestHandler):
        def log_message(self,*args): pass

        def page(self,status,message):
            self.send_response(status)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.send_header('Referrer-Policy','same-origin')
            self.send_header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; form-action 'self'")
            self.end_headers()
            self.wfile.write(('<!DOCTYPE html><html lang="en"><title>Isolated school payment</title>'
                '<meta name="viewport" content="width=device-width,initial-scale=1">'
                '<h1>Payment rehearsal</h1><p>Fictional school payer. No money will move.</p>'+message+'</html>').encode('utf-8'))

        def do_GET(self):
            return self.handle_order(False)

        def do_POST(self):
            if self.headers.get('Origin')!=server.origin or self.headers.get('Content-Length')!='12' or self.rfile.read(12)!=b'action=check':
                return self.page(403,'Unknown confirmation.')
            return self.handle_order(True)

        def handle_order(self,confirm):
            match=re.fullmatch('/rehearsal/([a-f0-9]{48})',self.path)
            if not match or server.origin!='http://'+self.headers.get('Host','') or not database.is_file():
                return self.page(404,'Unknown order.')
            with closing(sqlite3.connect(database)) as db:
                record=db.execute("""SELECT body,state FROM orders WHERE json_extract(body,'$.checkout_session')=?""",
                    (match[1],)).fetchone()
                if record is None: return self.page(404,'Unknown order.')
                data=json.loads(record[0])
                if record[1]!='checkout' or data['expires']<=time(): return self.page(409,'This order is closed.')
                if not server.validate or not server.validate(data): return self.page(403,'Your authority changed.')
                if not confirm:
                    return self.page(200,'<h2>'+str(data['quantity'])+' credits</h2><p>'+html.escape(data['purpose'])+
                        ' · R'+format(data['cents']/100,'.2f')+'</p><form method="post">'
                        '<button name="action" value="check">Confirm simulated payment</button></form>')
                db.execute('BEGIN IMMEDIATE')
                changed=db.execute("""UPDATE orders SET state='paid',receipt=? WHERE request_key=? AND state='checkout'
                    AND body=?""",('simulated-'+secrets.token_hex(10),data['key'],record[0]))
                if changed.rowcount!=1: return self.page(409,'This order is closed.')
                credited=db.execute("UPDATE institutions SET units=units+? WHERE school=? AND consent=1 AND version=2",
                    (data['quantity']*10,data['school']))
                if credited.rowcount!=1: return self.page(403,'School payer changed.')
                db.commit()
                return self.page(200,'<h2>Simulated payment complete</h2><p>Return to Academixy to check status.</p>')

    with ThreadingHTTPServer(('127.0.0.1',0),Checkout) as server:
        server.origin='http://127.0.0.1:'+str(server.server_port)
        server.validate=None
        thread=threading.Thread(target=server.serve_forever,name='academixy-fixture-checkout',daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join(5)
            assert not thread.is_alive()
