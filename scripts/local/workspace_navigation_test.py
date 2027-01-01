"""Exercise the navigation contract against the disposable PHP/MariaDB fixture."""
import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROLE_TOKENS = {
    "owner": "owner", "master": "governanceMaster", "admin": "facilitator",
    "developer": "navigationDeveloper", "teacher": "assignedTeacher", "staff": "navigationStaff",
    "driver": "navigationDriver", "student": "learner", "parent": "guardian",
}

def check_navigation(base, fixture, profile_only=False):
    checked = 0
    tokens = fixture["tokens"]
    expect_denied = {401, 403, 404}
    profiles = {}
    def request(path, token, codes=(200,), body=None, method=None):
        nonlocal checked
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(base + "/api" + path, headers=headers,
                      data=None if body is None else json.dumps(body).encode(), method=method)
        try:
            response = urlopen(req, timeout=5)
        except HTTPError as error:
            response = error
        with response:
            raw = response.read()
            assert response.status in codes, f"{path}: got {response.status}, expected {codes}: {raw[:250]!r}"
            checked += 1
            if response.headers.get("Content-Type", "").startswith("application/json"):
                return json.loads(raw)

    auth_paths = {
        "students": "/students", "teachers": "/teachers", "parents": "/parents",
        "staff": "/staff", "drivers": "/drivers", "schools": "/schools", "school-groups": "/school-groups",
        "admissions": "/admissions", "classes": "/classes", "subjects": "/subjects", "grades": "/grades",
        "exams": "/exams", "assignments": "/assignments", "timetable": "/timetable", "attendance": "/attendance",
        "library": "/library/books", "transport": "/transport/routes", "health": "/health-records",
        "discipline": "/discipline", "events": "/events", "school-inbox": "/school-announcements",
        "opportunities": "/opportunities", "alumni": "/alumni", "notifications": "/notifications",
        "tasks": "/tasks", "activity/full": "/dashboard/activity", "templates": "/templates",
        "notification-logs": "/logs/sms", "invoices": "/invoices", "payments": "/payments",
    }
    reports = {"reports": "school", "subscriptions": "plans", "customers": "customers",
               "analytics/revenue": "revenue", "analytics/growth": "growth", "analytics/health": "health"}
    communications = {"": "/communication/delivery-status", "/contacts": "/contacts", "/campaigns": "/campaigns",
                      "/files": "/uploads/user", "/library": "/learning/library", "/onboarding": "/tutorials/progress",
                      "/credits": "/credits/balance"}
    auth_paths = {"/dashboard/" + page: endpoint for page, endpoint in auth_paths.items()}
    auth_paths.update({"/dashboard/" + page: "/reports/workspace?type=" + kind for page, kind in reports.items()})
    auth_paths.update({"/communications" + page: endpoint for page, endpoint in communications.items()})
    auth_paths.update({"/dashboard/"+name:"/operations/"+path for name,path in {
        "school-setup":"setup", "organisation":"organisation", "work-reports":"report-options",
        "communication-credits":"credits", "create-user":"members", "meetings":"meetings",
        "communications-centre":"communications", "work-documents":"employment/files",
        "my-family":"family", "employment":"employment"}.items()})
    auth_paths["/dashboard/classroom"] = "/learning/library"
    auth_paths["/dashboard/bulk-messaging"] = "/communication/delivery-status"

    request("/auth/me", None, expect_denied)
    for mode in ("normal", "test"):
        for role, handle in ROLE_TOKENS.items():
            token = tokens[handle] if mode == "normal" else request("/auth/test-role", tokens["owner"], body={"role": role})["data"]["token"]
            profile = request("/auth/me", token)["data"]
            access = profile["navigation"]
            assert access["school_id"] == int(profile["school_id"])
            assert access["role"] == role and access["test_role"] == (mode == "test")
            pages, actions = access["pages"], access["actions"]
            assert len(set(pages)) == len(pages)
            assert "/dashboard" in pages, (mode,role)
            if role == "developer":
                assert set(pages) == {"/dashboard", "/help-center"}
                request("/school-announcements", token, (403,))
                request("/dashboard/activity", token, (403,))
            else:
                assert "/dashboard/school-inbox" in pages, (mode,role)
            if mode=="test" or role!="owner":
                assert "/dashboard/activity/full" not in pages
                request("/dashboard/activity",token,(403,))
            assert "/communications/credits" not in pages
            profiles[mode + ":" + role] = access
            if profile_only:
                continue
            if mode == "test":
                assert not any(action.startswith(("create:", "update:", "delete:", "report-export:")) for action in actions)
                assert "/dashboard/settings" not in pages and "/dashboard/alumni" not in pages
                request("/events", token, (403,), {})
                request("/attendance", token, (403,), {})
                request("/notifications/read-all", token, (403,), {})
                request("/reports/workspace?type=school", token, expect_denied)
            for page, endpoint in auth_paths.items():
                if page in pages:
                    try:
                        if page=='/dashboard/tasks' and 'work:board' in actions:
                            request('/operations/work',token)
                            if role=='driver':
                                assert 'read:/tasks' not in actions
                                request(endpoint,token,expect_denied)
                                continue
                        request(endpoint, token)
                    except AssertionError as error:
                        raise AssertionError(f"{mode} {role} opens {page}: {error}") from error
                elif mode == "test" and page not in {"/dashboard/classroom"}:
                    # The same read endpoint can represent several pages. A
                    # feature or membership constraint may also hide a page
                    # whose underlying read remains independently available.
                    if endpoint in ("/invoices", "/payments"):
                        request(endpoint, token, expect_denied | {503})
                    if endpoint=="/credits/balance":
                        request(endpoint,token,expect_denied|{410,503})
            try:
                request("/export/grades/csv", token, (200,) if "export:grades:csv" in actions else expect_denied)
            except AssertionError as error:
                raise AssertionError(f"{mode} {role} grade export: {error}") from error
            school, outside = fixture["profileSchools"]
            if "/dashboard/students" in pages:
                request(f"/students?school_id={outside}", token, expect_denied)
            request("/students/" + str(fixture["students"]["outsider"]), token, expect_denied)
            if role in ("student", "parent", "staff", "driver"):
                for endpoint in ("/school-groups", "/templates", "/campaigns", "/alumni"):
                    request(endpoint, token, expect_denied)
    outside = fixture["profileSchools"][1]
    moved = request("/auth/switch-school", tokens["owner"], body={"school_id": outside})["data"]["token"]
    switched = request("/auth/me", moved)["data"]["navigation"]
    assert switched["role"] == "parent" and switched["school_id"] == outside
    assert "/dashboard/transport" not in switched["pages"] and "/dashboard/templates" not in switched["pages"]
    assert not any(key.startswith(("create:", "update:", "delete:")) for key in switched["actions"])
    request("/events", moved, (403,), {})
    viewer = tokens["viewOnlyMaster"]
    student_path = "/students/" + str(fixture["students"]["outsider"])
    read_only = request("/auth/me", viewer)["data"]
    assert read_only["school_access_level"] == "view"
    view_actions = read_only["navigation"]["actions"]
    assert {"settings:school", "settings:users", "settings:roles", "settings:security"} <= set(view_actions)
    assert not {"settings:write", "settings:users-create", "settings:roles-write",
                "update:/students", "delete:/students"} & set(view_actions)
    request(student_path, viewer)
    request(f"/settings/security/{outside}", viewer)
    request("/role-management/roles", viewer)
    request(student_path, viewer, (403,), {}, "PUT")
    request(student_path, viewer, (403,), method="DELETE")
    request(f"/settings/security/{outside}", viewer, (403,), {}, "PUT")
    request("/role-management/roles", viewer, (403,), {})
    return {"requests": checked, "access": profiles, "switch": switched, "read_only_controls": True}



def check_write_roles(base, fixture, set_role_writes):
    from uuid import uuid4

    checked = 0
    def request(path, token=None, status=200, body=None, method=None, **headers):
        nonlocal checked
        headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(base + "/api" + path, headers=headers, method=method,
                      data=None if body is None else json.dumps(body).encode())
        try:
            reply = urlopen(req, timeout=8)
        except HTTPError as error:
            reply = error
        with reply:
            raw = reply.read()
            assert reply.status in (status if isinstance(status, tuple) else (status,)), (
                f"{req.get_method()} {path}: HTTP {reply.status}: {raw[:300]!r}, expected {status}"
            )
            checked += 1
            return json.loads(raw).get("data") if reply.headers.get_content_type() == "application/json" else raw

    tokens = fixture["tokens"]
    owner = tokens["owner"]
    learner = fixture["writeRoleFixture"]
    normal = {role: request("/auth/me", tokens[handle])["navigation"] for role, handle in ROLE_TOKENS.items()}
    start = lambda role: request("/auth/test-role", owner, body={"role": role})["token"]
    event = {"title": "Test-role calendar item", "start_date": "2030-01-01"}
    set_role_writes(False)
    preview = start("owner")
    assert request("/auth/me", preview)["school_access_level"] == "view"
    request("/events", preview, 403, event)
    set_role_writes(True)
    request("/events", preview, 403, event)
    assert request("/auth/me", preview)["school_test_workspace_enabled"] is True
    assert request("/auth/me", preview)["school_test_workspace_active"] is False
    request("/auth/test-role", tokens["assignedTeacher"], 403, {"role":"owner"})
    request("/auth/test-role", tokens["secondaryOwner"], 403, {"role":"owner"})

    access = {}
    role_tokens = {}
    relevant = {"create:/events", "update:/events", "delete:/events", "create:/students", "create:/teachers",
                "create:/attendance", "assignment:submit", "assignment:grade", "inbox:guardian",
                "notifications:write", "export:grades:csv", "export:grades:pdf"}
    for role in ROLE_TOKENS:
        token = role_tokens[role] = start(role)
        profile = request("/auth/me", token)
        assert profile["school_access_level"] == "full" and profile["school_test_workspace_active"] is True
        assert profile["school_test_role_active"] is True and profile["role"] == role
        current = access["test:"+role] = profile["navigation"]
        assert set(current["actions"]) & relevant == set(normal[role]["actions"]) & relevant, role
        assert "/dashboard/developer" not in current["pages"] and "/dashboard/activity/full" not in current["pages"],role
        # Master and admin can inspect the Settings shell. Only the admin has read-only school
        # configuration and import preview. Neither role can publish an import or manage identities.
        assert ("/dashboard/settings" in current["pages"]) == (role in {"admin","master"}),role
        assert ("/dashboard/people-import" in current["pages"]) == (role=="admin"),role
        assert ("settings:school" in current["actions"]) == (role=="admin"),role
        assert ("import:preview:/students" in current["actions"]) == (role=="admin"),role
        assert "import:commit" not in current["actions"],role
        assert not ({"settings:users","settings:roles","settings:write","settings:security","settings:users-create",
                     "settings:roles-write","settings:roles-archive","directory:restore","audit:history"} & set(current["actions"])),role
        assert not ({"/dashboard/organisation","/dashboard/create-user","/dashboard/communication-credits"} & set(current["pages"])),role
        request("/imports/students/commit",token,403,{"token":"0"*32})
        request("/settings/school/"+str(fixture["profileSchools"][0]),token,403,{},"PUT")
        request("/operations/credits",token,403)
        request("/operations/organisation",token,403)
        request("/dashboard/activity",token,403)
        assert request("/auth/schools", token) is not None

        request("/students/" + str(fixture["students"]["outsider"]), token, (403,404))
        request("/events", token, 403, event | {"school_id":fixture["profileSchools"][1]})
        request("/auth/switch-school", token, 403, {"school_id":fixture["profileSchools"][1]})
        request("/communication/bulk-send", token, (403,503), {})
        request("/messaging/send", token, (403,503), {})
        request("/invoices", token, (403,503))
        request("/school-governance/rule", token, 403, {}, "PUT")

        if "create:/events" in current["actions"]:
            made = request("/events", token, 201, event | {"title":f"Test-role event by {role}"})
            event_path = "/events/" + str(made["id"])
            assert request(event_path, token)["title"] == f"Test-role event by {role}"
            if role == "owner":
                request(event_path, token, body={"title":"Updated by test Owner"}, method="PUT")
                assert request(event_path, token)["title"] == "Updated by test Owner"
                request(event_path, token, method="DELETE")
                assert request(event_path, token)["status"] == "cancelled"
        else:
            request("/events", token, 403, event)

    workspace_owner = role_tokens["owner"]
    request("/students", workspace_owner, 201, {"first_name":"Role","last_name":"Test Learner"})
    request("/teachers", workspace_owner, 201, {"first_name":"Role","last_name":"Test Teacher"})
    request("/students/"+str(fixture["students"]["peer"]), workspace_owner, 403, {"first_name":"Changed"}, "PUT")
    assert request("/export/grades/csv", workspace_owner)
    assert request("/export/grades/pdf", workspace_owner).startswith(b"%PDF")
    request("/notifications/read-all", role_tokens["staff"], body={})

    attendance = {"student_id": learner["previewStudent"], "date": "2026-12-02", "status": "present", "period": "full_day"}
    request("/attendance", role_tokens["teacher"], (200,201), attendance)
    request("/attendance", role_tokens["teacher"], (403,404,422), attendance | {"student_id": fixture["students"]["outsider"]})
    request("/attendance", role_tokens["parent"], 403, attendance)

    submit = "/assignments/" + str(learner["assignment"]) + "/submit"
    answer = {"student_id": learner["previewStudent"], "submission_text": "Test learner answer"}
    request(submit, role_tokens["student"], (403,404), answer | {"student_id":fixture["students"]["peer"]})
    request(submit, role_tokens["student"], body=answer)
    request(submit, role_tokens["student"], 409, answer)

    parent = role_tokens["parent"]
    guardian = request("/guardian-requests", parent)
    assert guardian["can_submit"] is True
    child = next(row["student_code"] for row in guardian["children"])
    absence = {"student_code":child, "request_code":uuid4().hex, "kind":"absence",
               "absence_date":"2026-12-02", "note":"Test-role guardian absence note"}
    assert fixture["studentCodes"]["learner"] != child
    request("/guardian-requests", parent, 403, absence | {"student_code":fixture["studentCodes"]["learner"]})
    assert request("/guardian-requests",parent)["requests"]==guardian["requests"]
    request("/guardian-requests", parent, 201, absence)
    request("/guardian-requests/"+absence["request_code"]+"/review", parent, 403, {"decision":"approved"})

    driver = role_tokens["driver"]
    incident = {"incident_type":"mechanical_issue", "incident_date":"2026-12-02T10:15", "description":"Test-role incident"}
    assert {"driver-incidents:view", "driver-incidents:report"} <= set(access["test:driver"]["actions"])
    assert "driver-incidents:report" not in access["test:parent"]["actions"]
    path = f"/drivers/{learner['driver']}/incidents"
    key = {"Idempotency-Key":uuid4().hex}
    # CoreScope denies the other driver before the incident handler sees any details.
    assert learner['otherDriver']!=learner['driver']
    request(f"/drivers/{learner['otherDriver']}/incidents", driver, 403, incident, **key)
    request(f"/drivers/{learner['otherDriver']}/incidents", driver, 403)
    assert not any(item['description']==incident['description'] for item in request(path,driver))
    request(path, role_tokens["parent"], 403, incident, **key)
    request(path, driver, 422, incident)
    created = request(path, driver, 201, incident, **key)
    replay = request(path, driver, body=incident, **key)
    assert replay["replayed"] and replay["incident"]["id"] == created["incident"]["id"]
    request(path, driver, 409, incident | {"severity":"major"}, **key)
    incidents = request(path, driver)
    assert [item["id"] for item in incidents if item["description"] == incident["description"]] == [created["incident"]["id"]]

    set_role_writes(False)
    assert request("/auth/me", workspace_owner)["school_test_workspace_active"] is False
    request("/events", workspace_owner, 403, event)
    set_role_writes(True)
    revocable = tokens["testRoleRevocationOwner"]
    revoked_workspace = request("/auth/test-role", revocable, body={"role":"owner"})["token"]
    request("/events", revoked_workspace)
    request("/auth/logout", revocable, body={})
    request("/events", revoked_workspace, 403)
    return {"requests":checked, "roles":list(ROLE_TOKENS), "access":access,
            "read_only_downgrade":True,"source_revocation":True}
