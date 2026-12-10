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
            assert "/dashboard" in pages and "/dashboard/school-inbox" in pages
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
                        request(endpoint, token)
                    except AssertionError as error:
                        raise AssertionError(f"{mode} {role} opens {page}: {error}") from error
                elif mode == "test" and page not in {"/dashboard/classroom"}:
                    # The same read endpoint can represent several pages. A
                    # feature or membership constraint may also hide a page
                    # whose underlying read remains independently available.
                    if endpoint in ("/invoices", "/payments", "/credits/balance"):
                        request(endpoint, token, expect_denied | {503})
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
