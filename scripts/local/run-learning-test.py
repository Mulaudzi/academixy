"""Run classroom and assignment HTTP checks on a disposable Docker MariaDB."""
import base64
import argparse
from contextlib import contextmanager, nullcontext
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import sys
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
IMAGE = "mariadb:10.6.28"
APP = "vpaas-magic-cookie-" + "a" * 32

def run(args, **kw):
    return subprocess.run(args, check=True, capture_output=True, text=True, **kw).stdout

def check_headroom():
    if os.name == "nt" and shutil.disk_usage("C:/").free < 7 * 1024**3:
        raise RuntimeError("C: is below the 7 GiB fixture cancellation margin for the 6.5 GiB hold")


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


@contextmanager
def fixture_database(bin_path, temporary, name, password, env):
    if bin_path:
        bin_path = bin_path.resolve(strict=True)
        port = free_port()
        data = temporary/"database"
        args = ["--no-defaults","--protocol=tcp","--host=127.0.0.1",f"--port={port}","--user=root"]
        run([str(bin_path/"mariadb-install-db.exe"),f"--datadir={data}",f"--port={port}"],env=env)
        with (temporary/"database.log").open("w") as log:
            database = subprocess.Popen([str(bin_path/"mariadbd.exe"),"--no-defaults",f"--datadir={data}",f"--port={port}",
                "--bind-address=127.0.0.1","--skip-log-bin","--innodb-buffer-pool-size=64M",
                "--character-set-server=utf8mb4","--collation-server=utf8mb4_unicode_ci","--explicit-defaults-for-timestamp=1"],
                stdout=log,stderr=log,env=env,creationflags=subprocess.CREATE_NO_WINDOW)
            try:
                admin=[str(bin_path/"mariadb-admin.exe"),*args]
                wait_for(lambda: subprocess.run([*admin,"ping","--silent"],env=env,capture_output=True).returncode==0)
                client=[str(bin_path/"mariadb.exe"),*args]
                observed=run([*client,"--batch","--skip-column-names","-e","SELECT @@datadir"],env=env).strip()
                if Path(observed).resolve()!=data.resolve(): raise RuntimeError("Unexpected MariaDB data directory")
                run(client,input=f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{password}'; "
                    "CREATE DATABASE academixy_local_learning CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",env=env)
                yield str(port)
            finally:
                if database.poll() is None:
                    try:
                        subprocess.run([*admin,"shutdown"],env=dict(env,MYSQL_PWD=password),capture_output=True,timeout=5)
                        database.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        database.terminate()
                        database.wait(timeout=10)
        return

    db_id = run(["docker","run","--pull=never","--rm","-d","--name",name,
                 *(["--tmpfs","/var/lib/mysql:rw,nosuid,nodev,size=512m"] if os.environ.get("ACADEMIXY_FIXTURE_DB_RAM")=="1" else []),
                 "--label","project=academixy","--label","purpose=school-workflows","--label","owner=academixy-local-tests",
                 "--label","run="+name,"-p","127.0.0.1::3306",
                 "-e","MARIADB_ROOT_PASSWORD","-e","MARIADB_DATABASE=academixy_local_learning",IMAGE,
                 "--character-set-server=utf8mb4","--collation-server=utf8mb4_unicode_ci","--explicit-defaults-for-timestamp=1"],
                 env=dict(env,MARIADB_ROOT_PASSWORD=password)).strip()
    try:
        mapping=run(["docker","port",db_id,"3306/tcp"],env=env).strip()
        if not mapping.startswith("127.0.0.1:"): raise RuntimeError("Invalid fixture port mapping")
        tcp=["docker","exec",db_id,"mariadb-admin","--protocol=tcp","-h","127.0.0.1","ping","--silent"]
        wait_for(lambda: subprocess.run(tcp,env=env,capture_output=True).returncode==0)
        yield mapping.split(":")[-1]
    finally:
        run(["docker","stop","-t","5",db_id],env=env)

def wait_for(check):
    for _ in range(120):
        try:
            if check():
                return
        except (OSError, subprocess.CalledProcessError):
            pass
        time.sleep(.25)
    raise RuntimeError("Fixture did not start")

def acceptance(base, fixture, webhook_key, owner_workflows_only=False, guardian_requests_only=False,
               sample_workflows_only=False, browser_setup_only=False, workspace_improvements=False, governance_api_only=False, governance_browser=False):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    count = 0

    def req(path, expected, actor=None, body=None, headers=None, method=None):
        nonlocal count
        check_headroom()
        headers = dict(headers or {})
        if actor:
            headers["Authorization"] = "Bearer " + fixture["tokens"][actor]
        if isinstance(body, dict):
            body = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(base + "/api/" + path, data=body, headers=headers, method=method)
        try:
            response = opener.open(request, timeout=8)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            data = response.read()
            actual = response.status
        if actual != expected:
            reason = ""
            if actual in (200, 401, 403, 404, 422, 500):
                try:
                    reason = str(json.loads(data).get("message", ""))
                except ValueError:
                    reason = "Non-JSON"
            raise RuntimeError(f"{path.split('/')[0]} expected {expected}, got {actual}: {reason}")
        count += 1
        return json.loads(data) if "application/json" in response.headers.get("Content-Type", "") else data

    def claims(token):
        payload = token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))

    def upload(path, expected, actor, fields, filename="sample.pdf", binary=b"%PDF-1.4\n%%EOF\n", field="document", content_type="application/pdf"):
        boundary = secrets.token_hex(16)
        lines = []
        for name, value in fields.items():
            lines += [f"--{boundary}".encode(), f'Content-Disposition: form-data; name="{name}"'.encode(),
                      b"", str(value).encode()]
        lines += [f"--{boundary}".encode(), f'Content-Disposition: form-data; name="{field}"; filename="{filename}"'.encode(),
                  f"Content-Type: {content_type}".encode(), b"", binary, f"--{boundary}--".encode(), b""]
        return req(path, expected, actor, b"\r\n".join(lines), {"Content-Type": "multipart/form-data; boundary=" + boundary})

    def owner_workflows():
        own, other = fixture["profileSchools"]
        own_profile, other_profile = f"settings/school/{own}", f"settings/school/{other}"
        own_record, other_record = f"schools/{own}", f"schools/{other}"
        assert req("auth/me", 200, "owner")["data"]["school_access_level"] == "full"
        assert req("auth/me", 200, "viewOnlyMaster")["data"]["school_access_level"] == "view"
        assert req(own_record, 200, "owner")["data"]["data"]["name"] == "Synthetic IEOSUIA School"
        assert any(school["name"] == "Synthetic IEOSUIA School" for school in req("schools", 200, "owner")["data"])
        req(own_profile, 200, "owner")
        req(own_profile+"/readiness", 200, "owner")
        req(own_profile, 200, "owner", {"school_type":"primary", "brand_primary":"#123456", "capability_transport":False}, method="PUT")
        req(own_record, 200, "owner", {"address":"Profile Owner QA Street"}, method="PUT")
        saved = req(own_profile, 200, "owner")["data"]
        assert saved["address"] == "Profile Owner QA Street" and saved["brand_primary"] == "#123456"
        assert saved["capability_transport"] is False
        req(own_profile, 403, "learner")
        req(own_profile, 403, "learner", {"name":"Denied"}, method="PUT")
        req(own_record, 403, "facilitator", {"address":"Denied"}, method="PUT")
        req(own_record, 403, "owner", {"status":"inactive"}, method="PUT")
        req(own_record, 403, "owner", {"school_group_id":1}, method="PUT")
        req(other_record, 404, "owner", {"name":"Denied"}, method="PUT")
        req(other_profile, 403, "owner", {"name":"Denied"}, method="PUT")
        req(other_profile, 200, "viewOnlyMaster")
        req(other_profile, 403, "viewOnlyMaster", {"name":"Denied"}, method="PUT")
        req(other_record, 403, "viewOnlyMaster", {"name":"Denied"}, method="PUT")
        assert req(own_profile, 200, "owner")["data"]["name"] == "Synthetic IEOSUIA School"
        for role in ("owner", "teacher"):
            fixture["tokens"]["testRole"] = req("auth/test-role", 200, "owner", {"role":role})["data"]["token"]
            profile = req("auth/me", 200, "testRole")["data"]
            assert profile["school_test_role_active"] is True
            assert profile["school_test_source_role"] == "owner"
            req("events", 403, "testRole", {})
            req("attendance", 403, "testRole", {})
            req("students", 403, "testRole", {"first_name":"Preview only","last_name":"Learner"})
            for format in ("csv", "pdf"):
                path = "export/grades/" + format
                if role == "owner":
                    result = req(path, 200, "testRole")
                    if format == "csv":
                        assert b"First Learner Test" in result and b"Other Learner Test" not in result
                    else:
                        assert result.startswith(b"%PDF-")
                    req(path+"?school_id="+str(other), 403, "testRole")
                else:
                    req(path, 403, "testRole")
            req("export/students/csv", 403, "testRole")
        del fixture["tokens"]["testRole"]
 
    def guardian_requests():
        endpoint = "guardian-requests"
        child = fixture["studentCodes"]["learner"]
        group_child = fixture["studentCodes"]["groupLearner"]
        another_child = fixture["studentCodes"]["peer"]
        outside_child = fixture["studentCodes"]["outsider"]
        def request(code, learner, kind="absence", **details):
            return {"request_code":code*32,"student_code":learner,"kind":kind,**details}

        def feed(actor):
            return req(endpoint, 200, actor)["data"]

        def review(code, actor, expected, decision, note=""):
            return req(endpoint+"/"+code*32+"/review", expected, actor, {"decision":decision,"review_note":note})

        def contacts():
            result = req("parents", 200, "facilitator")["data"]
            return next(row for row in result if row["first_name"] == "Fixture" and row["last_name"] == "Guardian")

        note = request("c",child,absence_date="2026-12-02",note="Fictional appointment")
        contact = request("d",child,"contact",email="updated@learning.test",phone="+27 12 555 0123")
        original = contacts()
        req(endpoint,401)
        req(endpoint,401,body=note)
        req(endpoint,403,"learner")
        req(endpoint,403,"facilitator",note)
        assert [row["student_code"] for row in feed("guardian")["children"]] == [child]
        assert [row["student_code"] for row in feed("groupGuardian")["children"]] == [group_child]
        assert not feed("unlinked")["children"]
        assert [row["student_code"] for row in feed("outsideGuardian")["children"]] == [outside_child]

        for actor in ["unlinked","outsideGuardian","groupGuardian"]:
            req(endpoint,403,actor,note)
            req(endpoint,403,actor,contact)
        for forbidden_child in [another_child,group_child,outside_child]:
            req(endpoint,403,"guardian",dict(note,student_code=forbidden_child))
            req(endpoint,403,"guardian",dict(contact,student_code=forbidden_child))

        req(endpoint,422,"guardian",dict(note,absence_date="2026-02-31"))
        req(endpoint,422,"guardian",dict(contact,email="malformed",phone=""))
        req(endpoint,201,"guardian",note)
        req(endpoint,200,"guardian",note)
        req(endpoint,409,"guardian",dict(note,note="Different reason"))
        req(endpoint,201,"guardian",contact)
        visible = feed("guardian")["requests"]
        assert len(visible) == 2 and all(row["status"] == "pending" for row in visible)
        assert not feed("groupGuardian")["requests"] and not feed("outsideGuardian")["requests"]
        assert len(feed("facilitator")["requests"]) == 2 and not feed("outsideAdmin")["requests"]
        assert contacts()["email"] == original["email"] and contacts()["phone"] == original["phone"]

        review("c","guardian",403,"approved")
        review("c","assignedTeacher",403,"approved")
        review("c","outsideAdmin",403,"approved")
        review("c","facilitator",422,"declined")
        review("c","facilitator",200,"declined","Please confirm the date.")
        review("c","facilitator",200,"declined","Please confirm the date.")
        review("c","facilitator",409,"approved")
        review("d","facilitator",200,"approved")
        review("d","facilitator",200,"approved")
        saved = contacts()
        assert saved["email"] == "updated@learning.test" and saved["phone"] == "+27 12 555 0123"
        assert req("auth/me",200,"guardian")["data"]["email"] == "guardian@learning.test"
        reviewed = {row["request_code"]: row for row in feed("guardian")["requests"]}
        assert reviewed["c"*32]["status"] == "declined" and reviewed["c"*32]["review_note"] == "Please confirm the date."
        assert reviewed["d"*32]["status"] == "approved" and reviewed["d"*32]["reviewed_at"]

        stale = request("e",child,"contact",phone="012 555 0110")
        newer = request("f",child,"contact",phone="012 555 0111")
        req(endpoint,201,"guardian",stale)
        req(endpoint,201,"guardian",newer)
        review("f","facilitator",200,"approved")
        review("e","facilitator",409,"approved")
        assert contacts()["phone"] == "012 555 0111"
        review("e","facilitator",200,"declined","A later update has already been applied.")

        if fixture.get("sampleAuditVersion"):
            extra = {
                "planned_leave": "Requesting leave for a fictional family appointment.",
                "attendance_correction": "Please check the morning attendance register.",
                "appointment": "Please arrange a meeting to discuss class progress.",
                "transport": "Please confirm where to meet the afternoon school bus.",
                "school_documents": "Please confirm how to request an enrollment letter.",
                "other": "Please explain the school uniform exchange process.",
            }
            assert set(feed("guardian")["request_types"]) == {"absence", "contact", *extra}
            req(endpoint,422,"guardian",request("a",child,"arbitrary",note="Not a valid category"))
            for code, (kind, details) in zip("123456", extra.items()):
                payload = request(code,child,kind,note=details)
                req(endpoint,422,"guardian",dict(payload,note=" "))
                req(endpoint,403,"guardian",dict(payload,student_code=outside_child))
                req(endpoint,201,"guardian",payload)
                req(endpoint,200,"guardian",payload)
                req(endpoint,409,"guardian",dict(payload,note="Changed request details"))
                review(code,"outsideAdmin",403,"approved")
                review(code,"facilitator",200,"approved","Reviewed by the school office.")
                rows = {row["request_code"]: row for row in feed("guardian")["requests"]}
                assert rows[code*32]["note"] == details and rows[code*32]["status"] == "approved"
                assert rows[code*32]["kind"] == kind and rows[code*32]["reviewed_at"]
            assert contacts()["phone"] == "012 555 0111"
            assert not feed("groupGuardian")["requests"] and not feed("outsideGuardian")["requests"]

    def audit_and_assistant():
        req("dashboard/activity",401)
        actions = {row["action"] for row in req("dashboard/activity",200,"owner")["data"]}
        assert "fixture.school.one" in actions and "fixture.school.two" not in actions
        assert "/dashboard/activity/full" in req("auth/me",200,"owner")["data"]["navigation"]["pages"]
        for actor in ("facilitator","fixtureMaster","outsideAdmin","guardian","learner","assignedTeacher","fixtureDeveloper","fixtureDriver","fixtureStaff"):
            req("dashboard/activity",403,actor)
            assert "/dashboard/activity/full" not in req("auth/me",200,actor)["data"]["navigation"]["pages"]
        req("dashboard/developer/metrics",403,"fixtureDeveloper")
        dev = req("home/developer",200,"fixtureDeveloper")["data"]
        assert "audit_logs" not in json.dumps(dev) and "activity_logs" not in json.dumps(dev)
        for actor,role in (("fixtureStaff","staff"),):
            data = req("dashboard/"+role+"/metrics",200,actor)["data"]
            assert "audit_logs" not in data and "activity_logs" not in data
        req("help/assistant",401,body={"question":"How do I find attendance?"})
        req("help/assistant",422,"guardian",{"question":"x"})
        answer = req("help/assistant",200,"guardian",
            {"question":"How do I send a guardian request for planned leave?", "use_gemini":True})["data"]
        assert answer["source"] == "guides" and any(link["path"] == "/dashboard/school-inbox" for link in answer["links"])
        assert "linked learner" in answer["answer"]
        parent = req("help/assistant",200,"guardian",{"question":"View the school audit trail"})["data"]
        assert all(link["path"] != "/dashboard/activity/full" for link in parent["links"])
        owner = req("help/assistant",200,"owner",{"question":"View the school audit trail"})["data"]
        assert any(link["path"] == "/dashboard/activity/full" for link in owner["links"])
        unknown = req("help/assistant",200,"owner",{"question":"xylophonation999"})["data"]
        assert not unknown["links"] and unknown["source"] == "chat" and "Which page are you on" in unknown["answer"]

    def sample_workflows():
        driver_path = "drivers/" + str(fixture["sampleDriver"])
        driver = "fixtureDriver"
        pdf = b"%PDF-1.4\n% Fictional transport clearance\n%%EOF\n"
        document = upload(driver_path+"/documents",201,driver,{},filename="synthetic-clearance.pdf",binary=pdf,field="file")["data"]
        download = document["url"].removeprefix("/api/")
        assert req(download,200,driver) == pdf
        req(download,401)
        req(download,403,"outsideAdmin")
        listing = req(driver_path+"/documents",200,driver)
        assert "synthetic-clearance" in json.dumps(listing)
        incident = {"incident_type":"mechanical_issue","incident_date":"2026-12-02T10:15","severity":"minor","description":"Synthetic mirror adjustment at the depot","location":"Fixture depot"}
        incident_key = {"Idempotency-Key": "synthetic-driver-incident-001"}
        req(driver_path+"/incidents",201,driver,incident,incident_key)
        assert incident["description"] in json.dumps(req(driver_path+"/incidents",200,driver))

        imports = {
            "classes": ("name,grade,section,capacity,academic_year\nFixture Imported Class,Grade 8,B,24,2026\n", "Fixture Imported Class"),
            "subjects": ("name,code,description\nFixture Imported Subject,FIXSCI,Synthetic science module\n", "Fixture Imported Subject"),
            "students": ("first_name,last_name,email,grade\nImported,Fixture,learner-import@example.test,Grade 8\n", "learner-import@example.test"),
        }
        for resource, (csv, marker) in imports.items():
            path = "imports/" + resource
            req(path+"/preview",403,"guardian",{"csv":csv})
            preview = req(path+"/preview",200,"facilitator",{"csv":csv})["data"]
            assert preview["valid"] is True, (resource, "fixture CSV validation")
            identifier = preview["token"]
            req(path+"/commit",201,"facilitator",{"token":identifier},{"Idempotency-Key":identifier})
            req(path+"/operations/"+identifier,200,"facilitator")
            assert marker in json.dumps(req(resource+"?limit=100",200,"facilitator")), resource

        invoice = req("invoices",201,"facilitator",{
            "student_id":fixture["students"]["learner"], "due_date":"2030-02-15",
            "items":[{"description":"Fictional activity fee","quantity":2,"unit_price":"50.00"}],
            "vat_rate":"0.00", "notes":"Synthetic manual billing workflow",
        })["data"]
        invoice_path = "invoices/" + str(invoice["id"])
        req(invoice_path,503,"outsideAdmin")
        req(invoice_path+"/issue",200,"facilitator",{})
        payment = req("payments",201,"facilitator",{
            "invoice_id":invoice["id"], "payment_date":"2026-12-22", "amount":"35.00",
            "payment_method":"eft", "reference":"SYNTHETIC-RECEIPT-001", "notes":"Fixture receipt",
        })["data"]
        invoice_details = req(invoice_path,200,"facilitator")["data"]
        assert float(invoice_details["balance"]) == 65 and invoice_details["status"] == "partial"
        assert req("payments/"+str(payment["id"]),200,"facilitator")["data"]["payment_number"]
        assert req("reports/core",200,"facilitator")["data"]["counts"]["students"] >= 2
        req("communication/bulk-send",503,"facilitator",{"channel":"sms"})
        req("messaging/send",503,"facilitator",{"channel":"email"})

    def workspace_checks():
        data = fixture["workspaceImprovements"]
        school, outside = fixture["profileSchools"]
        settings = f"settings/school/{school}"
        saved = {"capability_alumni": False, "capability_transport": True, "brand_primary": "#563184"}
        req(settings, 200, "owner", saved, method="PUT")
        result = req(settings, 200, "owner")["data"]
        assert result["capability_alumni"] is False and result["capability_transport"] is True, result
        assert "/dashboard/alumni" not in req("auth/me", 200, "owner")["data"]["navigation"]["pages"]
        req(settings, 403, "outsideAdmin")
        req(settings, 200, "owner", {"capability_alumni": True}, method="PUT")
        assert "/dashboard/alumni" in req("auth/me", 200, "owner")["data"]["navigation"]["pages"]

        autofill = "help/assistant/autofill"
        request = {"resource": "events", "field": "description", "title": "Science day"}
        assert "Science day" in json.dumps(req(autofill, 200, "owner", request))
        req(autofill, 403, "learner", request)
        req(autofill, 422, "owner", dict(request, field="private_note"))

        learner = fixture["students"]["learner"]
        outside_learner = fixture["students"]["outsider"]
        report = f"pdf/report-card/{learner}/1?year=2026"
        assert req(report, 200, "owner").startswith(b"%PDF-")
        assert req(report, 200, "guardian").startswith(b"%PDF-")
        req(report, 404, "outsideAdmin")
        req(f"pdf/report-card/{fixture['students']['peer']}/1", 403, "guardian")
        req(f"pdf/transcript/{learner}", 422, "owner")
        assert req(f"pdf/transcript/{outside_learner}", 200, "outsideAdmin").startswith(b"%PDF-")
        assert req(f"reports/workspace?type=school&school={school}&format=pdf", 200, "owner").startswith(b"%PDF-")

        progress = f"learning/progress/{fixture['subject']}"
        rule = {"failing_below": 63, "attention_below": 70, "minimum_results": 1}
        req(progress, 403, "otherTeacher", rule, method="PUT")
        req(progress, 422, "owner", dict(rule, failing_below=87), method="PUT")
        req(progress, 200, "assignedTeacher", rule, method="PUT")
        actual = req(progress+"?year=2026&term=1", 200, "owner")["data"]
        assert actual["rule"] == rule
        statuses = {row["id"]:row["status"] for row in actual["learners"]}
        assert statuses == {learner:"failing",fixture["students"]["peer"]:"falling_behind"}, statuses
        req(progress, 403, "outsideAdmin")

        class_code = fixture["code"]
        library = "learning/library"
        resource = {"class_code":class_code,"title":"Fixture external reading","resource_url":"https://example.test/course/reading"}
        req(library, 201, "facilitator", resource)
        req(library, 422, "facilitator", dict(resource,resource_url="javascript:alert(1)"))
        req(library, 403, "outsider", dict(resource))
        assert "Fixture external reading" in json.dumps(req(library+"?class_code="+class_code,200,"learner"))

        # This small container checks private delivery. Video decoding is a separate browser scenario.
        container = bytes.fromhex("00000018667479706d703432000000006d70343269736f6d0000000c6d64617400000000")
        clip_fields = {"class_code": class_code, "title": "Synthetic private MP4"}
        upload(library, 201, "facilitator", clip_fields, filename="fixture.mp4", binary=container,
               field="video_file", content_type="video/mp4")
        resources = req(library+"?class_code="+class_code,200,"learner")["data"]["resources"]
        clip = next(item for item in resources if item["title"] == clip_fields["title"])
        route = library+"/"+clip["resource_code"]+"/download"
        assert req(route,200,"learner") == container
        req(route,401)
        req(route,403,"outsider")
        upload(library,422,"facilitator",clip_fields,filename="invalid.mp4",binary=b"Not a video."*3,
               field="video_file",content_type="video/mp4")

        family = "chat/family-participants"
        learner_code = fixture["studentCodes"]["learner"]
        assert req(family+"?learner_id="+learner_code,200,"owner")["data"]
        contacts = {int(row["id"]) for row in req(family, 200, "guardian")["data"]}
        assert data["assignedTeacher"] in contacts and data["otherTeacher"] not in contacts
        req("chat/threads", 403, "guardian", {"participant_ids":[data["otherTeacher"]]})
        export_thread = req("chat/threads", 200, "owner",
                           {"participant_ids":[data["guardian"]],"learner_id":learner_code})["data"]["thread_id"]
        thread = f"chat/threads/{export_thread}"
        req(thread+"/academic-report", 200, "owner", {"learner_id":learner_code,"term":1,"year":2026})
        assert "Academixy academic report" in json.dumps(req(thread+"/messages", 200, "guardian"))
        req(thread+"/messages", 403, "outsideAdmin")
        req(thread+"/academic-report", 403, "owner",
            {"learner_id":fixture["students"]["peer"],"term":1,"year":2026})

        admissions = "admission-conversations/" + data["application"]
        req(admissions+"/messages", 403, "guardian")
        req(admissions+"/participants", 403, "guardian")
        options = req(admissions+"/participants", 200, "owner")["data"]
        assert data["guardian"] in {int(item["id"]) for item in options["applicants"]}
        allocation = {"applicant_user_id":data["guardian"],"assigned_staff_user_id":data["assignedTeacher"],"confirmed":True}
        req(admissions+"/participants", 422, "owner", dict(allocation,applicant_user_id=data["outsideGuardian"]), method="PUT")
        req(admissions+"/participants", 200, "owner", allocation, method="PUT")
        req(admissions+"/participants", 409, "owner", dict(allocation,applicant_user_id=data["otherGuardian"]), method="PUT")
        req(admissions+"/messages", 200, "assignedTeacher", {"message":"Synthetic request for school documents."})
        req(admissions+"/messages", 200, "guardian", {"message":"Synthetic applicant reply."})
        assert len(req(admissions+"/messages", 200, "owner")["data"]) == 2
        assert req("admission-conversations",200,"guardian")["data"][0]["id"] == data["application"]
        req(admissions+"/messages", 403, "otherTeacher")
        req(admissions+"/messages", 403, "outsideAdmin")

    def seed_class_library():
        library = "learning/library"
        class_code = fixture["code"]
        req(library, 201, "facilitator", {"class_code": class_code, "title": "Lesson",
            "video_url": "https://www.youtube.com/watch?v=abcdefghijk"})
        upload(library, 201, "facilitator", {"class_code": class_code, "title": "Worksheet"})

    def governance_workflows():
        prefix = "school-governance"
        password = "fixture-approval-secret"
        req(prefix,401)
        initial = req(prefix,200,"owner")["data"]
        assert initial["owner"] and not initial["completed"]
        assert req("auth/me",200,"secondaryOwner")["data"]["school_access_level"] == "full"
        req(prefix+"/complete",403,"facilitator",{})
        req(prefix+"/complete",422,"owner",{})
        for area in initial["setup_areas"]:
            req(prefix+"/setup-area",200,"owner",{"area":area,"completed":True},method="PUT")
        req(prefix+"/complete",200,"owner",{})
        assert req(prefix,200,"owner")["data"]["completed"]
        assert not req(prefix,200,"secondaryOwner")["data"]["completed"]
        req("attendance",201,"secondaryOwner",{
            "student_id":fixture["students"]["outsider"],"date":"2026-12-04","status":"present"})
        req("attendance",403,"viewOnlyMaster",{
            "student_id":fixture["students"]["outsider"],"date":"2026-12-05","status":"present"})

        # Archive requests need a configured policy. They never grant direct role editing.
        def role_actions():
            return set(req('auth/me',200,'facilitator')['data']['navigation']['actions'])
        assert not role_actions() & {'settings:roles-write','settings:roles-archive'}
        req('role-management/roles',403,'facilitator',{'name':'Unapproved','person_type':'staff','permissions':['tasks.view']})
        field = "roles.archive"
        rule = {"action":field,"minimum_role":"master"}
        req(prefix+"/rule",403,"facilitator",rule,method="PUT")
        req(prefix+"/rule",403,"governanceMaster",rule,method="PUT")
        req(prefix+"/rule",422,"owner",{"action":"unknown","minimum_role":"master"},method="PUT")
        req(prefix+"/delegation",403,"facilitator",{"delegate_code":fixture["governanceAdminCode"],"enabled":True},method="PUT")
        req(prefix+"/delegation",200,"owner",{"delegate_code":fixture["governanceAdminCode"],"enabled":True},method="PUT")
        req(prefix+"/rule",403,"facilitator",dict(rule,minimum_role="admin"),method="PUT")
        req(prefix+"/rule",200,"facilitator",rule,method="PUT")
        req(prefix+"/rule",403,"facilitator",dict(rule,minimum_role=None),method="PUT")
        req(prefix+"/credential",403,"governanceStaleMaster",{"password":password},method="PUT")
        req(prefix+"/credential",422,"governanceMaster",{"password":"short"},method="PUT")
        req(prefix+"/credential",200,"governanceMaster",{"password":password},method="PUT")
        assert "password_hash" not in json.dumps(req(prefix,200,"governanceMaster"))
        role_data = {"name":"Approvals fixture role","person_type":"staff","permissions":["tasks.view"]}
        def new_role(name):
            return req("role-management/roles",201,"owner",dict(role_data,name=name))["data"]["role_code"]
        def archive(code, status, actor="facilitator"):
            return req("role-management/roles/"+code,status,actor,method="DELETE")
        def pending(actor="governanceMaster"):
            return [row for row in req(prefix,200,actor)["data"]["requests"] if row["status"]=="pending"]
        def decision(request, actor="governanceMaster", result=200, value="approved", secret=password):
            return req(prefix+"/decision",result,actor,{"request_code":request["request_code"],"decision":value,"password":secret})
        assert role_actions() & {'settings:roles-write','settings:roles-archive'} == {'settings:roles-archive'}
        code = new_role("Fixture first role")
        req('role-management/roles/'+code,403,'facilitator',dict(role_data,name='Denied edit'),method='PUT')
        archive(code,409)
        archive(code,409)
        role_status = lambda code: next(role["status"] for role in req("role-management/roles",200,"owner")["data"] if role["role_code"]==code)
        assert role_status(code)=="active"
        assert len(pending())==1
        request, = pending()
        assert request["can_decide"] and request["target_label"] == "Fixture first role"
        assert not pending("outsider")
        decision(request,"facilitator",403)
        decision(request,"secondaryOwner",404)
        decision(request,result=403,secret="wrong")
        decision(request)
        decision(request,result=404)
        alternate = new_role("Fixture second role")
        archive(alternate,409)
        archive(code,200)
        assert role_status(code)=="archived"
        assert role_status(alternate)=="active"
        assert any(row["status"]=="used" for row in req(prefix,200,"facilitator")["data"]["requests"])
        second, = pending()
        decision(second,value="declined")
        assert role_status(alternate)=="active"
        archive(alternate,409)
        third, = pending()
        decision(third)
        req(prefix+"/rule",200,"owner",dict(rule,minimum_role="owner"),method="PUT")
        archive(alternate,409)
        archive(alternate,200,"owner")
        req(prefix+"/delegation",200,"owner",{"delegate_code":fixture["governanceAdminCode"],"enabled":False},method="PUT")
        req(prefix+"/rule",403,"facilitator",rule,method="PUT")

        req(prefix+"/rule",200,"owner",{"action":"attendance.delete","minimum_role":"master"},method="PUT")
        attendance = req("attendance",201,"facilitator",{
            "student_id":fixture["students"]["learner"],"date":"2026-12-04","status":"present"})["data"]["id"]
        path = "attendance/"+str(attendance)
        def recorded_ids():
            return {str(r["id"]) for r in req("attendance?date=2026-12-04",200,"owner")["data"]}
        before_delete=recorded_ids()
        assert str(attendance) in before_delete
        req(path,409,"facilitator",method="DELETE")
        assert recorded_ids()==before_delete
        req(path,200,"facilitator")
        attendance_request, = pending()
        decision(attendance_request)
        req(path,200,"facilitator",method="DELETE")
        # The school boundary guard hides missing and foreign records alike.
        req(path,403,"owner")
        assert recorded_ids()==before_delete-{str(attendance)}

        # The browser tests the independent password rule. The API-only
        # rehearsal additionally activates the hosted school-wide policy.
        if governance_api_only and not governance_browser:
            settings = "governance/onboarding"
            requests = "governance/deletion-requests"
            req(settings,403,"facilitator",{},method="PUT")
            req(settings,200,"owner",{"deletion_approver_role":"owner","role_permissions":{"admin":{"operations":False}}},method="PUT")
            req("attendance",403,"facilitator")
            learner_path='students/'+str(fixture['students']['learner'])
            req(learner_path,403,'facilitator',{'status':'inactive'},method='PUT')
            assert req(learner_path,200,'owner')['data']['status']=='active'
            req(settings,200,"owner",{"role_permissions":{"admin":{"operations":True}}},method="PUT")
            req("attendance",200,"facilitator")
            for outcome in ["reject","approve"]:
                code = new_role("Legacy approval "+outcome)
                archive(code,409)
                assert role_status(code)=="active"
                row, = [x for x in req(requests,200,"owner")["data"]["requests"] if x["resource_path"].endswith("/"+code)]
                assert row["can_decide"] and row["status"]=="pending"
                route = requests+"/"+row["id"]+"/"+outcome
                req(route,403,"secondaryOwner",{})
                req(route,403,"facilitator",{})
                req(route,200,"owner",{"reason":"Synthetic approval review"})
                if outcome=="approve":
                    req("role-management/roles/"+code,200,"owner",headers={"X-Deletion-Approval-ID":row["id"]},method="DELETE")
                    assert role_status(code)=="archived"
                    assert any(x["id"]==row["id"] and x["status"]=="executed" for x in req(requests,200,"owner")["data"]["requests"])
                else:
                    assert role_status(code)=="active"

    if browser_setup_only:
        seed_class_library()
        if fixture["announcementTargeting"]:
            req("school-announcements", 201, "outsideAdmin", {
                "notice_code":"6"*32, "title":"Other school update", "details":"Fictional second-school notice",
                "audience":"school",
            })
        return count
    if workspace_improvements:
        workspace_checks()
        return count
    if sample_workflows_only:
        sample_workflows()
        return count
    if fixture.get("sampleAuditVersion"):
        audit_and_assistant()
    if guardian_requests_only:
        guardian_requests()
        return count

    if owner_workflows_only:
        owner_workflows()
        return count

    # Approval password setup requires a central sign-in less than five minutes old.
    # Run it while the fixture proof is fresh, before the scheduled notice wait.
    if fixture["governance"]:
        governance_workflows()
    if governance_api_only:
        return count

    prefix = "learning/classrooms"
    code = fixture["code"]
    req(prefix, 401)
    req(prefix, 503, "outsider")
    req(prefix, 403, "learner", {"class_code": code, "title": "Denied", "minutes": 10})
    room = req(prefix, 201, "facilitator", {"class_code": code, "title": "Fixture Live", "minutes": 10})["data"]["room"]
    path = prefix + "/" + room
    teacher = claims(req(path + "/join", 200, "facilitator", {})["data"]["token"])
    learner = claims(req(path + "/join", 200, "learner", {})["data"]["token"])
    assert teacher["context"]["user"]["moderator"] == "true"
    assert learner["context"]["user"]["moderator"] == "false" and "admin" not in learner
    assert learner["room"] == room and learner["context"]["room"]["regex"] is False
    assert 0 < learner["exp"] - int(time.time()) <= 120
    assert not any(learner["context"]["features"].values())
    user = learner["context"]["user"]["id"]
    req(path + "/roster", 403, "learner")
    req(path + "/remove", 403, "learner", {"participant": user})
    req(path + "/remove", 404, "facilitator", {"participant": teacher["context"]["user"]["id"]})

    def event(kind, stamp, outcome=200, signature_fields="v1={valid}", age=0):
        data = json.dumps({"appId": APP, "fqn": APP+"/"+room, "eventType": kind, "timestamp": stamp,
                           "data": {"id": user, "participantId": "endpoint123"}}).encode()
        date = str(int(time.time())-age)
        signature = base64.b64encode(hmac.digest(webhook_key.encode(), date.encode() + b"." + data, "sha256")).decode()
        req("learning/jaas-events", outcome, body=data, headers={
            "Content-Type": "application/json", "X-Jaas-Signature": "t=" + date + "," + signature_fields.format(valid=signature, date=date),
        })
    stamp = int(time.time()*1000)
    event("PARTICIPANT_JOINED", stamp, 401, "v1=tampered")
    event("PARTICIPANT_JOINED", stamp, 401, "v0={valid}")
    event("PARTICIPANT_JOINED", stamp, 401, "v1={valid},t={date}")
    event("PARTICIPANT_JOINED", stamp, 401, age=301)
    event("PARTICIPANT_JOINED", stamp, signature_fields="v1=other,v0=ignored, v1={valid}")
    connected = req(path + "/roster", 200, "facilitator")["data"]
    assert any(row["provider_user"] == user and row["connected"] for row in connected)
    removal = req(path + "/remove", 202, "facilitator", {"participant": user})["data"]
    assert removal["blocked"] and not removal["provider_ban_accepted"] and not removal["connected_kick_commands_accepted"]
    req(path + "/join", 403, "learner", {})
    req(path + "/remove", 202, "facilitator", {"participant": user})
    assert req(path + "/join", 200, "peer", {})["data"]["room"] == room
    event("PARTICIPANT_LEFT", stamp+1)
    event("PARTICIPANT_JOINED", stamp)
    roster = req(path + "/roster", 200, "facilitator")["data"]
    assert any(row["provider_user"] == user and not row["connected"] and row["blocked_at"] for row in roster)
    other = req(prefix, 201, "facilitator", {"class_code": code, "title": "Next class", "minutes": 10})["data"]["room"]
    other_ticket = claims(req(prefix+"/"+other+"/join", 200, "learner", {})["data"]["token"])
    assert other_ticket["context"]["user"]["id"] != user

    library = "learning/library"
    req("learning/assessment-draft", 422, "facilitator", {"class_code": code, "grade": 6, "kind": "exam", "topic": "unknown"})
    req("learning/assessment-draft", 503, "facilitator", {"class_code": code, "grade": 6, "kind": "exam", "topic": "fractions"})
    req(library, 403, "learner", {"class_code": code, "title": "Denied", "video_url": "https://youtu.be/abcdefghijk"})
    req(library, 422, "facilitator", {"class_code": code, "title": "Wrong host", "video_url": "https://www.youtube.com.invalid/watch?v=abcdefghijk"})
    upload(library, 422, "facilitator", {"class_code": code, "title": "Invalid"}, binary=b"not a PDF")
    seed_class_library()
    entries = req(library+"?class_code="+code, 200, "learner")["data"]["resources"]
    assert len(entries) == 2
    file = next(row for row in entries if row["file_name"])
    download = library + "/" + file["resource_code"] + "/download"
    assert req(download, 200, "learner").startswith(b"%PDF-")
    req(download, 403, "outsider")

    assignment = req("assignments", 200, "facilitator", {
        "title": "Synthetic assignment", "class_id": fixture["class"], "subject_id": fixture["subject"],
        "teacher_id": fixture["teacher"], "due_date": "2030-01-01", "total_marks": 20,
        "rubric": "Award five marks for explanation.", "status": "published",
    })["data"]["assignment_code"]
    assignment = "assignments/" + assignment
    assert req(assignment, 200, "learner")["data"]["rubric"] == "Award five marks for explanation."
    upload(assignment+"/submit", 200, "learner", {"student_id": fixture["students"]["learner"]})
    submissions = req(assignment, 200, "facilitator")["data"]["submissions"]
    assert len(submissions) == 1 and submissions[0]["has_document"]
    entry = submissions[0]["id"]
    doc = assignment + "/submission-document/" + str(entry)
    assert req(doc, 200, "learner").startswith(b"%PDF-")
    assert req(doc, 200, "facilitator").startswith(b"%PDF-")
    req(doc, 403, "peer")
    req(doc, 403, "outsider")
    req("assignments/submissions/"+str(entry)+"/grade", 200, "facilitator", {"marks_obtained": 16,"feedback": "Good explanation"})
    marked = req(assignment, 200, "learner")["data"]["submissions"][0]
    assert marked["marks_obtained"] is None and marked["feedback"] is None and "pending_review" not in marked
    if "assignedTeacher" in fixture["tokens"]:
        route="assignments/submissions/"+str(entry)+"/grade"
        revision=req(assignment,200,"assignedTeacher")["data"]["submissions"][0]["pending_review"]
        req(route,403,"facilitator",{"release":revision})
        req(route,409,"assignedTeacher",{"release":"outdated"})
        req(route,200,"assignedTeacher",{"release":revision})
        marked = req(assignment, 200, "learner")["data"]["submissions"][0]
        assert float(marked["marks_obtained"]) == 16 and marked["feedback"] == "Good explanation"
    req(assignment+"/submit", 200, "peer", {"student_id": fixture["students"]["peer"], "submission_text": "A second answer."})
    if fixture["schoolNotices"]:
        notice = {"notice_code": "1" * 32, "title": "Museum trip", "details": "Meet at school.",
                  "class_code": fixture["code"], "reply_by": "2099-10-10", "event_date": "2099-10-15"}
        uri = "school-notices"
        detail = uri + "/" + notice["notice_code"]
        req(uri, 401)
        req(uri, 403, "learner")
        req(uri, 403, "guardian", notice)
        req(uri, 403, "otherTeacher", notice)
        req(uri, 422, "assignedTeacher", dict(notice, reply_by="2099-11-01"))
        assert [row["class_code"] for row in req(uri, 200, "assignedTeacher")["data"]["classes"]] == [fixture["code"]]
        req(uri, 201, "assignedTeacher", notice)
        req(uri, 200, "assignedTeacher", notice)
        req(uri, 409, "assignedTeacher", dict(notice, title="Changed notice"))
        assert len(req(uri, 200, "guardian")["data"]["notices"]) == 1
        assert not req(uri, 200, "unlinked")["data"]["notices"]
        assert not req(uri, 200, "outsideAdmin")["data"]["notices"]
        req(detail+"/roster", 403, "outsideAdmin")
        req(detail+"/roster", 403, "guardian")
        req(detail+"/roster", 403, "otherTeacher")
        roster = req(detail+"/roster", 200, "assignedTeacher")["data"]
        assert len(roster) == 2 and all(row["decision"] is None for row in roster)
        assert {row["student_code"]: int(row["has_linked_guardian"]) for row in roster} == {
            fixture["studentCodes"]["learner"]: 1, fixture["studentCodes"]["peer"]: 0,
        }
        reply = {"student_code": fixture["studentCodes"]["learner"], "decision": "approved"}
        req(detail+"/respond", 403, "unlinked", reply)
        req(detail+"/respond", 403, "guardian", dict(reply, student_code=fixture["studentCodes"]["peer"]))
        req(detail+"/respond", 200, "guardian", reply)
        req(detail+"/respond", 200, "guardian", reply)
        req(detail+"/respond", 409, "guardian", dict(reply, decision="declined"))
        roster = req(detail+"/roster", 200, "facilitator")["data"]
        assert sorted(row["decision"] or "pending" for row in roster) == ["approved", "pending"]
        correction = dict(reply, decision="declined", revision=0, reason="Guardian requested a correction")
        cancel = {"reason": "Venue closed"}
        reason_path = detail+"/history?student_code="+reply["student_code"]
        req(detail+"/correct", 403, "assignedTeacher", correction)
        req(detail+"/correct", 403, "outsideAdmin", correction)
        req(detail+"/correct", 422, "facilitator", dict(correction, reason=" "))
        req(detail+"/correct", 409, "facilitator", dict(correction, student_code=fixture["studentCodes"]["peer"]))
        first = req(detail+"/correct", 200, "facilitator", correction)["data"]["revision"]
        req(detail+"/correct", 409, "facilitator", correction)
        req(detail+"/respond", 409, "guardian", reply)
        assert req(uri, 200, "guardian")["data"]["notices"][0]["decision"] == "declined"
        req(reason_path, 403, "guardian")
        req(reason_path, 403, "assignedTeacher")
        req(reason_path, 403, "outsideAdmin")
        history = req(reason_path, 200, "facilitator")["data"]
        assert history["original_decision"] == "approved" and history["responded_at"]
        assert len(history["corrections"]) == 1
        entry = history["corrections"][0]
        assert (entry["previous_decision"], entry["decision"], entry["reason"]) == ("approved", "declined", correction["reason"])
        assert entry["actor_name"] and entry["corrected_at"]
        req(detail+"/correct", 200, "facilitator", dict(correction, decision="approved", revision=first))
        history = req(reason_path, 200, "facilitator")["data"]
        assert history["original_decision"] == "approved" and len(history["corrections"]) == 2
        req(detail+"/cancel", 403, "guardian", cancel)
        req(detail+"/cancel", 403, "outsideAdmin", cancel)
        req(detail+"/cancel", 422, "assignedTeacher", {"reason": ""})
        req(detail+"/cancel", 200, "assignedTeacher", cancel)
        req(detail+"/cancel", 200, "assignedTeacher", cancel)
        req(detail+"/cancel", 409, "assignedTeacher", {"reason": "Different reason"})
        req(detail+"/correct", 409, "facilitator", correction)
        cancelled = req(uri, 200, "guardian")["data"]["notices"][0]
        assert cancelled["cancelled_at"] and cancelled["cancellation_reason"] == cancel["reason"]
        assert "reason" not in cancelled and "corrections" not in cancelled
        req(detail+"/respond", 409, "guardian", reply)
        assert len(req(reason_path, 200, "facilitator")["data"]["corrections"]) == 2

        pending = dict(notice, notice_code="2" * 32, title="Cancelled before replies")
        req(uri, 201, "assignedTeacher", pending)
        pending_path = uri+"/"+pending["notice_code"]
        req(pending_path+"/cancel", 200, "facilitator", cancel)
        req(pending_path+"/respond", 409, "guardian", reply)
        pending_roster = req(pending_path+"/roster", 200, "facilitator")["data"]
        assert all(row["decision"] is None and int(row["revision"]) == 0 for row in pending_roster)
    if fixture["announcementTargeting"]:
        endpoint = "school-announcements"
        def payload(code, title, audience, **target):
            return dict(notice_code=code*32, title=title, details="Synthetic notice", audience=audience, **target)
        grade = payload("3", "Grade 6 update", "grade", grade="Grade 6")
        group = payload("4", "Robotics update", "group", group_id=fixture["announcementGroups"]["local"])
        school = payload("5", "School update", "school")
        foreign = payload("6", "Other school update", "school")
        req(endpoint, 401)
        req(endpoint, 403, "assignedTeacher", grade)
        req(endpoint, 403, "learner", school)
        req(endpoint, 422, "facilitator", dict(school, grade="Grade 6"))
        req(endpoint, 404, "facilitator", dict(grade, grade="Grade 99"))
        req(endpoint, 404, "facilitator", dict(group, group_id=fixture["announcementGroups"]["outside"]))
        for post in [grade,group,school]:
            req(endpoint, 201, "facilitator", post)
        req(endpoint, 200, "facilitator", group)
        req(endpoint, 409, "facilitator", dict(group, title="Changed title"))
        req(endpoint, 201, "outsideAdmin", foreign)
        options = req(endpoint, 200, "facilitator")["data"]
        assert options["grades"] == ["Grade 6","Grade 7"]
        assert [int(row["id"]) for row in options["groups"]] == [fixture["announcementGroups"]["local"]]
        for role, titles in {
            "learner": ["Grade 6 update","School update"],
            "guardian": ["Grade 6 update","School update"],
            "groupLearner": ["Robotics update","School update"],
            "groupGuardian": ["Robotics update","School update"],
            "peer": ["School update"],
            "unlinked": ["School update"],
            "assignedTeacher": ["School update"],
            "outsider": ["Other school update"],
        }.items():
            data = req(endpoint, 200, role)["data"]
            assert sorted(row["title"] for row in data["notices"]) == sorted(titles), role
            assert not data["can_publish"] and "groups" not in data and "grades" not in data
        def notice(code, role):
            return next((row for row in req(endpoint, 200, role)["data"]["notices"]
                         if row["notice_code"] == code), None)

        from datetime import datetime, timedelta, timezone
        def utc_after(seconds):
            return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).strftime("%Y-%m-%dT%H:%M:%SZ")

        pdf = b"%PDF-1.4\n%%EOF\n"
        targets = [
            (payload("7", "Grade private PDF", "grade", grade="Grade 6"), ["learner", "guardian"], ["groupLearner", "groupGuardian", "facilitator", "outsider"]),
            (payload("8", "Group private PDF", "group", group_id=fixture["announcementGroups"]["local"]), ["groupLearner", "groupGuardian"], ["learner", "guardian", "facilitator", "outsider"]),
            (payload("9", "Whole school PDF", "school"), ["assignedTeacher", "unlinked"], ["outsider"]),
        ]
        for post, intended, excluded in targets:
            fields = {"announcement": json.dumps(post)}
            upload(endpoint, 201, "facilitator", fields)
            upload(endpoint, 200, "facilitator", fields)
            upload(endpoint, 409, "facilitator", fields, binary=pdf.replace(b"%PDF-1.4", b"%PDF-1.5", 1))
            path = endpoint+"/"+post["notice_code"]
            req(path+"/attachment", 401)
            req(path+"/acknowledge", 401, body={})
            for actor in excluded:
                req(path+"/attachment", 403, actor)
                req(path+"/acknowledge", 403, actor, {})
            for actor in intended:
                assert req(path+"/attachment", 200, actor) == pdf
                stamp = req(path+"/acknowledge", 200, actor, {})["data"]["acknowledged_at"]
                assert stamp and req(path+"/acknowledge", 200, actor, {})["data"]["acknowledged_at"] == stamp
                assert notice(post["notice_code"], actor)["acknowledged_at"] == stamp
            assert notice(post["notice_code"], "facilitator")["acknowledgement_count"] == len(intended)

        report_path = endpoint+"/"+("7"*32)+"/acknowledgements"
        req(report_path, 401)
        req(report_path, 403, "guardian")
        req(report_path, 403, "outsideAdmin")
        report = req(report_path, 200, "facilitator")["data"]
        assert {row["first_name"] for row in report["recipients"]} == {"First Learner", "Fixture Guardian"}
        assert all(row["acknowledged_at"] and "email" not in row for row in report["recipients"])
        assert report["has_more"] is False
        assert req(report_path+"?page=2", 200, "facilitator")["data"]["recipients"] == []
        req(report_path+"?page=0", 422, "facilitator")

        upload(endpoint, 422, "facilitator", {"announcement": json.dumps(payload("a", "Bad PDF", "school"))}, binary=b"not a PDF")
        upload(endpoint, 422, "facilitator", {"announcement": json.dumps(payload("a", "Oversized PDF", "school"))}, binary=pdf + b"x"*(2*1024*1024))
        assert notice("a"*32, "facilitator") is None
        req(endpoint, 422, "facilitator", dict(payload("a", "Past date", "school"), scheduled_at=utc_after(-600)))
        req(endpoint, 422, "facilitator", dict(payload("a", "Invalid date", "school"), scheduled_at="2026-02-31T20:10:00Z"))

        scheduled = dict(payload("b", "Scheduled grade PDF", "grade", grade="Grade 6"), scheduled_at=utc_after(60))
        fields = {"announcement": json.dumps(scheduled)}
        upload(endpoint, 201, "facilitator", fields)
        path = endpoint+"/"+scheduled["notice_code"]
        assert not notice(scheduled["notice_code"], "facilitator")["released"]
        req(path+"/acknowledgements", 403, "facilitator")
        assert notice(scheduled["notice_code"], "guardian") is None
        req(path+"/attachment", 403, "guardian")
        req(path+"/acknowledge", 403, "guardian", {})
        time.sleep(max(0, datetime.fromisoformat(scheduled["scheduled_at"]).timestamp()-time.time()+0.3))
        assert notice(scheduled["notice_code"], "guardian")["released"]
        assert notice(scheduled["notice_code"], "groupGuardian") is None
        req(path+"/attachment", 403, "groupGuardian")
        req(path+"/acknowledge", 403, "groupGuardian", {})
        assert req(path+"/attachment", 200, "guardian") == pdf
        req(path+"/acknowledge", 200, "guardian", {})
        upload(endpoint, 200, "facilitator", fields)
    if fixture["guardianRequests"]:
        guardian_requests()
    if fixture.get("sampleDriver"):
        sample_workflows()
    owner_workflows()
    return count

def check_test_role_classroom(base, fixture, set_role_writes):
    import base64
    import re

    count = 0
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    tokens = fixture["tokens"]
    navigation = "/dashboard/classroom"
    rooms = "learning/classrooms"
    library = "learning/library"

    def req(path, expected, token=None, method="GET", body=None):
        nonlocal count
        check_headroom()
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        request = urllib.request.Request(base + "/api/" + path, method=method, headers=headers,
            data=None if body is None else json.dumps(body).encode())
        try:
            response = opener.open(request, timeout=8)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            payload = json.load(response)
            assert response.status == expected, (path, method, response.status, expected, payload.get("message"))
        count += 1
        return payload.get("data")

    def claims(token):
        payload = token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))

    def start_role(role):
        return req("auth/test-role", 200, tokens["owner"], "POST", {"role":role})["token"]

    def pages(token):
        return req("auth/me", 200, token)["navigation"]["pages"]

    set_role_writes(False)
    preview = start_role("teacher")
    assert navigation not in pages(preview)
    req(rooms, 403, preview)

    set_role_writes(True)
    teacher, learner, parent = map(start_role, ("teacher","student","parent"))
    assert navigation in pages(teacher) and navigation in pages(learner) and navigation not in pages(parent)
    assert "/communications/library" not in pages(teacher)
    for token, manages in ((teacher,True),(learner,False)):
        data = req(library, 200, token)
        assert data["test_lessons"] and data["resources"] == [] and data["drafts"] is False
        assert len(data["classes"]) == 1
        assert data["classes"][0]["class_code"] == fixture["code"] and data["classes"][0]["can_manage"] is manages
    req(library + "?class_code=YZ00123456789", 403, teacher)
    req(library, 403, teacher, "POST", {})
    req("learning/assessment-draft", 403, teacher, "POST", {})
    req(rooms, 403, parent)
    req(rooms, 401)
    req(rooms, 503, tokens["outsider"])
    lesson = {"class_code":fixture["code"], "title":"Private synthetic classroom", "minutes":45}
    req(rooms, 403, learner, "POST", lesson)
    normal = req(rooms, 201, tokens["assignedTeacher"], "POST", lesson)["room"]
    test = req(rooms, 201, teacher, "POST", lesson)["room"]
    assert re.fullmatch(r"acx-[a-f0-9]{32}", normal) and re.fullmatch(r"acq-[a-f0-9]{32}", test)
    assert [room["room"] for room in req(rooms, 200, learner)["rooms"]] == [test]
    assert [room["room"] for room in req(rooms, 200, tokens["peer"])["rooms"]] == [normal]
    req(f"{rooms}/{normal}/join", 403, learner, "POST", {})
    req(f"{rooms}/{test}/join", 403, tokens["peer"], "POST", {})
    req(f"{rooms}/{test}/roster", 403, learner)
    for token, moderator in ((teacher,True),(learner,False)):
        ticket = req(f"{rooms}/{test}/join", 200, token, "POST", {})
        assert ticket["room"] == test and ticket["moderator"] is moderator
        jwt = claims(ticket["token"])
        assert jwt["room"] == test and jwt["exp"] <= claims(token)["school_role_test"]["expiry"]
    roster = req(f"{rooms}/{test}/roster", 200, teacher)
    assert len(roster) == 1
    req(f"{rooms}/{test}/remove", 202, teacher, "POST", {"participant":roster[0]["provider_user"]})
    req(f"{rooms}/{test}/join", 403, learner, "POST", {})
    return count


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--fixture-opcache", action="store_true", help="Cache PHP bytecode only for the lifetime of this isolated server")
    cli.add_argument("--browser-build", type=Path)
    cli.add_argument("--academic-workspace", action="store_true", help="Exercise course/module workspace, assessments and branding in the loopback fixture")
    cli.add_argument("--verify-branding", action="store_true", help="Verify the hosted branding overlay in a disposable school")
    cli.add_argument("--verify-school-brand-switch", action="store_true", help="Verify palette isolation on school switch and course terminology")
    cli.add_argument("--verify-lesson-exit", action="store_true", help="Check live lesson exit in both Test Role browser contexts")
    cli.add_argument("--test-role-classroom", action="store_true", help="Verify the isolated test teacher and learner live lessons")
    cli.add_argument("--defender-materials",action="store_true",help="Real Defender on Windows with disposable semester and file fixtures")
    cli.add_argument("--synthetic-module-scan",action="store_true",help="Replace clamd only in the disposable test copy with an exact synthetic-file allowlist")
    cli.add_argument("--api-overlay", type=Path, help="Overlay exact release PHP files in the disposable fixture")
    cli.add_argument("--owner-actions-browser", action="store_true", help="Run the owner role exit and write workflow only")
    cli.add_argument("--reply-modes-browser", action="store_true", help="Run the communications browser checks independently of Owner preview")
    cli.add_argument("--announcements-browser", action="store_true", help="Run targeted announcements and owner workflows in Chrome")
    cli.add_argument("--live-class-browser", action="store_true", help="Exercise live-lesson audio and video entry in isolated Chrome")
    cli.add_argument("--browser-only", action="store_true", help="Run only the supplied browser scenarios on a fresh synthetic fixture")
    cli.add_argument("--school-ai-sandbox",action="store_true",help="Use only the local structured marking stub")
    cli.add_argument("--school-credit-sandbox",action="store_true",help="Exercise the isolated fictional institutional ledger")
    cli.add_argument("--school-sms-preview", action="store_true", help="Exercise the disabled school SMS integration in the disposable fixture")
    cli.add_argument("--write-test-roles", action="store_true", help="Exercise normal Test Role actions in the disposable school")
    cli.add_argument("--navigation", action="store_true", help="Run the workspace access profile in isolation")
    cli.add_argument("--navigation-transitions-only", action="store_true", help="Repeat only browser permission transitions")
    cli.add_argument("--navigation-test-roles-only", action="store_true", help="Repeat only Test Role browser checks")
    cli.add_argument("--navigation-profiles-only", action="store_true", help="Skip repeated entry API probes when iterating on the browser suite")
    cli.add_argument("--guardian-requests-browser", action="store_true", help="Run only the guardian request scenarios")
    cli.add_argument("--governance-api-only", action="store_true", help="Verify approval workflows with a fresh synthetic central sign-in")
    cli.add_argument("--governance-browser", action="store_true", help="Run the owner and approvals browser workflow")
    cli.add_argument("--owner-workflows-browser", action="store_true", help="Run only the owner profile and test-role scenarios in Chrome")
    cli.add_argument("--assignment-browser", action="store_true", help="Also test the assignment review UI in the supplied build")
    cli.add_argument("--role-findings", action="store_true", help="Exercise the reported school Test Role regressions")
    cli.add_argument("--role-homes-browser", action="store_true", help="Check menus, role home entry and bookmarked paths in Chrome")
    cli.add_argument("--owner-workspace-browser", action="store_true", help="Run the focused Owner school entry and return regression")
    cli.add_argument("--sample-workflows-only", action="store_true", help="Run only the additional synthetic core workflows")
    cli.add_argument("--workspace-improvements", action="store_true", help="Verify the school settings, autofill, reports, family chat, progress, and admissions changes")
    cli.add_argument("--comprehensive-samples", action="store_true", help="Create and verify additional synthetic records through the core workflow APIs")
    cli.add_argument("--portable-db", type=Path, help="Use the installed MariaDB bin directory with a fresh loopback data directory")
    cli.add_argument("--prior-ledger", type=Path, help="Rehearse a verified non-prefix migration set on a fresh local database")
    cli.add_argument("--manifest", type=Path, help="Rehearse a specific canonical manifest on the disposable database")
    cli.add_argument("--jibri-pilot-config", type=Path, help="Use the private loopback Jitsi fixture .env and exercise automatic publication")
    cli.add_argument("--jibri-synthetic-media", action="store_true", help="Exercise the Jibri finalization contract with a supplied synthetic media fixture")
    cli.add_argument("--school-portal-foundation",type=Path,help="Test only the pinned SMS Portal school metadata contracts against a separate SQLite fixture")
    cli.add_argument("--school-onboarding-only",action="store_true",help="Walk a synthetic small high school through setup, policy review and teaching")
    cli.add_argument("--school-pilot-only",action="store_true",help="Exercise school selection, rollback and return using synthetic data")
    cli.add_argument("--directory-only",action="store_true",help="Limit school operations to synthetic contacts, joining and profile holds")
    cli.add_argument("--school-operations",action="store_true",help="Check the organisation, tasks and school communications in isolation")
    cli.add_argument("--school-day-browser",action="store_true",help="Exercise the staff and family handoffs in separate isolated Chrome sessions")
    options = cli.parse_args()
    if options.school_day_browser and (not options.school_operations or not options.browser_build or options.browser_only
            or options.directory_only or options.school_onboarding_only or options.school_pilot_only or options.school_portal_foundation
            or options.jibri_pilot_config or options.role_findings or options.navigation):
        cli.error("--school-day-browser requires --school-operations --browser-build without a separate focus scenario")
    if options.school_onboarding_only and (not options.school_operations or options.browser_build or options.directory_only or options.school_pilot_only or options.school_portal_foundation):
        cli.error("Use --school-onboarding-only with --school-operations on its own")
    if options.verify_school_brand_switch:
        options.verify_branding = True
    if options.owner_workspace_browser or options.role_homes_browser:
        if not options.browser_build:
            cli.error("Focused role browser checks require --browser-build")
        options.role_findings = True
    if options.jibri_pilot_config and not options.test_role_classroom:
        cli.error("--jibri-pilot-config requires --test-role-classroom")
    if options.jibri_synthetic_media and not options.jibri_pilot_config:
        cli.error("--jibri-synthetic-media requires --jibri-pilot-config")
    if options.owner_actions_browser:
        options.owner_workflows_browser = True
    if options.reply_modes_browser:
        if not options.browser_only or not options.browser_build:
            cli.error("--reply-modes-browser requires --browser-only and --browser-build")
        options.announcements_browser = True
    if options.browser_only and (not options.browser_build or options.navigation or options.role_findings):
        cli.error("--browser-only needs --browser-build and a learning browser scenario")
    if options.sample_workflows_only:
        options.comprehensive_samples = True
    if options.defender_materials:
        if os.name!="nt" or options.synthetic_module_scan or options.api_overlay or options.browser_build or options.jibri_pilot_config:
            cli.error("Use only the standalone Windows fixture with Defender")
        options.role_findings=True
    if options.write_test_roles or options.role_findings:
        options.navigation = True
    check_headroom()
    password = secrets.token_hex(24)
    webhook_key = secrets.token_hex(32)
    name = "academixy-learning-" + secrets.token_hex(6)
    env = {key:value for key,value in os.environ.items() if key.upper() in {
        "PATH","SYSTEMROOT","WINDIR","TEMP","TMP","COMSPEC","PATHEXT","USERPROFILE","LOCALAPPDATA","APPDATA","OPENSSL_CONF",
        "PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMW6432", "ACADEMIXY_JIBRI_CDP", "ACADEMIXY_MOBILE_REVIEW","CAMPUS_FOUR","OVERVIEW_PROOF",
    }}
    with tempfile.TemporaryDirectory(prefix="academixy-learning-") as temp:
        work = Path(temp)/"site"
        work.mkdir()
        if options.school_operations:
            # Pin the assertions and synthetic providers alongside this specific API snapshot.
            checks_dir = Path(temp)/"checks"
            checks_dir.mkdir()
            browser_contract=(ROOT/'scripts/local/school-operations-browser.cjs').read_bytes()
            if options.school_day_browser:
                handoffs=(ROOT/'scripts/local/school-day-browser.cjs').read_bytes()
            for script in (ROOT/"scripts/local").glob("school_*_test.py"):
                shutil.copyfile(script, checks_dir/script.name)
            shutil.copyfile(ROOT/"scripts/local/school-portal-foundation.php",checks_dir/"school-portal-foundation.php")
            sys.path.insert(0,str(checks_dir))
        shutil.copytree(ROOT/"api", work/"api", ignore=shutil.ignore_patterns(".env*", "environment.path", "staging.required", "uploads", "logs", "storage", "backups"))
        if options.api_overlay:
            overlay = options.api_overlay.resolve(strict=True) / "api"
            for source in overlay.rglob("*.php"):
                target = work / "api" / source.relative_to(overlay)
                if not target.parent.is_dir():
                    raise RuntimeError(f"Unexpected release overlay: {source.relative_to(overlay)}")
                shutil.copyfile(source, target)
        if options.school_ai_sandbox:
            assert options.school_operations and not options.api_overlay and not options.portable_db
            shutil.copyfile(ROOT/"scripts/local/school-ai-fixture.php",work/"api/services/LufunoGeminiClient.php")
            print("Synthetic AI provider, no network",flush=True)
        if options.school_portal_foundation:
            assert options.school_operations and not any([options.school_credit_sandbox,options.directory_only,options.api_overlay,
                                                         options.portable_db,options.school_ai_sandbox,options.school_pilot_only,options.synthetic_module_scan])
            from school_portal_test import install_portal_fixture
            install_portal_fixture(work,options.school_portal_foundation)
        if options.school_credit_sandbox:
            assert options.school_operations and not options.api_overlay and not options.portable_db
            target=work/"api/services/SchoolCreditGateway.php"
            shutil.copy(ROOT/"scripts/local/school-credit-fixture.php",target.parent/"FictionalCreditPortal.php")
            controller=work/"api/controllers/SchoolOperationsController.php"
            source=controller.read_text(encoding="utf-8")
            anchor="$result=match ($method.' '.$path) {"
            assert source.count(anchor)==1
            source=source.replace(anchor,"require_once __DIR__.'/../services/FictionalCreditPortal.php'; SchoolCreditSource::register(new FictionalCreditPortal()); "+anchor+
                "'POST simulation'=>FictionalSchoolDelivery::attempt($o,$data),")
            controller.write_text(source,encoding="utf-8")
            print("Separate synthetic SMS Portal ledger and delivery simulation. External access disabled.",flush=True)
        if options.synthetic_module_scan:
            assert (options.role_findings or options.school_operations) and not options.api_overlay
            from role_findings_test import material_samples
            import hashlib
            digests = [hashlib.sha256(sample).hexdigest() for sample in material_samples().values()]
            if options.school_operations:
                from school_operations_test import textbook
                digests.append(hashlib.sha256(textbook()).hexdigest())
            (work/"api/services/ModuleScanner.php").write_text(
                "<?php final class ModuleScanner { public static function verify(string $path): void { if (!in_array(hash_file('sha256',$path),"
                + json.dumps(digests) + ",true)) throw new DomainException('Unexpected sample',422); }}")
            print("Synthetic scanner with exact sample hashes only", flush=True)
        shutil.copytree(ROOT/"public/academixy-art",work/"academixy-art")
        (work / "branding").mkdir()
        shutil.copy(ROOT / "public/branding/academixy-icon-32.png", work / "branding")
        if options.manifest:
            shutil.copyfile(options.manifest, work/"api"/"database"/"canonical-manifest.json")
        (work/"scripts"/"local").mkdir(parents=True)
        shutil.copy(ROOT/"scripts"/"local"/"learning-test-fixture.php", work/"scripts"/"local")
        if options.jibri_pilot_config:
            shutil.copy(ROOT/"scripts"/"local"/"publish-jibri-recordings.php", work/"scripts"/"local")
        router = "api/router.php"
        if options.browser_build:
            shutil.copytree(options.browser_build.resolve(strict=True), work/"front")
            router = "learning-browser-router.php"
            (work/router).write_text("""<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/api' || str_starts_with($path,'/api/')) { require __DIR__.'/api/router.php'; exit; }
$root = realpath(__DIR__.'/front');
$file = realpath($root.$path);
if ($file && str_starts_with($file,$root.DIRECTORY_SEPARATOR) && is_file($file)) {
    $types = ['js'=>'application/javascript','mjs'=>'application/javascript','jpg'=>'image/jpeg','css'=>'text/css','svg'=>'image/svg+xml','png'=>'image/png','ico'=>'image/x-icon','json'=>'application/json','webp'=>'image/webp','woff2'=>'font/woff2'];
    header('Content-Type: '.($types[pathinfo($file,PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
    readfile($file);
    exit;
}
header('Content-Type: text/html');
readfile($root.'/index.html');
""")
        check_headroom()
        private_key = Path(temp)/"fixture.pem"
        generated = subprocess.run(["php","-r", "$p=openssl_pkey_new(['private_key_bits'=>2048]); if(!$p || !openssl_pkey_export($p,$key)) exit(1); echo $key;"],
                                   check=True,capture_output=True,env=env)
        private_key.write_bytes(generated.stdout)
        checkout=nullcontext()
        if options.school_credit_sandbox:
            from school_checkout_test import hosted_rehearsal
            checkout=hosted_rehearsal(temp)
        with fixture_database(options.portable_db, Path(temp), name, password, env) as database_port, checkout as host:
            port = free_port()
            settings = {
                "APP_ENV":"local","ACADEMIXY_CHECKPOINT":"isolated-synthetic-v1",
                "DB_HOST":"127.0.0.1","DB_PORT":database_port,"DB_NAME":"academixy_local_learning",
                "DB_USERNAME":"root","DB_PASSWORD":password,"JWT_SECRET":secrets.token_hex(32),"ACADEMIXY_HEALTH_KEY":secrets.token_hex(32),"AUTH_FLOW_SECRET":secrets.token_hex(32),
                "APP_URL":f"http://127.0.0.1:{port}","FRONTEND_URL":f"http://127.0.0.1:{port}",
                "API_MOUNT_PATH":"/api","MAIL_TRANSPORT":"disabled","MESSAGING_MODULE_ENABLED":"false",
                "EMAIL_ENABLED":"false","SCHOOL_INVITATIONS_EMAIL_ENABLED":"false",
                "ACADEMIXY_LUFUNO_GEMINI_ENABLED":"false",
                "ACADEMIXY_JAAS_PILOT_ENABLED":"true","ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED":"true",
                "ACADEMIXY_JAAS_APP_ID":APP,"ACADEMIXY_JAAS_KEY_ID":APP+"/abcdef",
                "ACADEMIXY_JAAS_PRIVATE_KEY_PATH":str(private_key),"ACADEMIXY_JAAS_WEBHOOK_SECRET":webhook_key,
            }
            private_uploads = Path(temp) / "private-uploads"
            private_uploads.mkdir()
            settings["PRIVATE_UPLOAD_PATH"] = str(private_uploads)
            settings["ACADEMIXY_SCHOOL_OPERATIONS_CODES"]="cdb8e45382e08,a0123456789ab"
            if options.school_onboarding_only:
                settings["ACADEMIXY_SCHOOL_OPERATIONS_CODES"]+=",HighSchool001,OldAcademy001"
            def write_fixture_settings():
                (work/"api"/".env.local").write_text("".join(f"{k}={v}\n" for k,v in settings.items()))

            def enable_school_sms_preview():
                settings["ACADEMIXY_SCHOOL_SMS_SETUP_PREVIEW"] = "true"
                write_fixture_settings()

            def set_operations(codes):
                assert options.school_operations and options.school_pilot_only
                settings["ACADEMIXY_SCHOOL_OPERATIONS_CODES"]=codes
                write_fixture_settings()

            def set_role_writes(enabled):
                settings["ACADEMIXY_SCHOOL_ROLE_TEST_WRITE_ENABLED"] = "true" if enabled else "false"
                write_fixture_settings()

            if options.school_ai_sandbox:
                settings.update(ACADEMIXY_ASSESSMENT_AI_ENABLED='true',ACADEMIXY_LUFUNO_GEMINI_ENABLED='true',
                                ACADEMIXY_GEMINI_API_KEY='local-offline-stub')
            settings["ACADEMIXY_PLATFORM_OWNER_WORKSPACES"] = "true" if options.role_findings or options.school_operations else "false"
            if options.comprehensive_samples:
                settings["FINANCE_PILOT_SCHOOL_CODE"] = "cdb8e45382e08"
            if options.school_sms_preview or options.school_operations:
                settings["AUTH_ISSUER"] = "https://auth.fixture.test"
            write_fixture_settings()
            time.sleep(1)
            fake_env = dict(env,APP_ENV="local")
            if host: fake_env["ACADEMIXY_FAKE_CHECKOUT"]=host.origin
            seed_command = ["php","scripts/local/learning-test-fixture.php"]
            if options.school_operations:
                fake_env['ACADEMIXY_INBOX_SCAN_REQUIRED']='true'
                seed_command.append("--school-operations")
                if options.school_onboarding_only:
                    seed_command.append("--school-onboarding-only")
            if options.prior_ledger:
                ledger = json.loads(options.prior_ledger.read_text(encoding="utf8"))["ledger"]
                if not ledger or not isinstance(ledger,dict):
                    raise ValueError("Missing baseline migration hashes")
                fake_env["ACADEMIXY_TEST_PRIOR_LEDGER"] = json.dumps(ledger)
                seed_command.append("--upgrade-ledger")
            elif options.manifest:
                seed_command.append("--upgrade-last")
            if options.navigation or options.test_role_classroom:
                seed_command.append("--navigation")
            if options.write_test_roles or options.role_findings or options.test_role_classroom:
                seed_command.append("--write-test-roles")
            if options.role_findings:
                seed_command.append("--role-findings")
                if env.get("CAMPUS_FOUR"): seed_command.append("--register-class")
                if env.get("CAMPUS_FOUR") in ("planning","after"): seed_command.append("--campus-collections")
            if options.defender_materials:
                seed_command.append("--material-boundaries")
                queue=Path(temp)/"scan-queue"
                queue.mkdir()
                fake_env["ACADEMIXY_LOCAL_SCAN_QUEUE"]=str(queue)
            if options.school_sms_preview:
                seed_command.append("--school-sms-preview")
            if options.comprehensive_samples:
                seed_command.append("--comprehensive-samples")
            if options.workspace_improvements:
                seed_command.append("--workspace-improvements")
            if options.academic_workspace:
                seed_command.append("--academic-workspace")
            check_headroom()
            seed = subprocess.run(seed_command,cwd=work,capture_output=True,text=True,env=fake_env)
            if seed.returncode: raise RuntimeError(seed.stderr.replace(password,"[redacted]"))
            fixture = json.loads(seed.stdout)
            if options.jibri_pilot_config:
                provider_config = options.jibri_pilot_config.resolve(strict=True)
                provider = dict(line.split("=", 1) for line in provider_config.read_text().splitlines()
                                if "=" in line and not line.startswith("#"))
                if provider["PUBLIC_URL"] != "https://pilot-meet.test:8443":
                    raise RuntimeError("The recording test only accepts the loopback Jitsi fixture.")
                capture_dir = provider.get("JITSI_PILOT_CAPTURE_DIR", "recordings")
                if not capture_dir.startswith("recordings") or not capture_dir.replace("-", "").isalnum():
                    raise RuntimeError("Expected a named directory in the local Jibri storage mount.")
                spool = (Path(provider["CONFIG"]) / "storage" / "jibri" / capture_dir).resolve(strict=True)
                if not spool.is_relative_to(provider_config.parent):
                    raise RuntimeError("The recorder spool must be inside the isolated workspace.")
                settings.update(ACADEMIXY_JITSI_RECORDING_PILOT="true",
                                ACADEMIXY_JITSI_ORIGIN=provider["PUBLIC_URL"],
                                ACADEMIXY_JITSI_TEST_CLASS_CODE=fixture["code"],
                                ACADEMIXY_JITSI_APP_ID=provider["JWT_APP_ID"],
                                ACADEMIXY_JITSI_APP_SECRET=provider["JWT_APP_SECRET"],
                                ACADEMIXY_JIBRI_SPOOL=str(spool),
                                ACADEMIXY_SCHOOL_ROLE_TEST_WRITE_ENABLED="true")
                write_fixture_settings()
            fake_env.update(ACADEMIXY_SCHOOL_ROLE_TEST_ENABLED="true",
                            ACADEMIXY_SCHOOL_ROLE_TEST_PROFILES=json.dumps(fixture["testRoleProfiles"]))
            with (work/"server.log").open("w+") as log:
                check_headroom()
                php_home = Path(shutil.which("php")).parent
                modules = json.loads(run(["php","-n","-r",
                    "echo json_encode([PHP_EXTENSION_DIR,get_loaded_extensions()]);"],env=env))
                extension_dir = php_home / "ext" if os.name == "nt" else Path(modules[0])
                allowed_paths = os.pathsep.join(map(str, (temp, php_home, extension_dir)))
                disabled = ("curl_init,curl_exec,curl_copy_handle,curl_multi_init,curl_multi_exec,curl_share_init,"
                            "mail,fsockopen,pfsockopen,stream_socket_client,"
                            "stream_socket_server,socket_create,dns_get_record,gethostbyname,gethostbynamel,"
                            "exec,shell_exec,system,passthru,proc_open,popen")
                php = ["php","-n","-d",f"extension_dir={extension_dir}"]
                if options.fixture_opcache:
                    if not (extension_dir/"php_opcache.dll").is_file():
                        raise RuntimeError("Local PHP OPcache extension unavailable")
                    php += ["-d","zend_extension=php_opcache.dll","-d","opcache.enable_cli=1",
                            "-d",f"opcache.cache_id=academixy-{port}","-d","opcache.jit=disable"]
                # TCPDF needs cURL option constants. The transport and handle creation stay disabled.
                extensions=["openssl","pdo_mysql","mbstring","fileinfo","zip","gd","curl"]
                if options.school_credit_sandbox or options.school_portal_foundation: extensions.append("pdo_sqlite")
                for extension in extensions:
                    if extension not in modules[1]:
                        php += ["-d",f"extension={extension}"]
                php += ["-d","allow_url_fopen=0","-d","allow_url_include=0","-d",f"disable_functions={disabled}",
                        "-d",f'open_basedir="{allowed_paths}"',"-d",f"upload_tmp_dir={temp}",
                        "-d",f"session.save_path={temp}","-d",f"sys_temp_dir={temp}"]
                if options.defender_materials:
                    php+=["-d","upload_max_filesize=52M","-d","post_max_size=54M"]
                server = subprocess.Popen([*php,"-S",f"127.0.0.1:{port}",router],
                                          cwd=work,stdout=log,stderr=log,env=fake_env)
                try:
                    base = f"http://127.0.0.1:{port}"
                    def is_fixture_api_ready():
                        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
                        with opener.open(base+"/api/ping",timeout=12) as response:
                            if response.status != 200:
                                return False
                            if "application/json" not in response.headers.get("Content-Type", ""):
                                raise RuntimeError("Loopback server did not return the Academixy JSON ping")
                            return json.load(response).get("pong") is True

                    wait_for(is_fixture_api_ready)
                    try:
                        if options.jibri_pilot_config:
                            from jibri_pilot_test import check_jibri_pilot
                            def publish_recordings():
                                outcome = subprocess.run(
                                    ["php", "-d", "allow_url_fopen=0", "-d", "disable_functions="+disabled,
                                     "-d", f'open_basedir="{allowed_paths}{os.pathsep}{spool}"',
                                     "scripts/local/publish-jibri-recordings.php"],
                                    cwd=work, env=fake_env, text=True, timeout=60, capture_output=True
                                )
                                if outcome.returncode:
                                    (provider_config.parent/"publisher-error.log").write_text(
                                        outcome.stdout + outcome.stderr.replace(password, "[redacted]"))
                                    raise RuntimeError("Recording publisher failed. See publisher-error.log.")
                                return outcome.stdout.strip()
                            checks = check_jibri_pilot(base, fixture, spool, publish_recordings, env,
                                                       provider_config.parent, options.jibri_synthetic_media, check_headroom, bool(options.browser_build))
                        elif options.school_operations:
                            from school_operations_test import check_operations
                            def accept_link(fragment,email,should_pass,subject='7c13b05c-3ca1-42b2-8b30-3008ac0b67fa'):
                                code="""require 'api/config/db.php'; require 'api/services/SchoolInvitations.php';
if (getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1' || getenv('DB_HOST')!=='127.0.0.1') exit(5);
$input=json_decode(stream_get_contents(STDIN),true);
try {
    SchoolInvitations::accept(getDB(),hash('sha256',$input[0]),[
        'sub'=>$input[2],'email'=>$input[1],'name'=>'Synthetic Invitee',
        'email_verified'=>true,'application'=>'academixy','account_type'=>'customer'
    ]);
    echo 'accepted';
} catch (DomainException $e) { echo 'rejected'; }"""
                                result=subprocess.run([*php,"-r",code],input=json.dumps([fragment,email,subject]),text=True,
                                    capture_output=True,timeout=15,cwd=work,env=fake_env)
                                assert result.returncode==0 and result.stdout==("accepted" if should_pass else "rejected"), "Private membership acceptance failed"
                            checks=check_operations(base,fixture,check_headroom,accept_link,options.synthetic_module_scan,
                                (Path(temp)/"fictional-portal.sqlite") if options.school_credit_sandbox else None,options.school_ai_sandbox,host,options.directory_only,bool(options.school_portal_foundation),
                                set_operations if options.school_pilot_only else None)
                        elif options.academic_workspace:
                            from academic_workspace_test import check_academic_workspace
                            checks = check_academic_workspace(base, fixture, webhook_key, APP, check_headroom)
                        elif options.test_role_classroom:
                            checks = check_test_role_classroom(base, fixture, set_role_writes)
                        elif options.browser_only:
                            focus = options.verify_branding or options.guardian_requests_browser or options.owner_workflows_browser or options.governance_browser or options.live_class_browser
                            checks = 0 if focus else acceptance(base,fixture,webhook_key,browser_setup_only=True)
                        elif options.defender_materials:
                            from material_boundaries import defender,check
                            with defender(queue):
                                checks=check(base,fixture,check_headroom)
                        elif options.role_findings:
                            from role_findings_test import check_role_findings
                            checks, role_tokens = check_role_findings(base, fixture, set_role_writes, options.owner_workspace_browser, options.role_homes_browser, options.synthetic_module_scan, guard=check_headroom)
                        elif options.school_sms_preview:
                            from school_sms_preview_test import check_school_sms_preview
                            checks = check_school_sms_preview(base, fixture, enable_school_sms_preview)
                        elif options.write_test_roles:
                            from workspace_navigation_test import check_write_roles
                            checks = check_write_roles(base, fixture, set_role_writes)
                        elif options.navigation:
                            from workspace_navigation_test import check_navigation
                            checks = check_navigation(base, fixture, options.navigation_profiles_only)
                        else:
                            checks = acceptance(base,fixture,webhook_key,options.owner_workflows_browser, options.guardian_requests_browser, options.sample_workflows_only, workspace_improvements=options.workspace_improvements, governance_api_only=options.governance_api_only, governance_browser=options.governance_browser)
                    except (RuntimeError, AssertionError):
                        log.seek(0)
                        for line in log.readlines()[-70:]:
                            if any(text in line for text in ("SQLSTATE","Fatal error","Warning:","API Error","API Request:","Failed","Permission denied","Workspace navigation unavailable","Workspace home section unavailable")):
                                print(line.strip().replace(password,"[redacted]").replace(webhook_key,"[redacted]"))
                        raise
                    report = {"migrations_applied_and_replayed":fixture["migrations"],"http_checks":checks,"outbound_jaas":False}
                    if options.prior_ledger:
                        assert fixture["prior_migrations"]==len(ledger)
                    if fixture["preserved"]:
                        report["retained_school_data"]=["driver","learner","classes","subjects","marks","owner policy","pending approval"]
                    if fixture["prior_migrations"]:
                        report["migration_upgrade"] = {"prior":fixture["prior_migrations"],"added":fixture["migrations"]-fixture["prior_migrations"]}
                    if options.school_operations and options.browser_build:
                        check_headroom()
                        proof=Path(os.environ['ACADEMIXY_OPS_TEST_DIR']).resolve(strict=True)/('browser-'+name)
                        proof.mkdir()
                        print('Isolated browser evidence '+proof.name,flush=True)
                        if browser_contract!=(ROOT/'scripts/local/school-operations-browser.cjs').read_bytes():
                            raise RuntimeError("The browser assertions changed during the API test. Rerun the pinned candidate.")
                        browser_roles=['owner','assignedTeacher','guardian','fixtureStaff']
                        if options.school_day_browser:
                            if handoffs!=(ROOT/'scripts/local/school-day-browser.cjs').read_bytes():
                                raise RuntimeError("The school day assertions changed during the API test. Rerun the pinned candidate.")
                            browser_roles.append('smsReadOnlyAdmin')
                        browser = subprocess.run(["node",str(ROOT/"scripts"/"local"/"school-operations-browser.cjs")],
                            input=json.dumps({"base":base,"school":fixture["profileSchools"][0],
                                "tokens":{k:fixture['tokens'][k] for k in browser_roles},"schoolDay":options.school_day_browser,
                                "classCode":fixture["code"],"learner":fixture["studentCodes"]["learner"],
                                "portal":host.origin if host else None,"setupOnly":bool(options.school_portal_foundation),
                                "books":bool(options.synthetic_module_scan),"proof":str(proof),
                                "document":base64.b64encode(textbook()).decode("ascii") if options.synthetic_module_scan else ""}),
                            timeout=500,text=True,capture_output=True,env=env)
                        if browser.returncode:
                            print(json.dumps(report), flush=True)
                            raise RuntimeError(browser.stderr)
                        report["browser"] = json.loads(browser.stdout)
                    elif options.role_findings and options.browser_build:
                        browser = subprocess.run(["node",str(ROOT/"scripts"/"local"/"role-findings-browser.cjs")],
                            input=json.dumps({"base":base,"owner":fixture["tokens"]["owner"],"testRoles":role_tokens,"contactTokens":{k:fixture["tokens"][k] for k in ("learner","assignedTeacher","facilitator")},"adult":fixture["tokens"]["outsider"],"gridTokens":[fixture["tokens"]["grid5"],fixture["tokens"]["grid9"]],
                                "records":fixture["roleFindings"],"ownerWorkspaceOnly":options.owner_workspace_browser,"homesOnly":options.role_homes_browser}), timeout=600 if options.role_homes_browser else 180, text=True, capture_output=True, env=dict(env,CAMPUS_PROOF=os.environ.get("CAMPUS_PROOF","")))
                        if browser.returncode:
                            print(json.dumps(report))
                            raise RuntimeError(browser.stderr)
                        report["browser"] = json.loads(browser.stdout)
                    elif options.school_sms_preview and options.browser_build:
                        browser = subprocess.run(["node", str(ROOT/"scripts"/"local"/"school-sms-preview-browser.cjs")],
                            input=json.dumps({"base":base,"owner":fixture["tokens"]["owner"],
                                "teacher":fixture["tokens"]["assignedTeacher"], "viewer":fixture["tokens"]["smsReadOnlyAdmin"]}), timeout=100, text=True, capture_output=True, env=env)
                        if browser.returncode: raise RuntimeError(browser.stderr)
                        report["browser"] = json.loads(browser.stdout)
                    elif options.navigation and options.browser_build:
                        browser = subprocess.run(["node", str(ROOT/"scripts"/"local"/"workspace-navigation-browser.cjs")],
                            input=json.dumps({"base":base,"tokens":fixture["tokens"],"access":checks["access"],"writeRoles":options.write_test_roles,
                                "outsideSchool":fixture["profileSchools"][1],"outsideStudent":fixture["students"]["outsider"],"testOnly":options.navigation_test_roles_only,"transitionsOnly":options.navigation_transitions_only}), timeout=480, text=True, capture_output=True, env=env)
                        if browser.returncode: raise RuntimeError(browser.stderr)
                        report["browser"] = json.loads(browser.stdout)
                    elif options.browser_build and not options.jibri_pilot_config:
                        browser = subprocess.run(["node",str(ROOT/"scripts"/"local"/"learning-browser-test.cjs")],
                            input=json.dumps({"base":base,"tokens":fixture["tokens"],"assignmentReview":options.assignment_browser,"schoolNotices":fixture["schoolNotices"],"announcementTargeting":fixture["announcementTargeting"],"ownerWorkflowsOnly":options.owner_workflows_browser,"guardianRequestsOnly":options.guardian_requests_browser,"governanceOnly":options.governance_browser,"classCode":fixture["code"],"announcementsOnly":options.announcements_browser,"replyModesOnly":options.reply_modes_browser,"ownerActionsOnly":options.owner_actions_browser,"workspaceImprovements":options.workspace_improvements,"liveClassOnly":options.live_class_browser,"testRoleClassroom":options.test_role_classroom,"verifyLessonExit":options.verify_lesson_exit,"academicWorkspace":options.academic_workspace,"verifyBranding":options.verify_branding,"brandingSwitchOnly":options.verify_school_brand_switch,"school":fixture["profileSchools"][0],"outsideSchool":fixture["profileSchools"][1]}),timeout=300,text=True,capture_output=True,env=env)
                        if browser.returncode:
                            print(json.dumps(report), flush=True)
                            raise RuntimeError(browser.stderr)
                        report["browser"]=json.loads(browser.stdout)
                        if options.comprehensive_samples and not options.guardian_requests_browser:
                            check_headroom()
                            specific = subprocess.run(["node",str(ROOT/"scripts"/"local"/"learning-browser-test.cjs")],
                                input=json.dumps({"base":base,"tokens":fixture["tokens"],
                                    "schoolNotices":fixture["schoolNotices"],"guardianRequestsOnly":True}),
                                timeout=180,text=True,capture_output=True,env=env)
                            if specific.returncode:
                                print(json.dumps(report), flush=True)
                                raise RuntimeError(specific.stderr)
                            report["guardian_browser"] = json.loads(specific.stdout)
                    if options.comprehensive_samples and not options.browser_only:
                        check_headroom()
                        # Both the API and browser exercises pause and resume this membership.
                        # Obtain a current school session after both stale-session checks.
                        if options.school_operations:
                            assert base.startswith('http://127.0.0.1:')
                            switch = urllib.request.Request(base+'/api/auth/switch-school',
                                headers={'Authorization':'Bearer '+fixture['tokens']['smsReadOnlyAdmin'],'Content-Type':'application/json'},
                                data=json.dumps({'school_id':fixture['profileSchools'][0]}).encode())
                            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(switch,timeout=15) as response:
                                fixture['tokens']['facilitator']=json.load(response)['data']['token']
                        core = subprocess.run(["node", str(ROOT/"scripts"/"local"/"core-workflows.mjs"), "--isolated-fixture"],
                            input=json.dumps({"base":base,"token":fixture["tokens"]["facilitator"]}),
                            text=True,capture_output=True,timeout=210,env=env)
                        if not core.stdout.strip():
                            raise RuntimeError("Core sample checks did not generate a report")
                        report["core_samples"] = json.loads(core.stdout.strip().splitlines()[-1])["results"]
                        if core.returncode:
                            print(json.dumps(report), flush=True)
                            raise RuntimeError("One or more core workflow sample checks failed")
                    print(json.dumps(report))
                finally:
                    server.terminate()
                    server.wait(timeout=5)

if __name__ == "__main__":
    main()
