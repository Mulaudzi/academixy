"""Exercise the real API routes with a disposable school and synthetic CSV."""
import base64
import json
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import time
import urllib.error
import urllib.request


def run_http(root, scratch, environment, database_client):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    site = scratch / "web"
    site.mkdir()
    shutil.copytree(root / "api", site / "api", ignore=shutil.ignore_patterns(".env*", ".htaccess", ".user.ini",
                                                                           "environment.path", "staging.required", "storage", "uploads"))
    db_dir = scratch / "previews"
    db_dir.mkdir()
    consent = scratch / "dpa.txt"
    origin = f"http://127.0.0.1:{port}"
    config = {
        "APP_ENV": "local", "APP_URL": origin, "DB_HOST": "127.0.0.1",
        "DB_PORT": environment["ROSTER_TEST_PORT"], "DB_NAME": environment["ROSTER_TEST_DB"],
        "DB_USERNAME": "root", "DB_PASSWORD": environment.get("ROSTER_TEST_PASSWORD", ""),
        "JWT_SECRET": secrets.token_hex(32), "ROSTER_IMPORT_ENABLED": "1",
        "ROSTER_IMPORT_KEY_B64": base64.b64encode(secrets.token_bytes(32)).decode(),
        "ROSTER_IMPORT_DPA_VERSION": "synthetic-http",
        "ROSTER_IMPORT_DPA_PATH": str(consent), "ROSTER_IMPORT_TMP_DIR": str(db_dir),
    }
    (site/"api"/".env.local").write_text("".join(f"{key}={value}\n" for key,value in config.items()),encoding="utf-8")
    seed = """
    INSERT INTO schools (id,name,school_code) VALUES(300,'Synthetic API school','0a0000000000a');
    INSERT INTO users (id,email,password,school_id,status) VALUES
      (10001,'fixture-owner@example.test','unusable',300,'active'),
      (10002,'fixture-teacher@example.test','unusable',300,'active');
    INSERT INTO user_roles(user_id,role_id) SELECT 10001,id FROM roles WHERE role_name='owner';
    INSERT INTO user_roles(user_id,role_id) SELECT 10002,id FROM roles WHERE role_name='teacher';
    """
    subprocess.run(database_client, input=seed.encode(), env=environment, timeout=10, check=True, capture_output=True)
    tokens = subprocess.run(
        ["php","-r", "putenv('APP_ENV=local'); require 'api/config/db.php'; require 'api/middleware/AuthMiddleware.php'; "
         "echo json_encode([AuthMiddleware::generateToken(10001,'fixture-owner@example.test','owner',300),"
         "AuthMiddleware::generateToken(10002,'fixture-teacher@example.test','teacher',300)]);"],
        cwd=site,timeout=10,check=True,capture_output=True,
    )
    owner,teacher = json.loads(tokens.stdout)
    def req(suffix, *, token=None, body=None, raw=None, mapping=None):
        headers = {}
        if token:
            headers["Authorization"] = "Bearer "+token
        if raw is not None:
            headers["Content-Type"] = "application/octet-stream"
            raw = raw.encode()
        elif body is not None:
            headers["Content-Type"] = "application/json"
            raw = json.dumps(body).encode()
        if mapping is not None:
            headers["X-Roster-Mapping"] = json.dumps(mapping)
        request = urllib.request.Request(origin + "/api/v1/onboarding/import"+suffix,data=raw,headers=headers)
        try:
            response = urllib.request.urlopen(request,timeout=5)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            return response.status, json.load(response)
    with (scratch/"php.log").open("wb") as logs:
        server = subprocess.Popen(["php","-S",f"127.0.0.1:{port}","api/router.php"],cwd=site,
                                  stdout=logs,stderr=logs,creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            for _ in range(100):
                try:
                    with socket.create_connection(("127.0.0.1",port),timeout=0.1): pass
                    break
                except OSError:
                    time.sleep(0.05)
            else:
                raise RuntimeError("HTTP test server unavailable")
            upload = "?format=csv&year="+str(time.localtime().tm_year)
            csv = "Student No,First name,Surname,Grade\n0001,Fixture,HTTP Learner,7\n"
            assert req(upload,raw=csv)[0] == 401
            assert req(upload,token=teacher,raw=csv)[0] == 403
            rejected = req(upload,token=owner,raw=csv)
            assert rejected[0] == 403,rejected
            assert not list(db_dir.iterdir())
            print("PASS native HTTP refuses anonymous, teacher and missing DPA before scratch allocation")
            code, agreement = req("/agreement",token=owner)
            assert code == 200,agreement
            agreement = agreement["data"]
            acceptance = dict(version=agreement["version"],sha256=agreement["sha256"],
                              authorized=True,accepted=True,lawful_basis="legal_authority")
            assert req("/agreement",token=owner,body=acceptance)[0] == 200
            code, suggested = req(upload,token=owner,raw=csv)
            assert code == 200 and suggested["data"]["mapping_required"],suggested
            code, preview = req(upload,token=owner,raw=csv,mapping=suggested["data"]["suggested"])
            assert code == 200 and preview["data"]["counts"]["new"] == 1,preview
            result = req("/commit",token=owner,body={"ticket":preview["data"]["ticket"]})
            assert result[0] == 200 and result[1]["data"]["committed"],result
            assert req("/commit",token=owner,body={"ticket":preview["data"]["ticket"]}) == result
            assert not list(db_dir.iterdir())
            print("PASS native HTTP agreement, mapping, preview, commit, replay and raw source cleanup")
        finally:
            server.terminate()
            server.wait(timeout=8)
