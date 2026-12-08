"""Run against a new private, loopback-only portable MariaDB instance."""
import csv
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time


def main():
    binaries = Path(sys.argv[1]).resolve(strict=True)
    root = Path(__file__).resolve().parents[2]
    password = secrets.token_hex(32)
    marker = secrets.token_hex(32)
    env = {key: value for key, value in os.environ.items() if key.upper() in {
        "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "COMSPEC", "PATHEXT", "USERPROFILE", "LOCALAPPDATA", "APPDATA"
    }}

    def run(args, sql=None, settings=None):
        proc = subprocess.run(args, input=sql, text=True, encoding="utf-8", errors="replace", capture_output=True,
                              cwd=root, env=env if settings is None else settings, timeout=60)
        if proc.returncode:
            raise RuntimeError((proc.stdout + proc.stderr).replace(password, "[redacted]").replace(marker, "[redacted]"))
        return proc.stdout

    with tempfile.TemporaryDirectory(prefix="academixy-school-authority-") as name:
        private = Path(name)
        sid = next(row[1] for row in csv.reader(run(["whoami", "/user", "/fo", "csv", "/nh"]).splitlines())
                   if len(row) > 1 and row[1].startswith("S-1-"))
        run(["icacls", name, "/inheritance:r", "/grant:r", "*"+sid+":(OI)(CI)F", "*S-1-5-18:(OI)(CI)F"])
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        data = private / "data"
        run([str(binaries / "mariadb-install-db.exe"), "--datadir="+str(data), "--port="+str(port)])
        log_file = private / "maria.log"
        with log_file.open("w", encoding="utf-8") as log:
            server = subprocess.Popen([str(binaries / "mariadbd.exe"), "--no-defaults", "--datadir="+str(data),
                                       "--bind-address=127.0.0.1", "--port="+str(port), "--skip-log-bin",
                                       "--innodb-buffer-pool-size=64M"], stdout=log, stderr=log, env=env,
                                      creationflags=subprocess.CREATE_NO_WINDOW)
            owned = False
            settings = None
            try:
                for _ in range(100):
                    if server.poll() is not None:
                        raise RuntimeError("Owned MariaDB exited during startup")
                    try:
                        with socket.create_connection(("127.0.0.1", port), timeout=.2):
                            break
                    except OSError:
                        time.sleep(.1)
                else:
                    raise RuntimeError("Owned MariaDB did not start")
                cli = [str(binaries / "mariadb.exe"), "--no-defaults", "--host=127.0.0.1", "--protocol=tcp",
                       "--port="+str(port), "--user=root"]
                # First confirm the listener serves the private data directory before any SQL writes.
                actual = run(cli+["--batch", "--skip-column-names", "-e", "SELECT @@datadir"]).strip()
                if Path(actual).resolve() != data.resolve() or server.poll() is not None:
                    raise RuntimeError("Loopback listener is not the owned MariaDB")
                owned = True
                run(cli, f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{password}';"
                    "CREATE DATABASE academixy_local_schoolauthority CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
                    "CREATE DATABASE academixy_local_qrupgrade CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
                    "CREATE DATABASE academixy_authority_fixture; USE academixy_authority_fixture;"
                    "CREATE TABLE fixture_sentinel(marker CHAR(64));"
                    f"INSERT INTO fixture_sentinel VALUES('{marker}');")
                settings = dict(env, MYSQL_PWD=password, ACADEMIXY_AUTHORITY_TEST_PORT=str(port),
                                ACADEMIXY_AUTHORITY_TEST_MARKER=marker, ACADEMIXY_AUTHORITY_TEST_PRIVATE=str(private))
                if os.getenv("ACADEMIXY_TEST_SCHOOL_WORKFLOWS") == "1":
                    settings["ACADEMIXY_TEST_SCHOOL_WORKFLOWS"] = "1"
                result = json.loads(run(["php", "scripts/school-profile/school-authority.test.php"], settings=settings))
                try:
                    result["canonical"] = json.loads(run(
                        ["php", "scripts/school-profile/school-authority.test.php", "--canonical"], settings=settings))
                except RuntimeError as error:
                    print(json.dumps(result), file=sys.stderr)
                    raise error
                if len(sys.argv) == 3:
                    with socket.socket() as listener:
                        listener.bind(("127.0.0.1", 0))
                        http_port = listener.getsockname()[1]
                    token = secrets.token_hex(32)
                    import hashlib
                    http_env = dict(settings, SCHOOL_AUTHORITY_QR_ENABLED="true",
                                    SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID="fixture-client",
                                    SCHOOL_AUTHORITY_QR_TOKEN_SHA256=hashlib.sha256(token.encode()).hexdigest())
                    test_file = "scripts/school-profile/school-authority-http.test.php"
                    with (private / "http.log").open("w", encoding="utf-8") as http_log:
                        http = subprocess.Popen(["php", "-S", f"127.0.0.1:{http_port}", test_file], cwd=root,
                                                env=http_env, stdout=http_log, stderr=http_log,
                                                creationflags=subprocess.CREATE_NO_WINDOW)
                        try:
                            for _ in range(50):
                                if http.poll() is not None:
                                    raise RuntimeError("Owned HTTP server exited")
                                http_log.flush()
                                if "Development Server" in (private / "http.log").read_text(errors="replace"):
                                    break
                                time.sleep(.1)
                            else:
                                raise RuntimeError("Owned HTTP server did not start")
                            result["qr_http"] = json.loads(run(["php", test_file, sys.argv[2], str(http_port)],
                                                               settings=dict(settings, ACADEMIXY_AUTHORIZATION_TOKEN=token)))
                        finally:
                            if http.poll() is None:
                                http.terminate()
                                http.wait(timeout=15)
            except Exception:
                print(log_file.read_text(encoding="utf-8", errors="replace")[-3000:].replace(name, "[private]"),
                      file=sys.stderr)
                raise
            finally:
                if owned and settings is not None and server.poll() is None:
                    try:
                        run([str(binaries / "mariadb-admin.exe"), "--no-defaults", "--host=127.0.0.1",
                             "--protocol=tcp", "--port="+str(port), "--user=root", "shutdown"], settings=settings)
                        server.wait(timeout=15)
                    except (RuntimeError, subprocess.TimeoutExpired):
                        pass
                if server.poll() is None:
                    server.terminate()
                    server.wait(timeout=15)
        print(json.dumps(result | {"owned_db_stopped": server.poll() is not None, "loopback_only": True}))


if __name__ == "__main__":
    main()
