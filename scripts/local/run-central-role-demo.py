"""Start a disposable Central Auth, Academixy, and SMTP workshop on loopback."""
import argparse
import base64
import contextlib
import hashlib
from email import policy
from email.parser import BytesParser
from http import HTTPStatus
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import socketserver
import subprocess
import sys
import tempfile
from threading import Thread
import time
from urllib.parse import parse_qs, unquote, urljoin, urlsplit
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
ROLES = "owner master admin developer teacher staff driver student parent".split()
EMAILS = {role + "@academy.test" for role in ROLES}
PASSWORD = "Ac@dem1xy"
LOOPBACK = "127.0.0.1"


def free_port():
    with socket.socket() as listener:
        listener.bind((LOOPBACK, 0))
        return listener.getsockname()[1]


class CatchMail(socketserver.StreamRequestHandler):
    def reply(self, response):
        self.wfile.write((response + "\r\n").encode())

    def handle(self):
        self.request.settimeout(5)
        self.reply("220 Synthetic SMTP catcher")
        recipients = []
        authenticated = False
        while raw := self.rfile.readline(4096):
            command = raw.decode("ascii", errors="replace").strip()
            upper = command.upper()
            if upper.startswith("EHLO "):
                self.reply("250-academy.test\r\n250 AUTH PLAIN")
            elif upper.startswith("AUTH PLAIN"):
                values = command.split(maxsplit=2)
                if len(values) == 2:
                    self.reply("334 ")
                    values.append(self.rfile.readline(4096).decode().strip())
                try:
                    authenticated = base64.b64decode(values[2], validate=True).split(b"\0")[-2:] == [
                        b"fixture", self.server.password.encode(),
                    ]
                except (ValueError, IndexError):
                    authenticated = False
                self.reply("235 Authenticated" if authenticated else "535 Invalid fixture credentials")
            elif upper.startswith("MAIL FROM:") and authenticated:
                recipients = []
                self.reply("250 Sender accepted")
            elif upper.startswith("RCPT TO:") and authenticated:
                recipient = command[8:].strip().strip("<>").lower()
                if recipient not in EMAILS:
                    self.reply("550 Synthetic addresses only")
                    continue
                recipients.append(recipient)
                self.reply("250 Recipient accepted")
            elif upper == "DATA" and authenticated and recipients:
                self.reply("354 End with a single dot")
                parts = []
                size = 0
                while line := self.rfile.readline(65536):
                    if line == b".\r\n":
                        break
                    size += len(line)
                    if size > 131072:
                        self.reply("552 Message too large")
                        return
                    parts.append(line[1:] if line.startswith(b"..") else line)
                message = BytesParser(policy=policy.default).parsebytes(b"".join(parts))
                body = message.get_body(preferencelist=("plain",))
                text = body.get_content() if body else ""
                for recipient in recipients:
                    self.server.messages[recipient] = (str(message["Subject"]), text)
                self.reply("250 Captured locally")
            elif upper == "QUIT":
                self.reply("221 Closing")
                return
            elif upper in {"RSET", "NOOP"}:
                recipients = []
                self.reply("250 OK")
            else:
                self.reply("503 Unsupported fixture SMTP command")


class Listener(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        if not isinstance(sys.exception(), ConnectionError):
            super().handle_error(request, client_address)


class LocalWeb(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_body(self, content, mime="text/html; charset=utf-8", status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        with contextlib.suppress(ConnectionError):
            self.wfile.write(content)

    def dispatch(self):
        if self.headers.get("Host") != f"{LOOPBACK}:{self.server.server_port}":
            self.send_error(HTTPStatus.MISDIRECTED_REQUEST)
            return
        url = urlsplit(self.path)
        decoded = unquote(url.path)
        if url.scheme or url.netloc or "\\" in decoded or "." in decoded.split("/") or ".." in decoded.split("/"):
            self.send_error(400)
            return
        if self.server.kind == "mail":
            captured = self.server.messages
            if url.path == "/verification":
                recipient = parse_qs(url.query).get("email", [""])[0]
                entry = captured.get(recipient)
                links = re.findall(r"^" + re.escape(self.server.auth) + r"/verify-email\?[^\s]+", entry[1], re.M) if entry else []
                self.send_body(json.dumps({"link": links[0]}).encode() if len(links) == 1 else b"{}",
                               "application/json", 200 if len(links) == 1 else 404)
            elif url.path == "/school-invitation" and self.server.invite_capture is not None:
                link = None
                for path in sorted(self.server.invite_capture.glob("*.json"), reverse=True):
                    data = json.loads(path.read_bytes())
                    if data.get("to") != "student@academy.test":
                        continue
                    match = re.search(re.escape(self.server.academy) + r"/join-school#[a-f0-9]{64}", data["body"])
                    if match:
                        link = match[0]
                        break
                self.send_body(json.dumps({"link": link}).encode(), "application/json", 200 if link else 404)
            elif url.path == "/":
                items = "".join(f"<li>{address} — verification message captured</li>" for address in sorted(captured))
                self.send_body(("<!doctype html><title>Academixy test mail</title><h1>Test mail catcher</h1><ul>" + items + "</ul>").encode())
            else:
                self.send_error(404)
            return
        if self.server.kind == "academy" and self.command == "GET" and not url.path.startswith("/api/"):
            root = self.server.frontend
            target = root / url.path.lstrip("/") if "." in Path(url.path).name else root / "index.html"
            if not target.resolve().is_relative_to(root) or not target.is_file():
                self.send_error(404)
                return
            self.send_body(target.read_bytes(), mimetypes.guess_type(target)[0] or "application/octet-stream")
            return
        if self.server.kind == "auth" and not (
            url.path in {"/", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password",
                         "/health", "/.well-known/openid-configuration", "/.well-known/jwks.json"}
            or url.path.startswith(("/oauth/", "/assets/"))
        ):
            self.send_error(404)
            return
        if self.server.kind == "academy" and url.path == "/api/auth/login":
            self.send_error(404)
            return
        size = int(self.headers.get("Content-Length", 0))
        if size < 0 or size > 12 * 1024 * 1024:
            self.send_error(413)
            return
        body = self.rfile.read(size) if size else None
        upstream = http.client.HTTPConnection(LOOPBACK, self.server.upstream, timeout=20)
        try:
            headers = {key: value for key, value in self.headers.items() if key.lower() not in {"connection", "accept-encoding"}}
            upstream.request(self.command, self.path, body, headers)
            result = upstream.getresponse()
            content = result.read()
            location = result.getheader("Location")
            if location:
                destination = urlsplit(location)
                if (destination.scheme or destination.netloc) and f"{destination.scheme}://{destination.netloc}" not in self.server.origins:
                    self.send_error(502)
                    return
            self.send_response(result.status)
            for key, value in result.getheaders():
                if key.lower() not in {"connection", "transfer-encoding", "content-length"}:
                    self.send_header(key, value)
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            with contextlib.suppress(ConnectionError):
                self.wfile.write(content)
        finally:
            upstream.close()

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = dispatch


def replace_once(path, old, new):
    source = path.read_text(encoding="utf-8")
    if source.count(old) != 1:
        raise RuntimeError(f"Unexpected source for fixture adaptation: {path.name}")
    path.write_text(source.replace(old, new, 1), encoding="utf-8")


def run(args, cfg, root):
    required = {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "COMSPEC", "PATHEXT", "USERPROFILE", "LOCALAPPDATA", "APPDATA"}
    env = {key: value for key, value in os.environ.items() if key.upper() in required}
    config = {**env, "ACADEMIXY_DEMO_PASSWORD": PASSWORD}
    if args.billing_form:
        config["ACADEMIXY_QA_BILLING_FORM"] = "1"
    if "CHROME_PATH" in os.environ:
        config["CHROME_PATH"] = os.environ["CHROME_PATH"]
    academy_name = "academixy_local_demo" + secrets.token_hex(6)
    auth_name = "central_role_demo_" + secrets.token_hex(6)
    password = secrets.token_hex(32)
    if not (args.frontend / "index.html").is_file():
        raise RuntimeError("Build Academixy before starting the fixture.")
    with contextlib.ExitStack() as services:
        def command(arguments, input_text=None, overrides=None, timeout=180):
            result = subprocess.run(arguments, input=input_text, capture_output=True, text=True,
                                    env=overrides or env, cwd=ROOT, timeout=timeout, encoding="utf-8", errors="replace")
            if result.returncode:
                safe = result.stderr.replace(password, "[redacted]")
                safe = re.sub(r"http://127\.0\.0\.1:\d+[^\s\"']*", "[fixture URL]", safe)
                raise RuntimeError(safe[-3600:] or f"Fixture command failed ({Path(arguments[0]).name})")
            return result.stdout

        def web(kind, port=0):
            service = services.enter_context(Listener((LOOPBACK, port), LocalWeb))
            service.kind = kind
            service.frontend = args.frontend
            return service, f"http://{LOOPBACK}:{service.server_port}"

        def start(service):
            Thread(target=service.serve_forever, daemon=True).start()
            services.callback(service.shutdown)

        def process(arguments, cwd, label):
            log = services.enter_context((root / f"{label}.log").open("w", encoding="utf-8"))
            child = subprocess.Popen(arguments, cwd=cwd, env=env, stdout=log, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW)
            def stop():
                if child.poll() is None:
                    child.terminate()
                    try:
                        child.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        child.kill()
                        child.wait(timeout=5)
            services.callback(stop)
            port = int(next(arg.rsplit(":",1)[-1] if arg.startswith(LOOPBACK + ":") else arg.split("=")[1]
                            for arg in arguments if arg.startswith((LOOPBACK + ":", "--port="))))
            for _ in range(150):
                if child.poll() is not None:
                    raise RuntimeError(f"{label} stopped during startup")
                try:
                    with socket.create_connection((LOOPBACK, port), timeout=.2):
                        return
                except OSError:
                    time.sleep(.1)
            raise RuntimeError(f"{label} did not start")

        academy_web, academy = web("academy", args.port)
        auth_web, auth = web("auth")
        mail_web, mail = web("mail")
        smtp = services.enter_context(socketserver.ThreadingTCPServer((LOOPBACK, 0), CatchMail))
        smtp.daemon_threads = True
        smtp.password = secrets.token_hex(24)
        smtp.messages = mail_web.messages = {}
        mail_web.auth = auth
        mail_web.academy = academy
        mail_web.invite_capture = root / "storage/local/mail" if args.school_invitation_checks else None
        start(smtp)
        start(mail_web)
        for server in (auth_web, academy_web):
            server.origins = {academy, auth}

        bin_dir = args.database
        db_port = free_port()
        data = root / "database"
        command([str(bin_dir / "mariadb-install-db.exe"), f"--datadir={data}", f"--port={db_port}"])
        process([str(bin_dir / "mariadbd.exe"), "--no-defaults", f"--datadir={data}", f"--port={db_port}",
                 f"--bind-address={LOOPBACK}", "--skip-log-bin", "--innodb-buffer-pool-size=64M", "--console"], root, "db")
        cli = [str(bin_dir / "mariadb.exe"), "--no-defaults", "--protocol=tcp", f"--host={LOOPBACK}", f"--port={db_port}", "--user=root"]
        command(cli, f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{password}';")
        db_env = {**env, "MYSQL_PWD": password}
        services.callback(lambda: subprocess.run(
            [str(bin_dir / "mariadb-admin.exe"), *cli[1:], "shutdown"],
            capture_output=True, env=db_env, timeout=10,
        ))
        command(cli, f"CREATE DATABASE `{auth_name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;", db_env)

        auth_root, api_root = root / "auth", root / "api"
        ignore = shutil.ignore_patterns(".env*", "environment.path", "staging.required", "php.ini", ".user.ini")
        shutil.copytree(args.auth / "apps/auth", auth_root, ignore=ignore)
        shutil.copytree(ROOT / "api", api_root, ignore=ignore)
        if args.test_role_api_overlay:
            overlay_paths = {
                'index.php', 'controllers/AuthController.php', 'middleware/AuthMiddleware.php',
                'routes/api.php', 'services/SchoolRoleTest.php',
            }
            overlay_manifest = json.loads((args.test_role_api_overlay / 'manifest.json').read_bytes())
            pins = overlay_manifest['candidate']
            for name in overlay_paths:
                data = (args.test_role_api_overlay / 'api' / name).read_bytes()
                if hashlib.sha256(data).hexdigest() != pins['api/' + name]:
                    raise RuntimeError('Test role overlay integrity mismatch.')
                (api_root / name).write_bytes(data)
            callback = 'api/controllers/CentralAuthController.php'
            pristine = (args.test_role_api_overlay.parent / callback).read_bytes()
            if hashlib.sha256(pristine).hexdigest() != overlay_manifest['baseline'][callback]:
                raise RuntimeError('Hosted Central Auth dependency integrity mismatch.')
            (root / callback).write_bytes(pristine)
            for name, expected in pins.items():
                if name == 'index.html' or name.startswith('assets/'):
                    if hashlib.sha256((args.frontend / name).read_bytes()).hexdigest() != expected:
                        raise RuntimeError('Hosted role asset integrity mismatch.')
        # Never import the legacy identity rows shipped with the application SQL.
        for migration in sorted((auth_root / "database/migrations").glob("*.sql")):
            if migration.name.startswith("005_"):
                continue
            command([*cli, auth_name], migration.read_text(encoding="utf-8-sig"), db_env)
        callback = academy + "/api/auth/ieosuia/callback"
        command([*cli, auth_name], f"""
            UPDATE oauth_clients SET redirect_uris_json=JSON_ARRAY('{callback}') WHERE client_id='academixy-web';
            INSERT INTO invoice_security_authority(issuer_key,issuer_url,authority_epoch,anchor_serial,state)
              VALUES (UNHEX(SHA2('{auth}',256)), '{auth}', '{uuid4()}', 1, 'active');
        """, db_env)
        keys = json.loads(command(["php", "-r", """$config=['config'=>$argv[1],'private_key_bits'=>2048];
            $rsa=openssl_pkey_new($config);
            if(!$rsa || !openssl_pkey_export($rsa,$private,null,$config)) exit(1);
            echo json_encode([base64_encode($private),base64_encode(openssl_pkey_get_details($rsa)['key'])]);""",
            str(auth_root / "scripts/openssl.cnf")]))
        auth_env = {
            "APP_ENV": "testing", "APP_URL": auth, "OIDC_ISSUER": auth, "APP_KEY": secrets.token_hex(32),
            "DB_HOST": LOOPBACK, "DB_PORT": str(db_port), "DB_NAME": auth_name, "DB_USER": "root", "DB_PASS": password,
            "TOKEN_SIGNING_PRIVATE_KEY": keys[0], "TOKEN_SIGNING_PUBLIC_KEY": keys[1],
            "MAIL_HOST": LOOPBACK, "MAIL_PORT": str(smtp.server_address[1]), "MAIL_USERNAME": "fixture",
            "MAIL_PASSWORD": smtp.password, "MAIL_FROM_ADDRESS": "fixture@academy.test",
            "AUTH_INVOICE_SECURITY_ENABLED": "false", "AUTH_SMS_SECURITY_EVENTS_ENABLED": "false",
        }
        academy_env = {
            "APP_ENV": "local", "APP_URL": academy, "FRONTEND_URL": academy, "API_URL": academy + "/api",
            "AUTH_ISSUER": auth, "AUTH_REDIRECT_URI": callback, "AUTH_CLIENT_ID": "academixy-web",
            "AUTH_FLOW_SECRET": secrets.token_hex(32), "DB_HOST": LOOPBACK, "DB_PORT": str(db_port),
            "DB_NAME": academy_name, "DB_USERNAME": "root", "DB_PASSWORD": password,
            "JWT_SECRET": secrets.token_hex(32), "MAIL_TRANSPORT": "log",
            "FINANCE_MODULE_ENABLED": "true" if args.extended_role_checks and not args.finance_pilot else "false",
            "FINANCE_PILOT_SCHOOL_CODE": "cdb8e45382e08" if args.finance_pilot else "",
            "PAYROLL_MODULE_ENABLED": "false", "MESSAGING_MODULE_ENABLED": "false",
            "SCHOOL_AUTHORITY_QR_ENABLED": "false", "INVOICES_INTEGRATION_ENABLED": "false",
            "SCHOOL_INVITATIONS_EMAIL_ENABLED": "true" if args.school_invitation_checks else "false",
        }
        if args.school_test_roles:
            role_codes = {role: "z" + str(index).zfill(12) for index, role in enumerate(ROLES)}
            academy_env["ACADEMIXY_SCHOOL_ROLE_TEST_ENABLED"] = "true"
            academy_env["ACADEMIXY_SCHOOL_ROLE_TEST_PROFILES"] = json.dumps(role_codes, separators=(",", ":"))
        for path, values in ((auth_root / ".env", auth_env), (api_root / ".env.local", academy_env)):
            path.write_text("".join(f"{key}={value}\n" for key, value in values.items()), encoding="ascii")

        # Only the disposable copies accept HTTP for this exact loopback issuer and local SMTP capture.
        replace_once(auth_root / "src/Oidc.php", "($parts['scheme'] ?? '') !== 'https'",
                     f"(($parts['scheme'] ?? '') !== 'https' && !(env('APP_ENV')==='testing' && $issuer==='{auth}'))")
        replace_once(auth_root / "bootstrap.php", 'form-action \'self\'".$formOrigins.',
                     f'form-action \'self\' {academy}".$formOrigins.')
        replace_once(auth_root / "src/Mailer.php", "$mail->CharSet = 'UTF-8';",
                     f"""if (env('APP_ENV') === 'testing' && $host === '{LOOPBACK}' && $port === {smtp.server_address[1]}) {{
                         $mail->SMTPSecure = ''; $mail->SMTPAutoTLS = false;
                     }}
                     $mail->CharSet = 'UTF-8';""")
        result = json.loads(command(["php", "scripts/local/seed-role-demo.php"], overrides={
            **config, **academy_env, "ACADEMIXY_CHECKPOINT": "isolated-synthetic-v1",
        }))
        if args.school_test_roles:
            rows = "".join(
                f"""INSERT INTO users (user_code,email,password,first_name,last_name,school_id,status)
                    SELECT '{code}','qa-{role}@academixy.invalid','!qa-disabled!','Test','{role}',id,'active' FROM schools WHERE code='QA-SCHOOL';
                    INSERT INTO user_roles (user_id,role_id) SELECT LAST_INSERT_ID(),id FROM roles WHERE role_name='{role}';
                """ for role, code in role_codes.items()
            )
            command([*cli, academy_name], "UPDATE schools SET school_code='cdb8e45382e08' WHERE code='QA-SCHOOL';" + rows, db_env)
        def delivery_worker():
            return json.loads(command(["php", "scripts/local/check-school-delivery.php"], overrides={
                **env, **academy_env, "ACADEMIXY_CHECKPOINT": "isolated-synthetic-v1",
            }))
        if args.delivery_only:
            output = {"status": "passed", "school_code": result["school_code"], "delivery_worker": delivery_worker()}
            args.report.write_text(json.dumps(output, indent=2), encoding="utf-8")
            print(json.dumps(output), flush=True)
            return
        for web_server, folder, router, label in (
            (auth_web, auth_root, "index.php", "auth"),
            (academy_web, api_root, "router.php", "academixy"),
        ):
            web_server.upstream = free_port()
            sessions = folder / "sessions"
            sessions.mkdir()
            if label == "auth":
                # PHP's router serves static Auth assets only; requests for internal files are refused by LocalWeb.
                (folder / "fixture-router.php").write_text(
                    "<?php if (str_starts_with($_SERVER['REQUEST_URI'],'/assets/') && is_file(__DIR__.parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH))) return false; require __DIR__.'/index.php';",
                    encoding="ascii",
                )
                router = "fixture-router.php"
            process(["php","-d",f"session.save_path={sessions}","-S",f"{LOOPBACK}:{web_server.upstream}","-t",str(folder),str(folder / router)], root, label)
            start(web_server)
        browser_config = {"academy": academy, "auth": auth, "mail": mail, "roles": ROLES}
        auth_roles = ["admin"] if args.school_test_roles and not args.role_matrix else ROLES
        browser_config["authRoles"] = auth_roles
        target = academy + "/api/auth/ieosuia/start?screen_hint=signup"
        trail = []
        for _ in range(6):
            url = urlsplit(target)
            origin = f"{url.scheme}://{url.netloc}"
            if origin not in {academy, auth}:
                raise RuntimeError("Signup probe was redirected outside the fixture.")
            conn = http.client.HTTPConnection(LOOPBACK, url.port, timeout=10)
            try:
                conn.request("GET", url.path + ("?" + url.query if url.query else ""))
                response = conn.getresponse()
                status, location = response.status, response.getheader("Location")
                response.read()
            except OSError as error:
                raise RuntimeError(f"Signup probe at {url.path} failed after {trail}: {type(error).__name__}") from None
            finally:
                conn.close()
            trail.append((url.path, status))
            if not location:
                break
            target = urljoin(target, location)
        if trail[-1] != ("/register", 200):
            raise RuntimeError(f"Signup probe did not reach the Central registration form: {trail}")
        cfg.write_text(json.dumps(browser_config), encoding="utf-8")
        browser = ["node", "scripts/local/central-role-demo-browser.mjs", str(cfg)]
        def browser_check(step):
            try:
                return json.loads(command([*browser, step], overrides=config))
            except RuntimeError as error:
                diagnostics = []
                for name in ("auth", "academixy"):
                    diagnostics.extend(line for line in (root / f"{name}.log").read_text(errors="replace").splitlines()
                                       if re.search(r"SQLSTATE|Fatal error|Uncaught|central auth failed:|Auth error", line, re.I))
                raise RuntimeError("\n".join(diagnostics[-8:]).replace(password, "[redacted]") + "\n" + str(error)) from None
        verified = browser_check("verify")
        rows = command([*cli, "--batch", "--skip-column-names", auth_name], """SELECT c.email,c.uuid
            FROM customer_accounts c JOIN customer_app_access x ON x.customer_account_id=c.id
            JOIN applications a ON a.id=x.application_id
            WHERE c.status='active' AND c.email_verified_at IS NOT NULL AND x.status='active' AND a.slug='academixy';""", db_env)
        identities = dict(line.split("\t") for line in rows.splitlines())
        if set(identities) != {role + "@academy.test" for role in auth_roles} or set(item["role"] for item in verified) != set(auth_roles):
            raise RuntimeError("Verified Auth membership differs from the fixture.")
        assignments = []
        for email, subject in identities.items():
            if not re.fullmatch("[0-9a-f-]{36}", subject):
                raise RuntimeError("Unexpected fixture subject format")
            assignments.append(f"UPDATE users SET identity_issuer='{auth}',identity_subject='{subject}' WHERE email='{email}';")
        command([*cli, academy_name], "START TRANSACTION;"+"".join(assignments)+"COMMIT;", db_env)
        if args.role_matrix:
            command([*cli, academy_name], """
                INSERT INTO schools(name,code,email,subscription_tier,school_code,school_type)
                VALUES ('Unassigned Fixture School','QA-CONTROL','control@academy.test','legacy','QaControl0001','combined');
                INSERT INTO students(school_id,student_id,student_code,first_name,last_name)
                SELECT id,'QA-CONTROL-LEARNER','QaControl0002','Unassigned','Fixture' FROM schools WHERE code='QA-CONTROL';
                INSERT INTO users(school_id,email,password,first_name,last_name,status,user_code)
                SELECT id,'other-driver@academy.test','fixture-disabled','Other','Fixture','inactive','QaControl0003'
                FROM schools WHERE code='QA-SCHOOL';
                INSERT INTO drivers(school_id,user_id,license_number,license_expiry_date,emergency_contact_name,emergency_contact_phone)
                SELECT school_id,id,'QA-OTHER-DRIVER',DATE_ADD(CURDATE(),INTERVAL 1 YEAR),'Fictional contact','0000000000'
                FROM users WHERE email='other-driver@academy.test';
            """, db_env)
            sql = """
                SELECT
                  (SELECT id FROM schools WHERE code='QA-CONTROL'),
                  (SELECT id FROM students WHERE student_id='QA-0-0'),
                  (SELECT id FROM students WHERE student_id='QA-2-0'),
                  (SELECT id FROM assignments WHERE title='Literacy worksheet (published)'),
                  (SELECT d.id FROM drivers d JOIN users u ON d.user_id=u.id WHERE u.email='driver@academy.test'),
                  (SELECT d.id FROM drivers d JOIN users u ON d.user_id=u.id WHERE u.email='other-driver@academy.test');
            """
            numbers = command([*cli, "--batch", "--skip-column-names", academy_name], sql, db_env)
            fields = ["otherSchool", "ownStudent", "unrelatedStudent", "assignment", "driverProfile", "otherDriver"]
            browser_config["matrix"] = dict(zip(fields, map(int, numbers.strip().split("\t")), strict=True))
            if args.extended_role_checks:
                command([*cli, academy_name], """
                    INSERT INTO schools(name,code,email,subscription_tier,school_code,school_type)
                    VALUES ('Secondary Fixture School','QA-SECONDARY','secondary@academy.test','legacy','QaControl0004','combined');
                    INSERT INTO user_school_access(user_id,school_id,role_in_school,access_level)
                    SELECT u.id,s.id,'staff','view' FROM users u CROSS JOIN schools s
                    WHERE u.email='admin@academy.test' AND s.code='QA-SECONDARY';
                """, db_env)
                result_id = command([*cli, "--batch", "--skip-column-names", academy_name],
                                    "SELECT id FROM schools WHERE code='QA-SECONDARY';", db_env)
                browser_config["matrix"]["secondarySchool"] = int(result_id.strip())
            if args.finance_pilot:
                command([*cli, academy_name], "UPDATE schools SET school_code='cdb8e45382e08' WHERE code='QA-SCHOOL';", db_env)
                browser_config["matrix"]["financePilot"] = True
            cfg.write_text(json.dumps(browser_config), encoding="utf-8")
        signed_in = browser_check("signin")
        report = {
            "status": "ready", "url": academy + "/api/auth/ieosuia/start?prompt=login", "mail_catcher": mail + "/",
            "school_code": "cdb8e45382e08" if args.school_test_roles or args.finance_pilot else result["school_code"],
            "accounts": {role: result["accounts"][role] for role in auth_roles},
            "verification": verified, "sign_in": signed_in, "loopback_only": True,
        }
        if args.extended_role_checks:
            try:
                report["delivery_worker"] = delivery_worker()
            except RuntimeError as error:
                report["delivery_worker"] = {"fixture_failed": str(error)}
        if args.school_invitation_checks:
            command([*cli, academy_name], """
                SET @student = (SELECT id FROM users WHERE email='student@academy.test');
                SET @home = (SELECT id FROM schools WHERE code='QA-CONTROL');
                DELETE FROM user_school_access WHERE user_id=@student;
                UPDATE users SET school_id=@home WHERE id=@student;
                INSERT INTO user_school_access (user_id,school_id,role_in_school,is_primary,access_level)
                    VALUES (@student,@home,'student',1,'full');
            """, db_env)
            report["school_invitation"] = browser_check("membership")
        if args.school_test_roles:
            report["test_role_switcher"] = browser_check("test_roles")
        if args.test_role_api_overlay:
            report["role_overlay_pins"] = pins
        if any(not row.get("matrix_passed", True) for row in signed_in):
            report["status"] = "matrix_failed"
        args.report.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps(report), flush=True)
        if report["status"] == "matrix_failed":
            raise RuntimeError("Role matrix has failures; see the report.")
        if not args.check_only:
            try:
                while True:
                    time.sleep(30)
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--auth", type=lambda s: Path(s).resolve(strict=True), required=True)
    parser.add_argument("--database", type=lambda s: Path(s).resolve(strict=True), required=True)
    parser.add_argument("--frontend", type=lambda s: Path(s).resolve(strict=True), default=ROOT / "dist")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--report", type=lambda s: Path(s).resolve(), required=True)
    parser.add_argument("--check-only", action="store_true", help="Stop the fixture after verification.")
    parser.add_argument("--role-matrix", action="store_true", help="Also verify role boundaries and workflow actions.")
    parser.add_argument("--extended-role-checks", action="store_true", help="Enable fixture-only billing and verify delivery gates and school switching.")
    parser.add_argument("--billing-form", action="store_true", help="Exercise the invoice creation form in the supplied frontend.")
    parser.add_argument("--finance-pilot", action="store_true", help="Scope finance to the seed school in a disposable fixture.")
    parser.add_argument("--delivery-only", action="store_true", help="Exercise the seeded school with an in-process delivery provider and exit.")
    parser.add_argument("--school-invitation-checks", action="store_true", help="Capture a school invitation and verify acceptance and the default-school setting.")
    parser.add_argument("--school-test-roles", action="store_true", help="Verify one Central login can switch into nine read-only test profiles.")
    parser.add_argument("--test-role-api-overlay", type=lambda s: Path(s).resolve(strict=True))
    arguments = parser.parse_args()
    if arguments.extended_role_checks and (not arguments.role_matrix or not arguments.check_only):
        parser.error("--extended-role-checks requires --role-matrix and --check-only")
    if arguments.billing_form and not arguments.extended_role_checks:
        parser.error("--billing-form requires --extended-role-checks")
    if arguments.finance_pilot and not arguments.billing_form:
        parser.error("--finance-pilot requires --billing-form")
    if arguments.school_invitation_checks and (not arguments.role_matrix or not arguments.check_only or arguments.delivery_only):
        parser.error("--school-invitation-checks requires --role-matrix and --check-only")
    if arguments.school_test_roles and (not arguments.check_only or arguments.delivery_only):
        parser.error("--school-test-roles requires --check-only")
    if arguments.test_role_api_overlay and not arguments.school_test_roles:
        parser.error("--test-role-api-overlay requires --school-test-roles")
    with tempfile.TemporaryDirectory(prefix="academixy-central-role-demo-") as temp:
        folder = Path(temp)
        run(arguments, folder / "browser.json", folder)
