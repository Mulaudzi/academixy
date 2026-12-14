"""Run classroom and assignment HTTP checks on a disposable Docker MariaDB."""
import base64
import argparse
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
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

    db_id = run(["docker","run","--pull=never","--rm","-d","--name",name,"-p","127.0.0.1::3306",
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

def acceptance(base, fixture, webhook_key, owner_workflows_only=False, guardian_requests_only=False):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    count = 0

    def req(path, expected, actor=None, body=None, headers=None, method=None):
        nonlocal count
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
            if actual in (403, 404, 422, 500):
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

    def upload(path, expected, actor, fields, filename="sample.pdf", binary=b"%PDF-1.4\n%%EOF\n"):
        boundary = secrets.token_hex(16)
        lines = []
        for name, value in fields.items():
            lines += [f"--{boundary}".encode(), f'Content-Disposition: form-data; name="{name}"'.encode(),
                      b"", str(value).encode()]
        lines += [f"--{boundary}".encode(), f'Content-Disposition: form-data; name="document"; filename="{filename}"'.encode(),
                  b"Content-Type: application/pdf", b"", binary, f"--{boundary}--".encode(), b""]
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
            req(endpoint,404,actor,note)
            req(endpoint,404,actor,contact)
        for forbidden_child in [another_child,group_child,outside_child]:
            req(endpoint,404,"guardian",dict(note,student_code=forbidden_child))
            req(endpoint,404,"guardian",dict(contact,student_code=forbidden_child))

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
        review("c","outsideAdmin",404,"approved")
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

    if guardian_requests_only:
        guardian_requests()
        return count

    if owner_workflows_only:
        owner_workflows()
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
    req(library, 201, "facilitator", {"class_code": code, "title": "Lesson", "video_url": "https://www.youtube.com/watch?v=abcdefghijk"})
    upload(library, 422, "facilitator", {"class_code": code, "title": "Invalid"}, binary=b"not a PDF")
    upload(library, 201, "facilitator", {"class_code": code, "title": "Worksheet"})
    entries = req(library+"?class_code="+code, 200, "learner")["data"]["resources"]
    assert len(entries) == 2
    file = next(row for row in entries if row["file_name"])
    download = library + "/" + file["resource_code"] + "/download"
    assert req(download, 200, "learner").startswith(b"%PDF-")
    req(download, 404, "outsider")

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
    req(doc, 404, "peer")
    req(doc, 404, "outsider")
    req("assignments/submissions/"+str(entry)+"/grade", 200, "facilitator", {"marks_obtained": 16,"feedback": "Good explanation"})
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
        req(uri, 404, "otherTeacher", notice)
        req(uri, 422, "assignedTeacher", dict(notice, reply_by="2099-11-01"))
        assert [row["class_code"] for row in req(uri, 200, "assignedTeacher")["data"]["classes"]] == [fixture["code"]]
        req(uri, 201, "assignedTeacher", notice)
        req(uri, 200, "assignedTeacher", notice)
        req(uri, 409, "assignedTeacher", dict(notice, title="Changed notice"))
        assert len(req(uri, 200, "guardian")["data"]["notices"]) == 1
        assert not req(uri, 200, "unlinked")["data"]["notices"]
        assert not req(uri, 200, "outsideAdmin")["data"]["notices"]
        req(detail+"/roster", 404, "outsideAdmin")
        req(detail+"/roster", 403, "guardian")
        req(detail+"/roster", 404, "otherTeacher")
        roster = req(detail+"/roster", 200, "assignedTeacher")["data"]
        assert len(roster) == 2 and all(row["decision"] is None for row in roster)
        assert {row["student_code"]: int(row["has_linked_guardian"]) for row in roster} == {
            fixture["studentCodes"]["learner"]: 1, fixture["studentCodes"]["peer"]: 0,
        }
        reply = {"student_code": fixture["studentCodes"]["learner"], "decision": "approved"}
        req(detail+"/respond", 404, "unlinked", reply)
        req(detail+"/respond", 404, "guardian", dict(reply, student_code=fixture["studentCodes"]["peer"]))
        req(detail+"/respond", 200, "guardian", reply)
        req(detail+"/respond", 200, "guardian", reply)
        req(detail+"/respond", 409, "guardian", dict(reply, decision="declined"))
        roster = req(detail+"/roster", 200, "facilitator")["data"]
        assert sorted(row["decision"] or "pending" for row in roster) == ["approved", "pending"]
        correction = dict(reply, decision="declined", revision=0, reason="Guardian requested a correction")
        cancel = {"reason": "Venue closed"}
        reason_path = detail+"/history?student_code="+reply["student_code"]
        req(detail+"/correct", 403, "assignedTeacher", correction)
        req(detail+"/correct", 404, "outsideAdmin", correction)
        req(detail+"/correct", 422, "facilitator", dict(correction, reason=" "))
        req(detail+"/correct", 409, "facilitator", dict(correction, student_code=fixture["studentCodes"]["peer"]))
        first = req(detail+"/correct", 200, "facilitator", correction)["data"]["revision"]
        req(detail+"/correct", 409, "facilitator", correction)
        req(detail+"/respond", 409, "guardian", reply)
        assert req(uri, 200, "guardian")["data"]["notices"][0]["decision"] == "declined"
        req(reason_path, 403, "guardian")
        req(reason_path, 403, "assignedTeacher")
        req(reason_path, 404, "outsideAdmin")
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
        req(detail+"/cancel", 404, "outsideAdmin", cancel)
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
                req(path+"/attachment", 404, actor)
                req(path+"/acknowledge", 404, actor, {})
            for actor in intended:
                assert req(path+"/attachment", 200, actor) == pdf
                stamp = req(path+"/acknowledge", 200, actor, {})["data"]["acknowledged_at"]
                assert stamp and req(path+"/acknowledge", 200, actor, {})["data"]["acknowledged_at"] == stamp
                assert notice(post["notice_code"], actor)["acknowledged_at"] == stamp
            assert notice(post["notice_code"], "facilitator")["acknowledgement_count"] == len(intended)

        report_path = endpoint+"/"+("7"*32)+"/acknowledgements"
        req(report_path, 401)
        req(report_path, 403, "guardian")
        req(report_path, 404, "outsideAdmin")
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

        scheduled = dict(payload("b", "Scheduled grade PDF", "grade", grade="Grade 6"), scheduled_at=utc_after(6))
        fields = {"announcement": json.dumps(scheduled)}
        upload(endpoint, 201, "facilitator", fields)
        path = endpoint+"/"+scheduled["notice_code"]
        assert not notice(scheduled["notice_code"], "facilitator")["released"]
        req(path+"/acknowledgements", 404, "facilitator")
        assert notice(scheduled["notice_code"], "guardian") is None
        req(path+"/attachment", 404, "guardian")
        req(path+"/acknowledge", 404, "guardian", {})
        time.sleep(max(0, datetime.fromisoformat(scheduled["scheduled_at"]).timestamp()-time.time()+0.3))
        assert notice(scheduled["notice_code"], "guardian")["released"]
        assert notice(scheduled["notice_code"], "groupGuardian") is None
        req(path+"/attachment", 404, "groupGuardian")
        req(path+"/acknowledge", 404, "groupGuardian", {})
        assert req(path+"/attachment", 200, "guardian") == pdf
        req(path+"/acknowledge", 200, "guardian", {})
        upload(endpoint, 200, "facilitator", fields)
    if fixture["governance"]:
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
        code = new_role("Fixture first role")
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
        req(path,409,"facilitator",method="DELETE")
        req(path,200,"facilitator")
        attendance_request, = pending()
        decision(attendance_request)
        req(path,200,"facilitator",method="DELETE")
        req(path,404,"owner")
    if fixture["guardianRequests"]:
        guardian_requests()
    owner_workflows()
    return count

def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--browser-build", type=Path)
    cli.add_argument("--write-test-roles", action="store_true", help="Exercise normal Test Role actions in the disposable school")
    cli.add_argument("--navigation", action="store_true", help="Run the workspace access profile in isolation")
    cli.add_argument("--navigation-transitions-only", action="store_true", help="Repeat only browser permission transitions")
    cli.add_argument("--navigation-test-roles-only", action="store_true", help="Repeat only Test Role browser checks")
    cli.add_argument("--navigation-profiles-only", action="store_true", help="Skip repeated entry API probes when iterating on the browser suite")
    cli.add_argument("--guardian-requests-browser", action="store_true", help="Run only the guardian request scenarios")
    cli.add_argument("--governance-browser", action="store_true", help="Run the owner and approvals browser workflow")
    cli.add_argument("--owner-workflows-browser", action="store_true", help="Run only the owner profile and test-role scenarios in Chrome")
    cli.add_argument("--assignment-browser", action="store_true", help="Also test the assignment review UI in the supplied build")
    cli.add_argument("--portable-db", type=Path, help="Use the installed MariaDB bin directory with a fresh loopback data directory")
    cli.add_argument("--manifest", type=Path, help="Rehearse a specific canonical manifest on the disposable database")
    options = cli.parse_args()
    if options.write_test_roles:
        options.navigation = True
    password = secrets.token_hex(24)
    webhook_key = secrets.token_hex(32)
    name = "academixy-learning-" + secrets.token_hex(6)
    env = {key:value for key,value in os.environ.items() if key.upper() in {
        "PATH","SYSTEMROOT","WINDIR","TEMP","TMP","COMSPEC","PATHEXT","USERPROFILE","LOCALAPPDATA","APPDATA","OPENSSL_CONF",
        "PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMW6432",
    }}
    with tempfile.TemporaryDirectory(prefix="academixy-learning-") as temp:
        work = Path(temp)/"site"
        work.mkdir()
        shutil.copytree(ROOT/"api", work/"api", ignore=shutil.ignore_patterns(".env*", "environment.path", "staging.required", "uploads", "logs", "storage", "backups"))
        if options.manifest:
            shutil.copyfile(options.manifest, work/"api"/"database"/"canonical-manifest.json")
        (work/"scripts"/"local").mkdir(parents=True)
        shutil.copy(ROOT/"scripts"/"local"/"learning-test-fixture.php", work/"scripts"/"local")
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
    $types = ['js'=>'application/javascript','css'=>'text/css','svg'=>'image/svg+xml','png'=>'image/png','ico'=>'image/x-icon','json'=>'application/json','webp'=>'image/webp','woff2'=>'font/woff2'];
    header('Content-Type: '.($types[pathinfo($file,PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
    readfile($file);
    exit;
}
header('Content-Type: text/html');
readfile($root.'/index.html');
""")
        private_key = Path(temp)/"fixture.pem"
        generated = subprocess.run(["php","-r", "$p=openssl_pkey_new(['private_key_bits'=>2048]); if(!$p || !openssl_pkey_export($p,$key)) exit(1); echo $key;"],
                                   check=True,capture_output=True,env=env)
        private_key.write_bytes(generated.stdout)
        with fixture_database(options.portable_db, Path(temp), name, password, env) as database_port:
            port = free_port()
            settings = {
                "APP_ENV":"local","ACADEMIXY_CHECKPOINT":"isolated-synthetic-v1",
                "DB_HOST":"127.0.0.1","DB_PORT":database_port,"DB_NAME":"academixy_local_learning",
                "DB_USERNAME":"root","DB_PASSWORD":password,"JWT_SECRET":secrets.token_hex(32),"AUTH_FLOW_SECRET":secrets.token_hex(32),
                "APP_URL":f"http://127.0.0.1:{port}","FRONTEND_URL":f"http://127.0.0.1:{port}",
                "API_MOUNT_PATH":"/api","MAIL_TRANSPORT":"disabled",
                "ACADEMIXY_JAAS_PILOT_ENABLED":"true","ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED":"true",
                "ACADEMIXY_JAAS_APP_ID":APP,"ACADEMIXY_JAAS_KEY_ID":APP+"/abcdef",
                "ACADEMIXY_JAAS_PRIVATE_KEY_PATH":str(private_key),"ACADEMIXY_JAAS_WEBHOOK_SECRET":webhook_key,
            }
            if options.navigation:
                private_uploads = Path(temp) / "private-uploads"
                private_uploads.mkdir()
                settings["PRIVATE_UPLOAD_PATH"] = str(private_uploads)
            def write_fixture_settings():
                (work/"api"/".env.local").write_text("".join(f"{k}={v}\n" for k,v in settings.items()))

            def set_role_writes(enabled):
                settings["ACADEMIXY_SCHOOL_ROLE_TEST_WRITE_ENABLED"] = "true" if enabled else "false"
                write_fixture_settings()

            write_fixture_settings()
            time.sleep(1)
            fake_env = dict(env,APP_ENV="local")
            seed_command = ["php","scripts/local/learning-test-fixture.php"]
            if options.manifest:
                seed_command.append("--upgrade-last")
            if options.navigation:
                seed_command.append("--navigation")
            if options.write_test_roles:
                seed_command.append("--write-test-roles")
            seed = subprocess.run(seed_command,cwd=work,capture_output=True,text=True,env=fake_env)
            if seed.returncode: raise RuntimeError(seed.stderr.replace(password,"[redacted]"))
            fixture = json.loads(seed.stdout)
            fake_env.update(ACADEMIXY_SCHOOL_ROLE_TEST_ENABLED="true",
                            ACADEMIXY_SCHOOL_ROLE_TEST_PROFILES=json.dumps(fixture["testRoleProfiles"]))
            with (work/"server.log").open("w+") as log:
                server = subprocess.Popen(["php","-d","disable_functions=curl_init,mail,fsockopen","-S",f"127.0.0.1:{port}",router],
                                          cwd=work,stdout=log,stderr=log,env=fake_env)
                try:
                    base = f"http://127.0.0.1:{port}"
                    wait_for(lambda: urllib.request.urlopen(base+"/api/ping",timeout=1).status==200)
                    try:
                        if options.write_test_roles:
                            from workspace_navigation_test import check_write_roles
                            checks = check_write_roles(base, fixture, set_role_writes)
                        elif options.navigation:
                            from workspace_navigation_test import check_navigation
                            checks = check_navigation(base, fixture, options.navigation_profiles_only)
                        else:
                            checks = acceptance(base,fixture,webhook_key,options.owner_workflows_browser, options.guardian_requests_browser)
                    except (RuntimeError, AssertionError):
                        log.seek(0)
                        for line in log:
                            if any(text in line for text in ("SQLSTATE","Fatal error","Warning:","API Error")):
                                print(line.strip().replace(password,"[redacted]").replace(webhook_key,"[redacted]"))
                        raise
                    report = {"migrations_applied_and_replayed":fixture["migrations"],"http_checks":checks,"outbound_jaas":False}
                    if fixture["prior_migrations"]:
                        report["migration_upgrade"] = {"prior":fixture["prior_migrations"],"added":fixture["migrations"]-fixture["prior_migrations"]}
                    if options.navigation and options.browser_build:
                        browser = subprocess.run(["node", str(ROOT/"scripts"/"local"/"workspace-navigation-browser.cjs")],
                            input=json.dumps({"base":base,"tokens":fixture["tokens"],"access":checks["access"],"writeRoles":options.write_test_roles,
                                "outsideSchool":fixture["profileSchools"][1],"outsideStudent":fixture["students"]["outsider"],"testOnly":options.navigation_test_roles_only,"transitionsOnly":options.navigation_transitions_only}), timeout=480, text=True, capture_output=True, env=env)
                        if browser.returncode: raise RuntimeError(browser.stderr)
                        report["browser"] = json.loads(browser.stdout)
                    elif options.browser_build:
                        browser = subprocess.run(["node",str(ROOT/"scripts"/"local"/"learning-browser-test.cjs")],
                            input=json.dumps({"base":base,"tokens":fixture["tokens"],"assignmentReview":options.assignment_browser,"schoolNotices":fixture["schoolNotices"],"announcementTargeting":fixture["announcementTargeting"],"ownerWorkflowsOnly":options.owner_workflows_browser,"guardianRequestsOnly":options.guardian_requests_browser,"governanceOnly":options.governance_browser}),timeout=150,text=True,capture_output=True,env=env)
                        if browser.returncode: raise RuntimeError(browser.stderr)
                        report["browser"]=json.loads(browser.stdout)
                    print(json.dumps(report))
                finally:
                    server.terminate()
                    server.wait(timeout=5)

if __name__ == "__main__":
    main()
