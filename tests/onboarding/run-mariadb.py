"""Run the roster acceptance suite against a disposable loopback MariaDB."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import time
from http_fixture import run_http

ROOT = Path(__file__).resolve().parents[2]
BIN = ROOT / "storage/local/tools/mariadb-11.4.14/mariadb-11.4.14-winx64/bin"
LOOPBACK = "127.0.0.1"

with socket.socket() as reserved:
    reserved.bind((LOOPBACK, 0))
    port = reserved.getsockname()[1]

with tempfile.TemporaryDirectory(prefix="academixy-roster-test-") as directory:
    scratch = Path(directory).resolve()
    data = scratch / "database"
    subprocess.run([str(BIN/"mariadb-install-db.exe"),f"--datadir={data}",f"--port={port}"],check=True,
                   capture_output=True,timeout=30)
    with (scratch/"db.log").open("wb") as log:
        db = subprocess.Popen([str(BIN/"mariadbd.exe"),"--no-defaults",f"--datadir={data}",f"--port={port}",
                               f"--bind-address={LOOPBACK}","--skip-log-bin","--innodb-buffer-pool-size=64M",
                               "--character-set-server=utf8mb4","--collation-server=utf8mb4_unicode_ci",
                               "--explicit-defaults-for-timestamp=1","--console"],
                              stdout=log,stderr=log,creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            client = ["--no-defaults","--protocol=TCP",f"--host={LOOPBACK}",f"--port={port}","--user=root"]
            client_env = {key: value for key, value in os.environ.items() if key not in ("MYSQL_PWD", "MARIADB_PWD")}
            for attempt in range(100):
                if db.poll() is not None:
                    raise RuntimeError("Owned MariaDB test server failed to start")
                try:
                    ready = subprocess.run([str(BIN/"mariadb.exe"),*client,"--execute=SELECT 1"],env=client_env,capture_output=True,timeout=2)
                    if ready.returncode == 0:
                        break
                except subprocess.TimeoutExpired:
                    pass
                time.sleep(0.15)
            else:
                raise RuntimeError("MariaDB startup timed out")
            database = "academixy_local_roster" + secrets.token_hex(5)
            password = secrets.token_hex(24)
            commands = ("CREATE DATABASE "+database+" CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
                        "ALTER USER 'root'@'localhost' IDENTIFIED BY '"+password+"';")
            subprocess.run([str(BIN/"mariadb.exe"),*client],input=commands.encode(),env=client_env,
                           capture_output=True,check=True,timeout=8)
            client_env["MYSQL_PWD"] = password
            env = {**client_env,"ROSTER_TEST_PORT":str(port),"ROSTER_TEST_DB":database,
                   "ROSTER_TEST_DIR":str(scratch),"ROSTER_TEST_PASSWORD":password}
            subprocess.run(["php",str(ROOT/"tests/onboarding/roster.php")],cwd=ROOT,env=env,check=True,timeout=95)
            run_http(ROOT,scratch,env,[str(BIN/"mariadb.exe"),*client,database])
        finally:
            subprocess.run([str(BIN/"mariadb-admin.exe"),*client,"shutdown"],env=client_env,capture_output=True,timeout=10)
            try:
                db.wait(timeout=10)
            except subprocess.TimeoutExpired:
                db.terminate()
                db.wait(timeout=10)
