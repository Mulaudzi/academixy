"""Regression checks for the reported built-in school Test Role workflows."""

import json
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener
from urllib.parse import urlsplit


def material_samples():
    import base64, io, wave
    audio=io.BytesIO()
    with wave.open(audio,'wb') as f:
        f.setparams((1,1,8000,0,'NONE','NONE'))
        f.writeframes(bytes([128])*800)
    return {"note.pdf":b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n",
            "diagram.png":base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="),
            "audio.wav":audio.getvalue()}


def check_role_findings(base, fixture, enable_writes, owner_only=False, homes_only=False, synthetic_scan=False, guard=lambda: None):
    origin = urlsplit(base)
    assert origin.scheme == "http" and origin.hostname == "127.0.0.1"
    opener = build_opener(ProxyHandler({}))
    records = fixture["roleFindings"]
    checked = 0

    def request(path, token, status=200, body=None, method="GET"):
        nonlocal checked
        req = Request(f"{base}/api/{path}", method=method,
                      headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
                      data=json.dumps(body).encode() if body is not None else None)
        try:
            reply = opener.open(req, timeout=12)
        except HTTPError as error:
            reply = error
        with reply:
            wrapper = json.load(reply)
            if reply.status==503 and path.startswith(("invoices/","payments/")):
                assert wrapper["code"]=="MODULE_DISABLED" and wrapper["message"]=="Finance module is not enabled"
            allowed = status if isinstance(status, tuple) else (status,)
            assert reply.status in allowed, (method, path, reply.status, wrapper.get("message"))
            checked += 1
            return wrapper.get("data")

    owner = fixture["tokens"]["owner"]
    enable_writes(True)
    roles = {}
    selected_roles = ("admin",) if owner_only else (
        "owner", "teacher", "student", "parent", "developer", "admin", "master", "staff", "driver")
    for role in selected_roles:
        token = request("auth/test-role", owner, body={"role": role}, method="POST")["token"]
        actor = request("auth/me", token)
        assert actor["school_test_workspace_active"] and actor["role"] == role
        roles[role] = token
        pages = actor["navigation"]["pages"]
        if role in {"student", "parent"}:
            assert "/dashboard/teachers" not in pages and "/dashboard/activity/full" not in pages
        if role == "teacher":
            assert "dashboard:summary" not in actor["navigation"]["actions"]
        if role == "admin":
            assert {"/dashboard/settings", "/dashboard/reports", "/communications",
                    "/dashboard/bulk-messaging", "/dashboard/templates", "/dashboard/people-import"} <= set(pages)

    home_school, outside_school = fixture["profileSchools"]
    available = request("auth/schools", owner)
    assert {int(school["id"]) for school in available if school["can_open_as_admin"]} == {home_school}
    request("teachers", owner, 403)
    request("students", owner, 403)
    request("reports/workspace", owner, 403)
    request("auth/switch-school", owner, 403, {"school_id": outside_school}, "POST")
    request("auth/open-school", owner, 403, {"school_id": outside_school}, "POST")
    request("auth/open-school", owner, 403, {"school_id": 9999999}, "POST")
    request("auth/open-school", roles["admin"], 403, {"school_id": home_school}, "POST")
    workspace = request("auth/open-school", owner, 200, {"school_id": home_school}, "POST")["token"]
    workspace_profile = request("auth/me", workspace)
    assert workspace_profile["role"] == "admin" and workspace_profile["owner_school_workspace_active"]
    assert workspace_profile["school_id"] == home_school and "/dashboard/students" in workspace_profile["navigation"]["pages"]
    request("governance/onboarding",owner,403)
    assert workspace_profile["school_governance_owner"]
    assert 'teacher' in workspace_profile["school_test_roles"]
    request("auth/test-role",workspace,403,{"role":"teacher"},"POST")
    request("auth/test-role",owner,403,{"role":"teacher","school_id":outside_school},"POST")
    request("auth/open-school",owner,403,{"school_id":home_school,"expected_owner":-1},"POST")
    assert request("governance/onboarding",workspace)["can_edit"]
    assert request("school-governance",workspace)["owner"]
    request("governance/onboarding",roles["admin"],403)
    assert not request("governance/onboarding",fixture["tokens"]["facilitator"])["can_edit"]
    request("students", workspace)
    request("reports/workspace?school=" + str(outside_school), workspace, 403)
    request("auth/switch-school", workspace, 403, {"school_id": outside_school}, "POST")
    audit = request("dashboard/activity", owner)
    assert any(row["action"] == "owner_school_opened" and str(row["record"]) == str(home_school) for row in audit)
    if not owner_only:
        settings=f"settings/school/{home_school}"
        request(settings,workspace,422,{"checkin_absences":0},"PUT")
        request(settings,workspace,422,{"checkin_low_mark":101},"PUT")
        request(settings,workspace,200,{"checkin_absences":4,"checkin_low_mark":85},"PUT")
        alerts=request("home/teacher",roles["teacher"])["blocks"]["checkins"]["data"]
        assert not any(row.get("absences") for row in alerts)
        assert set(records["linked"]) <= {int(row["student_id"]) for row in alerts if row.get("percentage") is not None}
        request(settings,workspace,200,{"checkin_absences":3,"checkin_low_mark":40},"PUT")
    request("auth/close-school", workspace, 200, {}, "POST")
    request("auth/me", workspace, 401)
    assert request("auth/me", owner)["role"] == "owner"
    if owner_only:
        return checked, roles

    expected_sections = {
        "admin": {"totals", "attendance", "needs", "campus"},
        "developer": {"status"},
        "driver": {"route", "passengers"},
        "master": {"schools"},
        "owner": {"schools", "health", "messaging"},
        "parent": {"children", "marks", "attendance", "health"},
        "staff": {"tasks", "events", "messages"},
        "student": {"learning", "due", "messages"},
        "teacher": {"schedule", "marking", "courses", "averages", "checkins", "messages"},
    }
    for role, token in roles.items():
        home = request(f"home/{role}", token)
        assert "activity" not in home["blocks"], "Preview roles must never expose audit history"
        assert not any(route.startswith("/dashboard/activity") for route in request("auth/me",token)["navigation"]["pages"])
        if role not in {"owner","developer"}:
            expected_sections[role].add("agenda")
            assert set(home["blocks"]["agenda"]["data"])=={"work","meetings"}
        assert home["role"] == role and set(home["blocks"]) == expected_sections[role], (role, home)
        if role=="student":
            growth=home["blocks"]["learning"]["data"]["growth"]
            assert growth["start"]<=home["date"]<=growth["end"]
            assert 0<=growth["completed"]<=growth["total"]
        else:
            assert "learning" not in home["blocks"]
        if role=="teacher":
            courses={r['class_code'] for r in home['blocks']['courses']['data']}
            for row in home['blocks']['averages']['data']:
                assert row['class_code'] in courses and 0<=float(row['score'])<=100
        if role=="owner":
            assert home['blocks']['messaging']['data'] is False
        if role=="admin":
            assert set(home['blocks']['campus']['data']) <= {'scheduled','here','trips','live','punctuality'}
        if role=="developer" and home["blocks"]["status"]["ok"]:
            status=home["blocks"]["status"]["data"]
            assert status["integrations"]["messaging"] is False
            assert all(set(row)=={"day","total"} for row in status["failures"])
        for name, section in home["blocks"].items():
            assert section["ok"], (role, name)
        other_role = "teacher" if role == "admin" else "admin"
        request(f"home/{other_role}", token, 403)
    actual_owner = request("home/owner", owner)
    assert set(actual_owner["blocks"])==expected_sections["owner"]|{"activity"}
    assert all(block["ok"] for block in actual_owner["blocks"].values())
    parent_home = request(f"home/parent?learner={records['unlinked']}", roles["parent"])["blocks"]
    assert parent_home["children"]["data"]["restricted"]
    assert not any(parent_home[key]["data"] for key in ("marks", "attendance", "health"))
    request(f"settings/school/{home_school}", roles["teacher"], 403, {"brand_primary":"#513f88"}, "PUT")
    request(f"settings/school/{outside_school}", roles["admin"], 403, {"brand_primary":"#513f88"}, "PUT")

    for directory,record in (("teachers",records["teacherProfiles"][0]),("students",records["linked"][0])):
        profile=request(f"{directory}/{record}",fixture["tokens"]["facilitator"])
        assert profile and not ({"photo","avatar"} & profile.keys())
    # A valid school is not enough. Use real rows from the same synthetic
    # school without sending any tenant selector or invoking a delivery flow.
    target=records["linked"][0]
    for handle in ("learner","guardian","otherTeacher","navigationDriver","navigationStaff",
                   "navigationDeveloper","owner"):
        ordinary_actor=fixture["tokens"][handle]
        for suffix in ("","/parents","/associations"):
            request(f"students/{target}"+suffix,ordinary_actor,403)
    for handle in ("assignedTeacher","facilitator","fixtureMaster"):
        assert request(f"students/{target}",fixture["tokens"][handle])
    for handle in ("learner","guardian","assignedTeacher","navigationDriver","navigationStaff",
                   "navigationDeveloper","owner"):
        ordinary_actor=fixture["tokens"][handle]
        request(f"teachers/{records['teacherProfiles'][0]}",ordinary_actor,403)
        request(f"classes/{records['unassignedClass']}",ordinary_actor,403)
    for handle in ("facilitator","fixtureMaster"):
        assert request(f"teachers/{records['teacherProfiles'][0]}",fixture["tokens"][handle])
        assert request(f"classes/{records['unassignedClass']}",fixture["tokens"][handle])
    if homes_only:
        url=f"transport/routes/{records['ownRoute']}"
        request(url,roles['admin'],422,{'planned_departure':'24:60'},'PUT')
        request(url,roles['admin'],200,{'planned_departure':'23:59'},'PUT')
        assert request('home/driver',roles['driver'])['blocks']['route']['data']['planned_departure']=='23:59:00'
        check_workflow_ownership(request,fixture)
    check_nested_ownership(request,fixture,roles,opener,base)
    if homes_only:
        # Browser acceptance needs the original, unconfigured school policy.
        return checked, roles

    assert records["grantChecks"] == 84
    group_master=fixture["tokens"]["fixtureMaster"]
    groups=request("school-groups",group_master)
    assert [(g["name"],int(g["member_schools"])) for g in groups]==[("Assigned",1)]
    assert not request("school-groups?search=Unrelated",group_master)
    request("school-groups",group_master,403,{"name":"Should never save"},"POST")
    request("school-groups/1",group_master,403,{"name":"Should never change"},"PUT")
    assert {g["name"] for g in request("school-groups",owner)} >= {"Assigned","Unrelated"}
    # Repeat the boundary checks without the built-in Test Role allowlist.
    ordinary={name:fixture["tokens"][handle] for name,handle in {
        "student":"learner","teacher":"assignedTeacher","parent":"guardian","admin":"facilitator",
        "driver":"navigationDriver","staff":"navigationStaff","developer":"navigationDeveloper",
        "master":"fixtureMaster","owner":"owner"}.items()}
    import re
    from pathlib import Path
    registry=(Path(__file__).resolve().parents[2]/"api/routes/api.php").read_text(encoding="utf8")
    # The admission dispatcher above the main table uses method-like keys
    # for its sub-actions. Only full paths count toward route coverage.
    registry=registry.split('$routes = [',1)[1]
    methods=set(re.findall(r"'(GET|POST|PUT|DELETE|PATCH):([^']+)'\s*=>",registry))
    foreign={"students":records["foreignLearner"],"subjects":records["outsideSubject"],
             "classes":records["otherClass"],"grades":records["foreignGrade"],
             "grades/student":records["foreignLearner"],"grades/class":records["otherClass"],
             "users":request("auth/me",fixture["tokens"]["outsider"])["id"]}
    foreign.update(records["foreignRows"])
    paths=set()
    for method,route in methods:
        prefix,sep,suffix=route.partition("/{id}")
        if not sep or prefix not in foreign or "{" in suffix: continue
        paths.add((method,prefix+"/"+str(foreign[prefix])+suffix))
    assert len(paths)>=93
    for name,token in ordinary.items():
        assert request("auth/me",token)["role"]==name
        for verb,route in sorted(paths):
            try:
                request(route,token,403,None if verb=="GET" else {},verb)
            except AssertionError as error:
                raise AssertionError((name,error.args)) from error
    print("Foreign record checks",len(paths),"paths x",len(ordinary),"ordinary roles")
    # Each session can open exactly its own home, even by direct URL.
    for role, token in roles.items():
        # Foreign identifiers refer to real, seeded outside-school rows.
        for resource,key in (("students","foreignLearner"),("grades","foreignGrade"),
                             ("subjects","outsideSubject"),("classes","otherClass")):
            assert int(records[key])>0
            request(f"{resource}/{records[key]}",token,403)
        for resource in ("students","teachers","grades","attendance","subjects","exams","assignments"):
            request(f"{resource}?school_id={outside_school}",token,403)
        for destination in roles:
            if destination != role:
                request("home/"+destination, token, 403)
        for path, permitted in {
            "dashboard/activity": set(),
            "help/assistant": set(roles)-{"student","driver"},
            "teachers": {"master","admin"},
            "grades": {"admin","teacher","master","student","parent"},
            "health-records": {"admin","student","parent"},
            "subjects": {"admin","teacher","master","student","parent"},
            "assignments": {"admin","teacher","master","student","parent"},
            "exams": {"admin","teacher","master","student","parent"},
        }.items():
            try:
                request(path, token, 200 if role in permitted else 403)
            except AssertionError as exc:
                raise AssertionError((role, path, exc.args)) from exc
        if role not in {"admin","master","teacher"}:
            request(f"teachers/{records['teacherProfiles'][0]}/associations",token,403)
        if role not in {"admin","master","teacher","student","parent"}:
            request(f"students/{records['linked'][0]}",token,403)
        if role in {"student","parent","driver","staff","teacher"}:
            for directory in ("users","schools","export/teachers/csv","export/health-records/pdf"):
                request(directory,token,403)
            request(f"settings/school/{home_school}",token,403)
        if role!="student":
            request("learner-sharing",token,403)
            request("learner-sharing",token,403,{"action":"share","grant":True},"POST")
    for forbidden in ("medical_info","emergency_contact"):
        assert forbidden not in request(f"students/{records['linked'][0]}", roles["master"])
    for teacher in records["teacherProfiles"]:
        profile = request(f"teachers/{teacher}", roles["admin"])
        assert profile["subjects"][0]["name"] == "Test subject"
        assert profile["classes"][0]["name"] == "Test class"

    for role in ("student", "parent"):
        token = roles[role]
        visible = request("assignments", token)
        assert {int(row["id"]) for row in visible["assignments"]} == {records["assignment"]}
        assert int(visible["pagination"]["total"]) == 1
        assert not request("assignments?status=draft", token)["assignments"]
        request(f"assignments/{records['draft']}", token, 403)
        assert request(f"assignments/{records['assignment']}", token)["status"] == "published"
    assert request(f"assignments/{records['draft']}", roles["teacher"])["status"] == "draft"
    for role in ("student", "parent"):
        token = roles[role]
        request("teachers", token, 403)
        for teacher_id in records["teacherProfiles"]:
            request(f"teachers/{teacher_id}", token, 403)
        request(f"assignments/{records['outOfClassAssignment']}", token, 403)
        request(f"exams/{records['unassignedExam']}", token, 403)
        assert {int(exam["id"]) for exam in request("exams", token)["exams"]} == {
            records["assignedExam"], records["otherSubjectExam"]}
        assert records["hiddenSubject"] not in {int(subject["id"]) for subject in request("subjects", token)}
        request(f"subjects/{records['hiddenSubject']}", token, 403)
        assert {int(route["id"]) for route in request("transport/routes", token)} == {records["ownRoute"]}
        assert "pickup_points" not in request(f"transport/routes/{records['ownRoute']}", token)
        request(f"transport/routes/{records['otherRoute']}", token, 403)
        request("transport/vehicles", token, 403)
        request(f"transport/vehicles/{records['ownVehicle']}", token, 403)
        request("dashboard/activity", token, 403)
    assert {int(row["id"]) for row in request("health-records", roles["parent"])} == set(records["visibleHealth"])
    assert {int(row["id"]) for row in request("health-records", roles["student"])} == {records["visibleHealth"][0]}
    for health_id in records["hiddenHealth"]:
        request(f"health-records/{health_id}", roles["parent"], 403)
    request("health-records", roles["teacher"], 403)
    request("teachers", roles["teacher"], 403)
    request("reports/core", roles["teacher"], 403)
    scoped=request("reports/workspace",roles["teacher"])
    assert {k for k,v in scoped["cards"]}=={"Students","Classes","Assignments","Exams","Average recorded grade"}
    assert dict(scoped["cards"])["Classes"]==1 and scoped["can_export"] is False
    request("reports/workspace?format=pdf",roles["teacher"],403)
    assert "/dashboard/reports" in request("auth/me",roles["teacher"])["navigation"]["pages"]
    request("reports/workspace?school=all",roles["teacher"],403)
    request(f"reports/workspace?school={outside_school}",roles["teacher"],403)
    request("reports/workspace?type=revenue",roles["teacher"],403)
    request("dashboard/activity", roles["master"], 403)
    request("dashboard/activity", roles["admin"], 403)
    request("dashboard/activity", roles["staff"], 403)
    request("dashboard/activity", roles["driver"], 403)
    assert {int(row["id"]) for row in request("transport/passengers", roles["driver"])} == {records["linked"][0]}
    request("transport/passengers", roles["parent"], 403)
    master=roles["master"]
    request(f"reports/workspace?school={home_school}",master)
    request("reports/workspace?school=all",master,403)
    request(f"reports/workspace?school={outside_school}",master,403)
    request(f"reports/workspace?school={home_school}&format=pdf",master,403)
    alerts=request("home/teacher",roles["teacher"])["blocks"]["checkins"]["data"]
    assert [int(a["student_id"]) for a in alerts if a.get("absences")]==[records["linked"][1]], alerts
    driver=roles["driver"]
    def route():
        return request("home/driver",driver)["blocks"]["route"]["data"]
    today=route()
    cmd={k:today[k] for k in ("date","route_id","vehicle_id","trip")}
    cmd["action"]="start"
    request("transport/trips",roles["student"],403,cmd,"POST")
    request("transport/trips",driver,409,dict(cmd,route_id=records["otherRoute"]),"POST")
    trip=request("transport/trips",driver,200,cmd,"POST")["trip"]
    request("transport/trips",driver,409,cmd,"POST")
    assert route()["trip"]==trip
    board=dict(cmd,action="board",trip=trip,stop=0,student_id=records["linked"][0])
    request("transport/trips",driver,422,dict(board,student_id=records["unlinked"]),"POST")
    request("transport/trips",driver,422,dict(board,stop=1),"POST")
    request("transport/trips",driver,422,dict(board,stop=9),"POST")
    request("transport/trips",driver,200,board,"POST")
    request("transport/trips",driver,409,board,"POST")
    assert route()["roster"][0]["stop_index"]==0
    request("transport/trips",driver,200,dict(cmd,action="finish",trip=trip),"POST")
    assert route()["trip"] is None
    request("transport/trips",driver,409,board,"POST")
    for platform in (owner, roles["owner"], roles["developer"], fixture["tokens"]["navigationDeveloper"]):
        for endpoint in ("students", "grades", "exams", "teachers", "health-records",
                         "academics/courses", "library/issues", "transport/routes", "admissions", "export/grades/csv"):
            request(endpoint, platform, 403)
    for developer in (roles["developer"], fixture["tokens"]["navigationDeveloper"]):
        request("health/detailed", developer)
        request("auth/impersonate", developer, 403, {"user_id": records["linked"][0]}, "POST")
    for role in ("parent", "teacher", "admin", "staff", "master", "owner", "developer"):
        assert request("help/assistant", roles[role])["available"]
        assert request("help/assistant", roles[role], 200,
                       {"question": "Hello", "chat_version": 2}, "POST")["source"] == "chat"
    for role in ("student","driver"):
        request("help/assistant", roles[role], 403)
    request("grades/1", roles["master"], 403, {}, "PUT")
    for endpoint in ("teachers", "staff", "library/books", "transport/routes"):
        request(endpoint + "/1", roles["master"], 403, {}, "DELETE")
    request(f"drivers/{records['otherDriver']}", roles["driver"], 403)
    for role in ("student", "driver"):
        token = fixture["tokens"]["learner" if role == "student" else "navigationDriver"]
        request("help/assistant", token, 403)
        request("help/assistant", token, 403, {"question": "How do I find my timetable?"}, "POST")
        request("help/assistant/public", token, 403, {"question": "How do I find my timetable?"}, "POST")
        request("help/assistant/autofill", token, 403, {"resource": "tasks", "field": "title"}, "POST")
    request("settings/school/" + str(fixture["profileSchools"][0]), roles["admin"])
    request("reports/workspace", roles["admin"])
    request("communication/delivery-status", roles["admin"])
    request("templates", roles["admin"])
    request("imports/students/preview", roles["admin"], 422, {"csv": ""}, "POST")
    request("messaging/send", roles["admin"], 503, {}, "POST")
    request("communication/bulk-send", roles["admin"], 503, {}, "POST")

    def learners(rows):
        return {int(row["student_id"]) for row in rows}

    parent = roles["parent"]
    student = roles["student"]
    first, second = records["linked"]
    linked = {first, second}
    assert learners(request("library/issues", parent)) == linked
    assert learners(request("library/issues", student)) == {first}
    request(f"students/{first}/associations", student, 403)
    request(f"students/{first}", roles["teacher"], 403, {"medical_info": "Fictional attempt"}, "PUT")
    results = request("grades", parent)
    assert learners(results) == linked and {float(row["percentage"]) for row in results} == {74,82}
    for path in ("grades", "attendance?date="):
        separator = "&" if "?" in path else "?"
        assert learners(request(path, parent)) == linked
        assert learners(request(path, student)) == {first}
        assert learners(request(f"{path}{separator}student_id={second}", parent)) == {second}
        request(f"{path}{separator}student_id={records['unlinked']}", parent, 403)
        assert linked | {records["unlinked"]} <= learners(request(path, roles["teacher"]))

    courses = request("academics/courses", parent)
    assert len(courses) == 1 and not int(courses[0]["can_manage"])
    course = request(f"academics/courses/{courses[0]['class_code']}", parent)
    assert {int(row["id"]) for row in course["assignments"]} == {records["assignment"]}
    assert {float(row["percentage"]) for row in course["results"]} == {74, 82}
    assert not course["can_manage"]
    teacher = roles["teacher"]
    materials=f"academics/courses/{courses[0]['class_code']}/materials"
    code="FG00123456789"
    listing=materials+"?subject_code="+code
    folders=request(listing,teacher)["folders"]
    assert len(folders)==6
    updated=folders+[dict(id="revision",name="Revision",parent="notes")]
    change=dict(subject_code=code,action="folders",previous=folders,folders=updated)
    request(materials,student,403,change,"POST")
    request(materials,teacher,200,change,"POST")
    request(materials,teacher,409,change,"POST")
    assert request(listing,student)["folders"]==updated
    def upload(name,blob,visibility,status):
        nonlocal checked
        fields=dict(action="upload",folder="revision",title=name,subject_code=code,visibility=visibility)
        data=b"".join(f'--sample\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k,v in fields.items())
        data+=f'--sample\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()+blob+b'\r\n--sample--\r\n'
        req=Request(f"{base}/api/{materials}",data=data,headers={"Authorization":"Bearer "+teacher,"Content-Type":"multipart/form-data; boundary=sample"})
        try:
            result=opener.open(req,timeout=12)
        except HTTPError as error:
            result=error
        with result:
            assert result.status==status,(name,result.status,json.load(result).get("message"))
            checked+=1
    upload("fake.pdf",b"not a pdf","visible",422)
    samples=material_samples()
    for name,release in zip(samples,["visible","2099-12-30T00:00:00.000Z","draft"]):
        upload(name,samples[name],release,200 if synthetic_scan else 503)
    assert len(request(listing,student)["items"])==int(synthetic_scan)
    if synthetic_scan:
        files={x["title"]:x["id"] for x in request(listing,teacher)["items"]}
        assert len(files)==3 and len(request(listing+"&preview=1",teacher)["items"])==1
        def tree():
            return request("home/student",student)["blocks"]["learning"]["data"]["growth"]
        before=tree()
        for title,item in files.items():
            url=listing+"&open="+str(item)
            if title!="note.pdf":
                request(url,student,403)
            else:
                with opener.open(Request(f"{base}/api/{url}",headers={"Authorization":"Bearer "+student}),timeout=12) as reply:
                    assert reply.read()==samples[title]
                    checked+=1
        after=tree()
        assert after["completed"]==before["completed"]+1 and after["total"]==before["total"]
        assert sum(int(x["opens"]) for x in request(listing,teacher)["items"])==1
        copy=dict(action="copy",id=files["note.pdf"],subject_code=code,folder="notes")
        request(materials,teacher,403,dict(copy,source_class="ZZ00123456789"),"POST")
        request(materials,teacher,200,copy,"POST")
        assert len(request(listing,student)["items"])==1
        assert len(request(listing,teacher)["items"])==4
        request(materials,teacher,200,dict(action="release",subject_code=code,id=files["audio.wav"],visibility="visible"),"POST")
        assert len(request(listing,student)["items"])==2
    admin=fixture["tokens"]["facilitator"]
    calendar="academics/calendar"
    request(calendar+"?year=2027",fixture["tokens"]["learner"],403)
    dates=request(calendar+"?year=2027",admin)["periods"]
    assert dates[2]["ends"]=="2027-09-22" and dates[3]["starts"]=="2027-10-05"
    request(calendar,admin,422,dict(year=2027,periods=[dates[0],dates[0],*dates[2:]]),"PUT")
    request(calendar,admin,200,dict(year=2027,periods=dates),"PUT")
    assert request(calendar+"?year=2027",admin)["saved"]
    time_path=materials.replace("/materials","/time")
    slot=dict(subject_code=code,academic_year=2027,term=1,room="Lab 1",start_time="09:00",end_time="10:00",day_of_week="tuesday")
    request(time_path,student,403,slot,"POST")
    request(time_path,teacher,200,slot,"POST")
    request(time_path,teacher,400,dict(slot,override_reason="not authorized"),"POST")
    request(time_path,teacher,200,dict(slot,term=2),"POST")
    other_slot=dict(slot,class_id=records["unassignedClass"],teacher_id=fixture["teacher"],subject_id=fixture["subject"])
    other_slot.pop("subject_code")
    request("timetable",admin,400,other_slot,"POST")
    request("timetable",admin,200,dict(other_slot,override_reason="Synthetic joint lesson"),"POST")
    request("timetable",admin,400,dict(other_slot,room="Lab 2",class_id=fixture["class"],term=2),"POST")
    assert not [row for row in request(time_path[:-5],student)["timetable"] if row["room"]=="Lab 1"]
    def summaries(token):
        return [note for note in request("notifications/sync",token,200,{},"POST") if note["type"]=="timetable"]
    assert summaries(student)==[]
    dates[0]["opens"]="2020-01-01"
    request(calendar,admin,200,dict(year=2027,periods=dates),"PUT")
    assert len([row for row in request(time_path[:-5],student)["timetable"] if row["room"]=="Lab 1"])==1
    first_digest=summaries(student)
    assert len(first_digest)==1 and not first_digest[0]["read"]
    assert summaries(student)==first_digest
    assert summaries(fixture["tokens"]["outsider"])==[]
    for day in ("wednesday","thursday"):
        request(time_path,teacher,200,dict(slot,day_of_week=day),"POST")
    changed=summaries(student)
    assert len(changed)==1 and changed[0]["id"]==first_digest[0]["id"] and all(day in changed[0]["message"] for day in ("Wednesday","Thursday"))
    request(f"notifications/{changed[0]['id']}/read",student,200,{},"POST")
    assert summaries(student)[0]["read"]
    request(time_path,teacher,200,dict(slot,day_of_week="friday"),"POST")
    assert sorted(x["read"] for x in summaries(student))==[False,True]
    care="learner-care"
    case=dict(action="save",learner=first,revision=0,consent=True,profile=dict(
        allergy="Synthetic peanut",severity="severe",actionPlan="Refer to fixture plan",doctor="Private sample doctor"))
    request(care,parent,422,dict(case,consent=False),"POST")
    request(care,parent,403,dict(case,learner=records["unlinked"]),"POST")
    request(care,parent,200,case,"POST")
    request(care,parent,409,case,"POST")
    for viewer in [admin,parent,student]:
        assert request(f"{care}?learner={first}",viewer)["profile"]["doctor"]=="Private sample doctor"
    for viewer in [teacher,driver]:
        alerts=request(care,viewer)
        assert len(alerts["alerts"])==1 and set(alerts["alerts"][0])=={"name","allergy","actionPlan"}
        assert "doctor" not in json.dumps(alerts)
        request(care,viewer,403,case,"POST")
    for viewer in [admin,teacher,driver]:
        assert request(care+'?indicators=1',viewer)=={'critical_ids':[int(first)]}
    active_staff=request(care,admin)["staff"]
    assert active_staff
    nurse=dict(action="nurse",target=int(active_staff[0]["user_id"]),grant=True)
    request(care,teacher,403,nurse,"POST")
    request(care,admin,200,nurse,"POST")
    request(care,admin,200,dict(nurse,grant=False),"POST")
    office=fixture["tokens"]["learner"]
    peers=request("chat/participants",office)
    assert peers and {p["role"] for p in peers} <= {"admin","teacher"}
    assert any(p["role"]=="teacher" for p in peers)
    educator=fixture["tokens"]["assignedTeacher"]
    uid=int(request("auth/me",educator)["id"])
    learner_id=int(request("auth/me",office)["id"])
    for handle in ("otherTeacher","navigationStaff"):
        member=fixture["tokens"][handle]
        assert learner_id not in {int(p["id"]) for p in request("chat/participants",member)}
        request("chat/threads",member,403,dict(participant_ids=[learner_id]),"POST")
    assert learner_id in {int(p["id"]) for p in request("chat/participants",educator)}
    card="chat/my-card"
    portrait=f"chat/teacher-photo/{uid}"
    for denied in roles.values():
        request(card,denied,403)
        request(card,denied,403,dict(hours="",share=False),"PUT")
        request(portrait,denied,403)
    request(card,office,403)
    request(card,admin,403)
    request(portrait,office,403)
    def contact():
        teachers=[p for p in request("chat/participants",office) if p["role"]=="teacher"]
        assert all(set(p)=={"id","first_name","last_name","role","hours","photo"} for p in teachers)
        return next(p for p in teachers if int(p["id"])==uid)
    assert not contact()["photo"]
    def upload_photo():
        data=(b'--fixture\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n'
              +material_samples()["diagram.png"]+b'\r\n--fixture--\r\n')
        req=Request(f"{base}/api/users/{uid}/avatar",data=data,headers={"Authorization":"Bearer "+educator,
            "Content-Type":"multipart/form-data; boundary=fixture"})
        with opener.open(req,timeout=12) as result:
            assert result.status==201
            return str(json.load(result)["data"]["id"])
    photo=upload_photo()
    assert request(card,educator)==dict(hours="",photo=photo,share=False)
    request(portrait,office,403)
    settings=dict(hours="Tuesday 14:00",share=True,photo=photo)
    request(card,educator,422,dict(settings,user_id=uid+1),"PUT")
    assert request(card,educator,200,settings,"PUT")==settings
    assert contact()["photo"] and contact()["hours"]==settings["hours"]
    request(portrait,fixture["tokens"]["outsider"],403)
    request(f"users/{uid}/avatar/{photo}",admin,403)
    request(f"uploads/download/{photo}",admin,403)
    with opener.open(Request(f"{base}/api/{portrait}",headers={"Authorization":"Bearer "+office}),timeout=12) as image:
        assert "no-store" in image.headers["Cache-Control"] and image.read().startswith(b"\x89PNG")
    request(card,educator,200,dict(settings,share=False),"PUT")
    request(portrait,office,403)
    request(card,educator,200,settings,"PUT")
    assert upload_photo()!=photo
    request(portrait,office,403)
    request(card,educator,409,settings,"PUT")
    assert not contact()["photo"]
    other_id=int(request("auth/me",fixture["tokens"]["peer"])["id"])
    request("chat/threads",office,403,dict(participant_ids=[other_id]),"POST")
    adult=fixture["tokens"]["outsider"]
    guardian=fixture["tokens"]["outsideGuardian"]
    if "inbox:care" in request("auth/me",adult)["navigation"]["actions"]:
        raise AssertionError("Health pilot escaped IEOSUIA")
    request(care,adult,403)
    request(care,guardian,403)
    request(care,adult,403,dict(action="share",learner=first,target=1,grant=True),"POST")
    # Tertiary consent remains enforceable even when clinical features are off.
    assert "inbox:sharing" in request("auth/me",adult)["navigation"]["actions"]
    sharing="learner-sharing"
    assert not request("grades",guardian)
    request(f"grades/{records['foreignGrade']}",guardian,403)
    links=request(sharing,adult)
    assert links["links"] and not links["learners"] and not links["alerts"]
    link=links["links"][0]
    share=dict(action="share",learner=int(link["student_id"]),target=int(link["parent_id"]),grant=True)
    request(sharing,adult,403,dict(share,action="save"),"POST")
    request(sharing,adult,403,dict(share,learner=first),"POST")
    request(sharing,adult,422,dict(share,grant="false"),"POST")
    request(sharing,adult,200,share,"POST")
    assert learners(request("grades",guardian))=={share["learner"]}
    assert int(request(f"grades/{records['foreignGrade']}",guardian)["student_id"])==share["learner"]
    request(care,guardian,403)
    request(sharing,adult,200,dict(share,grant=False),"POST")
    assert not request("grades",guardian)
    request(f"grades/{records['foreignGrade']}",guardian,403)
    tools="school-announcements/tools"
    template=dict(action="save",kind="template",title="Fixture template",details="In-app only")
    request(tools,student,403,template,"POST")
    request(tools,admin,200,template,"POST")
    request(tools,admin,200,dict(template,kind="draft"),"POST")
    saved=request("school-announcements",admin)["saved"]
    assert len(saved)==2 and not request("school-announcements",teacher)["saved"]
    request(tools,admin,200,dict(action="remove",id=saved[0]["id"]),"POST")
    assert len(request("school-announcements",admin)["saved"])==1
    target=dict(audience="class",target=str(fixture["class"]))
    request(tools,teacher,403,dict(action="preview",audience="school"),"POST")
    assert request(tools,teacher,200,dict(target,action="preview"),"POST")["count"]>0
    code="a"*32
    request("school-announcements",teacher,201,dict(target,notice_code=code,title="Synthetic class",details="Ready"),"POST")
    assert any(n["notice_code"]==code for n in request("school-announcements",student)["notices"])
    request("school-announcements/"+code+"/acknowledge",student,200,{},"POST")
    request(tools,teacher,200,dict(action="remind",notice_code=code),"POST")
    request(tools,teacher,409,dict(action="remind",notice_code=code),"POST")
    for i,mode in enumerate(("none","confirm","quick","open")):
        code=f"{i+800:032x}"
        post=dict(notice_code=code,title="Fixture "+mode,details="Synthetic exercise",audience="school",reply_mode=mode)
        if mode=="quick":
            request("school-announcements",admin,422,dict(post,reply_options=["Yes","yes"]),"POST")
            post["reply_options"]=["Yes","No"]
        request("school-announcements",admin,201,post,"POST")
        path=f"school-announcements/{code}/acknowledge"
        report=path+"ments"
        request(report,student,403)
        request(path,fixture["tokens"]["outsider"],403,{},"POST")
        if mode=="none":
            request(path,student,403,{},"POST")
            assert not request(report,admin)["recipients"]
            continue
        if mode=="quick": request(path,student,422,dict(answer="Maybe"),"POST")
        reply={} if mode=="confirm" else dict(answer="Yes" if mode=="quick" else "Private question")
        request(path,student,200,reply,"POST")
        if mode!="open": request(path,student,200,reply,"POST")
        rows=request(report,admin)["recipients"]
        assert len(rows)==1
        if mode=="quick":
            assert rows[0]["choice"]=="Yes"
            summary=request(report,admin)["summary"]
            assert summary["counts"]=={"Yes":1} and summary["waiting"]>0
            request(path,student,409,dict(answer="No"),"POST")
        if mode=="open":
            assert rows[0]["thread"][0]["body"]=="Private question"
            response=dict(recipient_id=int(rows[0]["user_id"]),answer="Private response")
            request(path,teacher,403,response,"POST")
            request(path,admin,200,response,"POST")
            def conversation(token):
                return next(n for n in request("school-announcements",token)["notices"] if n["notice_code"]==code)["thread"]
            assert [r["body"] for r in conversation(student)]==["Private question","Private response"]
            assert conversation(teacher)==[]
            assert len(request(report,admin)["recipients"])==1
    assert all("portraits" not in row for row in request("academics/courses",student))
    portraits=request("academics/courses",teacher)[0]["portraits"]
    assert 0<len(portraits)<=5 and all(type(x)==int and 0<=x<10 for x in portraits)
    guide_path=f"academics/courses/{courses[0]['class_code']}/guide"
    example=next(m for m in course["modules"] if m["name"].startswith("CSC111"))
    sample=request(guide_path+"?subject_code="+example["subject_code"],student)
    assert sample["guide"]["examPass"]==40 and not sample["editable"]
    body=dict(sample["guide"],subject_code="FG00123456789",about="Synthetic class guide")
    request(guide_path,student,403,body,"PUT")
    request(guide_path,teacher,422,dict(body,exam=30),"PUT")
    request(guide_path,teacher,403,dict(body,subject_code="HI00123456789"),"PUT")
    assert request(guide_path,teacher,200,body,"PUT")["editable"]
    assert request(guide_path+"?subject_code=FG00123456789",student)["guide"]["about"]==body["about"]
    exams = request("exams?limit=1", teacher)
    assert int(exams["pagination"]["total"]) == 2
    exams = {int(row["id"]): row for row in request("exams", teacher)["exams"]}
    assert set(exams) == {records["assignedExam"], records["otherSubjectExam"]}
    assert int(exams[records["assignedExam"]]["can_enter_marks"]) == 1
    assert int(exams[records["otherSubjectExam"]]["can_enter_marks"]) == 0
    assert records["unassignedExam"] in {int(row["id"]) for row in request("exams", roles["admin"])["exams"]}
    assert not request(f"exams/{records['otherSubjectExam']}", teacher)["results"]
    assert exams[records["otherSubjectExam"]]["results_count"] is None
    request(f"grades/{records['otherSubjectMark']}", teacher, 403)
    assert records["otherSubjectMark"] not in {int(grade["id"]) for grade in request("grades", teacher)}
    request(f"exams/{records['assignedExam']}", teacher)
    request(f"exams/{records['assignedExam']}", teacher, body={"instructions": "Allowed fixture edit"}, method="PUT")
    assert request(f"exams/{records['assignedExam']}", teacher)["instructions"] == "Allowed fixture edit"
    foreign_exam = f"exams/{records['unassignedExam']}"
    request(foreign_exam, teacher, 403)
    request(foreign_exam, teacher, 403, {"name": "Denied preview edit"}, "PUT")
    request(foreign_exam + "/marks", teacher, 403, {"marks": []}, "POST")

    exam=exams[records["assignedExam"]]
    created=request("grades",teacher,(200,201),dict(student_id=first,subject_id=exam["subject_id"],class_id=exam["class_id"],marks_obtained=83,percentage=83,remarks="Release fixture"),"POST")
    path=f"grades/{created['id']}"
    revision=created["pending_review"]
    for viewer in (student,parent):
        assert not any(str(row["id"])==str(created["id"]) for row in request("grades",viewer))
        request(path,viewer,403)
    request(path,teacher,409,dict(release="outdated"),"PUT")
    request(path,teacher,200,dict(release=revision),"PUT")
    assert float(request(path,student)["percentage"])==83
    request(path,teacher,409,dict(release=revision),"PUT")
    assignment = records["assignment"]
    request(f"assignments/{assignment}/submit", student, (200,201),
            {"student_id": first, "submission_text": "Isolated role regression answer"}, "POST")
    student_record = request("students", roles["admin"], 201,
                             {"first_name": "Audit fixture", "last_name": "Learner"}, "POST")
    student_id = int(student_record["id"])
    path = f"students/{student_id}"
    assert request(path, roles["admin"])["grade"] == "Grade 1"
    request(path, roles["admin"], body={"last_name": "Updated"}, method="PUT")
    request(path, roles["admin"], method="DELETE")
    assert request(path, roles["admin"])["status"] == "inactive"

    request("dashboard/activity?limit=100", roles["developer"], status=403)
    request("dashboard/activity?limit=100", roles["owner"], status=403)
    logs = request("dashboard/activity?limit=100", owner)
    entries = [row for row in logs if row["entity_type"] == "student" and str(row["record"]) == str(student_id)]
    assert {row["action"] for row in entries} == {"student_create","student_update","student_delete"}
    assert any(row["action"] == "student_update" and row["record"] == "STU2026ABCDEF0123" for row in logs)
    assert all(row["record"] != "STU2026ABCDEF0124" for row in logs)
    assert any(row["action"] == "Action not recorded" for row in logs)
    assert all("details" not in row for row in logs)
    assert all(row["action_label"] and row["entity_label"] and row["record_label"] and row["user_name"] for row in logs)
    if __import__('os').environ.get('ACADEMIXY_TEST_REPORT_POLICY')=='1':
        workspace = request("auth/open-school", owner, 200, {"school_id": home_school}, "POST")["token"]
        for enabled in [False,True]:
            request('governance/onboarding',workspace,200,dict(role_permissions={'teacher':{'academics':enabled,'finance':False}}),'PUT')
            request('reports/workspace',roles['teacher'],200 if enabled else 403)
            assert ('/dashboard/reports' in request('auth/me',roles['teacher'])['navigation']['pages'])==enabled
            request('reports/workspace?type=revenue',roles['teacher'],403)
            request('reports/core',roles['teacher'],403)
        assert 'delete:/students' not in request('auth/me',roles['admin'])['navigation']['actions']
    # Exercise the existing school selector separately from foreign path IDs.
    # CoreScope, ModuleScope and ApplicationContractScope guard these selectors.
    resources=set("students teachers parents staff drivers classes subjects exams assignments tasks timetable attendance health-records discipline events alumni admissions schools users rooms library transport settings reports uploads upload dashboard analytics grades export contacts contact-groups".split())
    boundaries=sorted((verb,pattern) for verb,pattern in methods if pattern.split('/')[0] in resources
                      and not pattern.startswith(("export/invoices/","reports/financial")))
    more=set('school-invitations integrations staffs imports opportunities assist chat templates communication logs pdf messages tutorials branding notifications governance school-governance role-management campaigns'.split())
    extra={(v,p.replace('{resource}','students')) for v,p in methods if p.split('/')[0] in more
           and p not in ('pdf/invoice/{id}','campaigns/{id}/send','communication/bulk-send')}
    code='a'*32
    for verbs,patterns in [
        ('GET',['home/'+role for role in ordinary]+['admission-conversations','school-announcements/'+code+'/attachment',
            'school-announcements/'+code+'/acknowledgements','school-notices/'+code+'/roster','school-notices/'+code+'/history',
            'learning/library/'+code+'/download','academics/courses','academics/recordings/'+code,
            'academics/courses/YZ00123456789','academics/courses/YZ00123456789/cover-search']),
        ('GET POST',['help/assistant','learner-care','learner-sharing','school-announcements','guardian-requests',
            'school-notices','academics/quizzes','learning/library','learning/classrooms','academics/quizzes/'+code+'/review',
            'admission-conversations/1/messages','academics/courses/YZ00123456789/materials']),
        ('GET PUT',['learning/progress/1','academics/calendar','academics/quizzes/'+code,
            'admission-conversations/1/participants','academics/courses/YZ00123456789/guide']),
        ('PUT',['learning/library/'+code+'/like','academics/courses/YZ00123456789/cover']),
        ('POST',['help/assistant/autofill','school-announcements/tools','school-announcements/'+code+'/acknowledge',
            'guardian-requests/'+code+'/review','learning/assessment-draft','academics/quizzes/import']+
            ['school-notices/'+code+'/'+x for x in ('respond','cancel','correct')]+
            ['academics/quizzes/'+code+'/'+x for x in ('publish','attempt','suggest')]+
            ['academics/courses/YZ00123456789/'+x for x in ('module','time','recording')])]:
        extra.update((v,p) for v in verbs.split() for p in patterns)
    for action in ('join','roster','remove','status','end'):
        extra.add(('GET' if action in ('roster','status') else 'POST','learning/classrooms/acx-'+code+'/'+action))
    boundaries=sorted(set(boundaries)|extra)
    assert len(boundaries)>=399 and ('GET','messages') not in boundaries
    failures=[]
    for name,token in ordinary.items():
        guard()
        for verb,pattern in boundaries:
            path=re.sub(r'\{[^}]+\}',str(records['foreignLearner']),pattern.replace("{role}",name).replace("{type}","student"))
            selector={"school_id":outside_school}
            if verb=="GET": path+=f"?school_id={outside_school}"
            try:
                request(path,token,403,None if verb=="GET" else selector,verb)
            except (AssertionError,json.JSONDecodeError) as error:
                failures.append((name,verb,pattern,str(error)[:100]))
    print("Foreign school selector checks",len(boundaries),"paths x",len(ordinary),"ordinary roles")
    assert not failures,(len(failures),failures[:12])
    check_approval_boundary(request,fixture,owner,home_school,records)
    return checked, roles


def check_extended_tertiary_consent(request,care,adult,guardian):
    link=request(care,adult)["links"][0]
    share=dict(action="share",learner=int(link["student_id"]),target=int(link["parent_id"]),grant=True)
    assert not request(care,guardian)["learners"]
    assert not request("grades",guardian)
    request(care,adult,200,share,"POST")
    assert len(request(care,guardian)["learners"])==1
    assert {int(g["student_id"]) for g in request("grades",guardian)}=={share["learner"]}
    request(care,adult,200,dict(share,grant=False),"POST")
    assert not request(care,guardian)["learners"]
    assert not request("grades",guardian)


def check_nested_ownership(request,fixture,roles,opener,base):
    """Use actual records and omit school selectors. No external transport."""
    r=fixture["roleFindings"]
    tokens=fixture["tokens"]
    assert urlsplit(base).hostname=="127.0.0.1"
    school_roles=("learner","guardian","assignedTeacher","navigationStaff","navigationDriver",
                  "fixtureMaster","facilitator","owner","navigationDeveloper")
    home,away=fixture["profileSchools"]
    foreign=r["foreignUserCode"]
    assert len(foreign)==13 and r["guardian"] and r["outsideGuardian"]
    for handle in school_roles:
        actor=tokens[handle]
        for method,route,body in [
            ("GET",f"settings/school/{away}/readiness",None),
            ("POST",f"settings/school/{away}/logo",{}),
            ("DELETE",f"settings/school/{away}/logo",{}),
            ("GET","schools/a0123456789ab",None),
            ("GET","schools/a0123456789ab/stats",None),
            ("PUT","schools/a0123456789ab",dict(name="Access denied")),
            ("DELETE","schools/a0123456789ab",{}),
            ("GET",f"users/{foreign}",None),
            ("PUT",f"users/{foreign}",dict(first_name="Access denied")),
            ("DELETE",f"users/{foreign}",{}),
            ("GET",f"users/{foreign}/schools",None),
            ("POST",f"users/{foreign}/schools",dict(school_id=home)),
            ("DELETE",f"users/{foreign}/schools/a0123456789ab",{}),
            ("POST",f"users/{foreign}/roles",dict(role_id=1)),
            ("DELETE",f"users/{foreign}/roles/1",{}),
            ("POST",f"parents/{r['guardian']}/link-student",dict(student_id=r["foreignLearner"],relation="guardian")),
            ("DELETE",f"parents/{r['guardian']}/unlink-student/{r['foreignLearner']}",{}),
            ("DELETE",f"parents/{r['outsideGuardian']}/unlink-student/{r['foreignLearner']}",{}),
        ]:
            request(route,actor,403,body,method)
        t=r["targets"]
        for prefix in ("templates","settings/custom-fields","invoices","role-management/roles","contacts"):
            for method in ("PUT","DELETE"):
                request(f"{prefix}/{t[prefix]}",actor,503 if prefix=="invoices" and (method!="DELETE" or handle not in ("owner","navigationDeveloper")) else 403,{},method)
        for route in (f"payments/{t['payments']}/refund",f"contacts/{t['contacts']}/opt-out",f"campaigns/{t['campaigns']}/prepare-recipients",
                      f"invoices/{t['invoices']}/issue",f"invoices/{t['invoices']}/void"):
            request(route,actor,503 if route.startswith(("payments/","invoices/")) and not (route.endswith("/issue") and handle in ("owner","navigationDeveloper")) else 403,{},"POST")
        for method in ("POST","DELETE"):
            request(f"contact-groups/{t['group']}/contacts/{t['contacts']}",actor,403,{},method)
        request(f"campaigns/{t['campaigns']}",actor,403,{},"DELETE")
        request(f"settings/security/{away}",actor,403,dict(session_timeout=20),"PUT")
        for method,action in (("POST","module"),("POST","time"),("PUT","guide"),("POST","materials"),("PUT","cover"),("GET","materials"),("GET","guide")):
            request("academics/courses/YZ00123456789/"+action,actor,403,
                    None if method=="GET" else dict(subject_code="HI00123456789"),method)
        for method,suffix in [("POST",""),("DELETE","/QA00123456789")]:
            request(f"role-management/users/{foreign}/roles"+suffix,actor,403,dict(role_code="QA00123456789"),method)
    # Test private media storage with a tiny synthetic MP4 container. No capture or provider.
    module="FG00123456789"
    course="academics/courses/"+fixture["code"]
    for who in ("learner","guardian","navigationStaff","navigationDriver","owner","navigationDeveloper","otherTeacher","outsider"):
        request(course+"/recording",tokens[who],403,dict(title="Denied",subject_code=module),"POST")
    sample_mp4=bytes.fromhex("000000186674797069736f6d0000020069736f6d6d703431000000086d646174")
    boundary="AcademicRecordingFixture"
    media=(f'--{boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nSynthetic file\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="subject_code"\r\n\r\n{module}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="recording"; filename="fixture.mp4"\r\n'
        "Content-Type: video/mp4\r\n\r\n").encode()+sample_mp4+f"\r\n--{boundary}--\r\n".encode()
    with opener.open(Request(f"{base}/api/{course}/recording",data=media,headers={"Authorization":"Bearer "+tokens["assignedTeacher"],
                     "Content-Type":"multipart/form-data; boundary="+boundary}),timeout=12) as result:
        assert result.status==201
        path="academics/recordings/"+json.load(result)["data"]["code"]
    for who in school_roles+("outsider","otherTeacher"):
        if who in ("learner","assignedTeacher","facilitator","fixtureMaster"):
            with opener.open(Request(f"{base}/api/{path}",headers={"Authorization":"Bearer "+tokens[who]}),timeout=12) as result:
                assert result.status==200 and result.read()==sample_mp4
        else:
            request(path,tokens[who],403)
    assignment=r["assignment"]
    doc=f"assignments/{assignment}/submission-document/{r['peerSubmission']}"
    grade=f"assignments/submissions/{r['peerSubmission']}/grade"
    notice=f"notifications/{r['ownNotification']}"
    def pdf(route,token):
        with opener.open(Request(f"{base}/api/{route}",headers={"Authorization":"Bearer "+token}),timeout=12) as result:
            assert result.status==200 and b"Synthetic ownership fixture" in result.read()
    for handle in school_roles+("outsider","otherTeacher","peer"):
        actor=tokens[handle]
        if handle!="learner":
            request(notice+"/read",actor,403,{},"POST")
            request(notice,actor,403,{},"DELETE")
        if handle in ("learner","guardian","facilitator","fixtureMaster"):
            pdf(doc,actor)
        else:
            request(doc,actor,403)
        if handle!="facilitator":
            request(grade,actor,403,dict(marks_obtained=2),"POST")
        for route in ("documents","incidents"):
            if handle not in ("facilitator","fixtureMaster"):
                path=f"drivers/{r['driver']}/{route}"
                request(path,actor,403)
                request(path,actor,403,{},"POST")
    library=f"learning/library/{r['lessonFile']}"
    attachment=f"school-announcements/{r['noticeFile']}/attachment"
    for action in ("acknowledgements","acknowledge"):
        report=attachment.replace("attachment",action)
        request(report,tokens["outsideAdmin"],403,{} if action=="acknowledge" else None,"POST" if action=="acknowledge" else "GET")
    for handle in school_roles+("otherTeacher","outsider"):
        actor=tokens[handle]
        if handle in ("learner","assignedTeacher","facilitator","fixtureMaster"):
            pdf(library+"/download",actor)
        else:
            request(library+"/download",actor,403)
            request(library+"/like",actor,403,dict(liked=True),"PUT")
        if handle in ("outsider","navigationDeveloper","owner"):
            request(attachment,actor,403)
        else:
            pdf(attachment,actor)
    data=(b'--fixtureownership123456789\r\nContent-Disposition: form-data; name="access_level"\r\n\r\nschool\r\n'
          b'--fixtureownership123456789\r\nContent-Disposition: form-data; name="file"; filename="test.pdf"\r\nContent-Type: application/pdf\r\n\r\n'
          b'%PDF-1.4\n% Synthetic ownership fixture\n%%EOF\n\r\n--fixtureownership123456789--\r\n')
    upload=f"uploads/document/student/{r['linked'][0]}"
    with opener.open(Request(f"{base}/api/{upload}",data=data,headers={"Authorization":"Bearer "+tokens["facilitator"],
              "Content-Type":"multipart/form-data; boundary=fixtureownership123456789"}),timeout=12) as result:
        file_id=int(json.load(result)["data"]["url"].split("/")[-1])
    for handle in school_roles+("otherTeacher","outsider"):
        actor=tokens[handle]
        for route in ("file","download"):
            path=f"uploads/{route}/{file_id}"
            if handle in ("facilitator","fixtureMaster","assignedTeacher"):
                pdf(path,actor)
            else:
                request(path,actor,403)
        if handle!="facilitator":
            request(f"uploads/{file_id}",actor,403,{},"DELETE")
    pdf(f"uploads/download/{file_id}",tokens["facilitator"])
    for actor,kind,target in ((tokens["learner"],"assignment",r["draft"]),
                              (roles["teacher"],"exam",r["otherSubjectExam"]),
                              (roles["teacher"],"assignment",r["outOfClassAssignment"])):
        for route in ("entity","documents"):
            request(f"uploads/{route}/{kind}/{target}",actor,403)
        for route in ("photo","document","multiple"):
            request(f"uploads/{route}/{kind}/{target}",actor,403,{},"POST")
    pdf(doc,roles["teacher"])
    request(doc.replace(f"/{assignment}/",f"/{r['draft']}/"),roles["teacher"],403)
    request(grade,roles["teacher"],200,dict(marks_obtained=14),"POST")
    rows=request(f"assignments/{assignment}/submissions",tokens["learner"])["submissions"]
    assert len(rows)==1 and rows[0]["marks_obtained"] is None
    saved=request(f"assignments/{assignment}/submissions",roles["teacher"])["submissions"]
    revision=next(row["pending_review"] for row in saved if int(row["id"])==int(r["peerSubmission"]))
    request(grade,roles["admin"],403,dict(release=revision),"POST")
    request(grade,roles["teacher"],409,dict(release="old"),"POST")
    request(grade,roles["teacher"],200,dict(release=revision),"POST")
    rows=request(f"assignments/{assignment}/submissions",tokens["learner"])["submissions"]
    assert len(rows)==1 and float(rows[0]["marks_obtained"])==14
    request(notice+"/read",tokens["learner"],200,{},"POST")
    request(notice,tokens["learner"],200,{},"DELETE")
    for handle in ("learner","guardian","otherTeacher","navigationStaff","navigationDriver","owner","navigationDeveloper","outsider"):
        token=tokens[handle]
        target=r["linked"][0]
        for route in ("entity","documents"):
            request(f"uploads/{route}/student/{target}",token,403)
        for route in ("photo","document","multiple"):
            request(f"uploads/{route}/student/{target}",token,403,{},"POST")
        for route in ("upload","uploads/file","uploads/batch"):
            request(route,token,403,dict(entity_type="student",entity_id=target),"POST")
    # Existing valid conversations must not be readable or writable by a third party.
    uid=request("auth/me",tokens["assignedTeacher"])["id"]
    tid=request("chat/threads",tokens["learner"],200,dict(participant_ids=[uid]),"POST")["thread_id"]
    thread=f"chat/threads/{tid}"
    for handle in school_roles+("peer","outsider","otherTeacher"):
        token=tokens[handle]
        if handle in ("learner","assignedTeacher"):
            request(thread+"/messages",token)
        else:
            request(thread+"/messages",token,403)
            request(thread+"/messages",token,403,dict(message="Synthetic denial check"),"POST")
        request(thread+"/academic-report",token,403,dict(learner_id=r["linked"][0],term=1,year=2026),"POST")
    assert request(thread+"/messages",tokens["learner"])==[]
    for handle in school_roles:
        actor=tokens[handle]
        application=f"admission-conversations/{r['foreignRows']['admissions']}"
        for verb,route,body in [("GET",application+"/messages",None),
                                ("POST",application+"/messages",dict(message="Synthetic scope check")),
                                ("GET",application+"/participants",None),
                                ("PUT",application+"/participants",dict(applicant_user_id=uid)),
                                ("GET",f"learning/progress/{r['outsideSubject']}",None),
                                ("PUT",f"learning/progress/{r['outsideSubject']}",dict(failing_below=50,attention_below=65,minimum_results=2))]:
            request(route,actor,403,body,verb)


def check_approval_boundary(request,fixture,owner,home_school,records):
    # Last so ownership checks do not change the policy for earlier cases.
    review="governance/deletion-requests"
    leader=request("auth/open-school",owner,200,{"school_id":home_school},"POST")["token"]
    request("governance/onboarding",leader,200,dict(deletion_approver_role="owner"),"PUT")
    before=request(review,leader)["requests"]
    admin=fixture["tokens"]["facilitator"]
    request(f"students/{records['foreignLearner']}",admin,403,{},"DELETE")
    assert request(review,leader)["requests"]==before
    request(f"students/{records['linked'][0]}",admin,409,{},"DELETE")
    pending=[x for x in request(review,leader)["requests"] if x not in before]
    assert len(pending)==1 and pending[0]["status"]=="pending"
    for who in ("learner","guardian","assignedTeacher","navigationStaff","navigationDriver","facilitator","fixtureMaster","navigationDeveloper","outsider"):
        for choice in ("approve","reject"):
            request(f"{review}/{pending[0]['id']}/{choice}",fixture["tokens"][who],403,dict(reason="Synthetic rejection"),"POST")
    request(f"{review}/{pending[0]['id']}/reject",leader,200,dict(reason="Synthetic rejection"),"POST")


def check_workflow_ownership(request,fixture):
    """Exercise controller-dispatched routes on fresh records in the browser fixture."""
    tokens=fixture["tokens"]
    admin=tokens["facilitator"]
    guardian=tokens["guardian"]
    teacher=tokens["assignedTeacher"]
    student=tokens["learner"]
    csv="first_name,last_name\nSynthetic,Receipt\n"
    for directory,fields in (("students",dict(csv=csv)),("workbook",dict(sections=dict(students=csv)))):
        prefix="imports/"+directory
        preview=request(prefix+"/preview",admin,200,fields,"POST")
        assert preview["valid"],preview.get("errors")
        key=preview["token"]
        receipt=prefix+"/operations/"+key
        for who in ("learner","guardian","assignedTeacher","navigationStaff","navigationDriver","fixtureMaster","owner","navigationDeveloper","outsideAdmin"):
            request(receipt,tokens[who],403)
            request(prefix+"/commit",tokens[who],403,dict(token=key),"POST")
        assert request(receipt,admin)["outcome"]=="PREVIEWED"
    child=fixture["studentCodes"]["learner"]
    course=fixture["code"]
    code="d"*32
    request("guardian-requests",guardian,201,dict(request_code=code,student_code=child,
            kind="absence",absence_date="2026-12-02",note="Synthetic appointment"),"POST")
    review=f"guardian-requests/{code}/review"
    decision=dict(decision="declined",review_note="Synthetic review")
    denied=("learner","guardian","assignedTeacher","navigationStaff","navigationDriver","navigationDeveloper","owner")
    for who in denied:
        request(review,tokens[who],403,decision,"POST")
    request(review,tokens["outsideAdmin"],403,decision,"POST")
    request(review,admin,200,decision,"POST")

    request("school-notices",teacher,201,dict(notice_code=code,title="Synthetic trip",details="Synthetic only",
            class_code=course,reply_by="2099-10-10",event_date="2099-10-15"),"POST")
    notice=f"school-notices/{code}"
    response=dict(student_code=child,decision="approved")
    for who in ("learner","guardian","navigationStaff","navigationDriver","navigationDeveloper","owner","otherTeacher","outsideAdmin"):
        for verb,action,body in (("GET","roster",None),("GET","history",None),
                ("POST","cancel",dict(reason="Synthetic cancellation")),
                ("POST","correct",dict(response,reason="Synthetic correction",revision=0))):
            request(notice+"/"+action,tokens[who],403,body,verb)
    request(notice+"/respond",guardian,403,dict(response,student_code=fixture["studentCodes"]["peer"]),"POST")
    request(notice+"/respond",guardian,200,response,"POST")
    request(notice+"/roster",teacher)

    body=dict(class_code=course,subject_code="FG00123456789",title="Synthetic ownership quiz",minutes=10,
              questions=[dict(type="boolean",prompt="Is four even?",marks=1,key=True)])
    quiz="academics/quizzes/"+request("academics/quizzes",admin,200,body,"POST")["code"]
    for who in ("learner","guardian","navigationStaff","navigationDriver","navigationDeveloper","owner","otherTeacher","outsider"):
        for verb,suffix,payload in (("PUT","",body),("POST","/publish",{}),("GET","/review",None),("POST","/review",{})):
            request(quiz+suffix,tokens[who],403,payload,verb)
    request(quiz+"/publish",teacher,200,{},"POST")
    for who in ("assignedTeacher","otherTeacher","guardian","navigationStaff","navigationDriver","owner","navigationDeveloper","facilitator","fixtureMaster","outsider"):
        request(quiz+"/suggest",tokens[who],403,{},"POST")
    request(quiz+"/attempt",tokens["outsider"],403,dict(action="start"),"POST")
    assert "questions" not in request(quiz,student)
    opened=request(quiz+"/attempt",student,200,dict(action="start"),"POST")
    assert "key" not in opened["questions"][0]

    rooms="learning/classrooms"
    room=rooms+"/"+request(rooms,admin,201,dict(class_code=course,title="Synthetic",minutes=10),"POST")["room"]
    for who in ("guardian","navigationStaff","navigationDriver","navigationDeveloper","owner","otherTeacher"):
        for verb,action in (("GET","roster"),("GET","status"),("POST","join"),("POST","end"),("POST","remove")):
            request(room+"/"+action,tokens[who],403,None if verb=="GET" else {},verb)
    request(room+"/end",student,403,{},"POST")
    request(room+"/end",admin,200,{},"POST")
