"""Run the role fixture against disposable MariaDB and the real loopback API."""
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
ROLES = "owner master admin developer teacher staff driver student parent".split()
PASSWORD = os.environ.get("ACADEMIXY_DEMO_PASSWORD") or secrets.token_urlsafe(16)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def ready(process, port):
    for _ in range(150):
        if process.poll() is not None:
            raise RuntimeError(f"Owned service exited during startup on port {port}")
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f"Owned service did not listen on port {port}")


def request(base, path, *, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        base + path, None if data is None else json.dumps(data).encode(), headers
    )
    try:
        with OPENER.open(request, timeout=10) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def check(bin_dir, directory):
    safe_names = {
        "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "COMSPEC", "PATHEXT",
        "USERPROFILE", "LOCALAPPDATA", "APPDATA",
    }
    env = {key: value for key, value in os.environ.items() if key.upper() in safe_names}
    db_port, api_port = free_port(), free_port()
    while api_port == db_port:
        api_port = free_port()
    target = "academixy_local_demo" + secrets.token_hex(6)
    db_password = secrets.token_hex(32)
    config = {
        "APP_ENV": "local",
        "ACADEMIXY_CHECKPOINT": "isolated-synthetic-v1",
        "APP_URL": f"http://127.0.0.1:{api_port}",
        "API_URL": f"http://127.0.0.1:{api_port}/api",
        "DB_HOST": "127.0.0.1",
        "DB_PORT": str(db_port),
        "DB_NAME": target,
        "DB_USERNAME": "root",
        "DB_PASSWORD": db_password,
        "JWT_SECRET": secrets.token_hex(32),
        "MAIL_TRANSPORT": "log",
    }
    cli = [
        str(bin_dir / "mariadb.exe"), "--no-defaults", "--protocol=tcp", "--host=127.0.0.1",
        f"--port={db_port}", "--user=root",
    ]
    data = directory / "data"
    subprocess.run([
        str(bin_dir / "mariadb-install-db.exe"), f"--datadir={data}", f"--port={db_port}",
    ], env=env, check=True, capture_output=True, timeout=60)

    api = directory / "api"
    shutil.copytree(ROOT / "api", api, ignore=shutil.ignore_patterns(".env*", "environment.path", "staging.required"))
    (api / ".env.local").write_text("".join(f"{key}={value}\n" for key, value in config.items()))
    base = config["API_URL"]
    owned = []
    database_log = (directory / "database.log").open("w")
    try:
        database = subprocess.Popen([
            str(bin_dir / "mariadbd.exe"), "--no-defaults", f"--datadir={data}", f"--port={db_port}",
            "--bind-address=127.0.0.1", "--skip-log-bin", "--innodb-buffer-pool-size=64M",
            "--console",
        ], env=env, stdout=database_log, stderr=database_log, creationflags=subprocess.CREATE_NO_WINDOW)
        owned.append(database)
        try:
            ready(database, db_port)
        except RuntimeError:
            database_log.flush()
            sys.stderr.write((directory / "database.log").read_text(errors="replace")[-2400:])
            raise
        subprocess.run(cli, env=env, input=f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{db_password}';",
                       text=True, check=True, capture_output=True, timeout=15)
        seed_env = {
            **env, **config, "ACADEMIXY_DEMO_PASSWORD": PASSWORD,
        }
        command = ["php", str(ROOT / "scripts/local/seed-role-demo.php")]
        run = subprocess.run(command, env=seed_env, text=True, capture_output=True, timeout=120)
        if run.returncode:
            raise RuntimeError(run.stderr.replace(db_password, "[redacted]").replace(PASSWORD, "[redacted]"))
        report = json.loads(run.stdout)
        rerun = subprocess.run(command, env=seed_env, capture_output=True, timeout=15)
        if rerun.returncode == 0 or b"database exists" not in rerun.stderr:
            raise RuntimeError("Existing fixture database was not refused")

        with (directory / "api-errors.log").open("w") as log:
            service = subprocess.Popen([
                "php", "-S", f"127.0.0.1:{api_port}", "-t", str(api), str(api / "router.php"),
            ], cwd=directory, env={**env, "ACADEMIXY_CHECKPOINT": config["ACADEMIXY_CHECKPOINT"]},
                stdout=log, stderr=log, creationflags=subprocess.CREATE_NO_WINDOW)
            owned.append(service)
            ready(service, api_port)
            verified = []
            student_visibility = {}
            try:
                for role in ROLES:
                    status, body = request(base, "/auth/login", data={
                        "email": report["accounts"][role], "password": PASSWORD,
                    })
                    login = body.get("data", {})
                    if status != 200 or login["user"]["role"] != role:
                        raise RuntimeError(f"{role} login returned HTTP {status}")
                    status, body = request(base, "/auth/me", token=login["token"])
                    if status != 200 or body["data"]["role"] != role:
                        raise RuntimeError(f"{role} session readback returned HTTP {status}")
                    verified.append(role)
                    expected = {"admin": 48, "teacher": 12, "parent": 2, "student": 1}
                    if role in expected:
                        status, body = request(base, "/students", token=login["token"])
                        if status != 200 or body.get("meta", {}).get("total") != expected[role]:
                            raise RuntimeError(f"Unexpected student list scope for {role} (HTTP {status})")
                        student_visibility[role] = body["meta"]["total"]
            except Exception:
                log.flush()
                sys.stderr.write((directory / "api-errors.log").read_text(errors="replace")[-2400:])
                raise
        return {
            **report, "verified_login_roles": verified, "student_visibility": student_visibility,
            "duplicate_seed_refused": True,
        }
    finally:
        for process in reversed(owned):
            if process.poll() is None:
                if process is owned[0]:
                    admin = bin_dir / "mariadb-admin.exe"
                    try:
                        stop = subprocess.run([str(admin), *cli[1:], "shutdown"], timeout=10,
                                              capture_output=True, env={**env, "MYSQL_PWD": db_password})
                        if stop.returncode:
                            process.terminate()
                    except subprocess.TimeoutExpired:
                        process.terminate()
                else:
                    process.terminate()
                try:
                    process.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=10)
        database_log.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="academixy-role-demo-") as tmp:
        result = check(Path(sys.argv[1]).resolve(), Path(tmp))
    print(json.dumps(result, indent=2))
