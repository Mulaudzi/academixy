"""Scoped Academixy course, quiz, branding and lesson lifecycle regression."""
import base64
import hmac
import json
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import ProxyHandler, Request, build_opener
from zipfile import ZIP_DEFLATED, ZipFile
from io import BytesIO


def check_academic_workspace(base, fixture, webhook_key, provider_app, check_headroom):
    request_count = 0
    opener = build_opener(ProxyHandler({}))

    def req(path, code, actor=None, method="GET", body=None, extra_headers=None):
        nonlocal request_count
        check_headroom()
        headers = {"Content-Type": "application/json", **(extra_headers or {})}
        if actor:
            headers["Authorization"] = "Bearer " + fixture["tokens"][actor]
        if isinstance(body, dict):
            body = json.dumps(body).encode()
        request = Request(base + "/api/" + path, headers=headers, data=body, method=method)
        try:
            response = opener.open(request, timeout=10)
        except HTTPError as error:
            response = error
        with response:
            raw = response.read()
            result = json.loads(raw) if response.headers.get_content_type()=="application/json" else None
            assert response.status == code, (path, method, code, response.status, (result or {}).get("message"))
        request_count += 1
        return result.get("data") if result else raw

    class_code = fixture["code"]
    code = class_code
    module = "FG00123456789"
    course = "academics/courses/" + code
    context = {"class_code":code,"subject_code":module}
    query = "?" + urlencode(context)
    quizzes = "academics/quizzes"
    school = fixture["profileSchools"][0]
    req("academics/courses", 401)
    assert all(group["class_code"] != code for group in req("academics/courses", 200, "outsider"))
    assert any(group["class_code"] == code for group in req("academics/courses", 200, "assignedTeacher"))
    req(course,403,"outsider")
    req(course+"/module",403,"assignedTeacher","POST",{"subject_code":module})
    req(course+"/module",200,"owner","POST",{"subject_code":module,"credits":12,"nqf_level":5,"study_period":"Semester 1"})
    req(course+"/module",403,"owner","POST",{"subject_code":"HI00123456789"})
    course_view=req(course+"?"+urlencode({"subject_code":module}),200,"learner")
    assert course_view["modules"][0]["credits"]==12 and not course_view["can_manage"]
    assert all(row["student"]=="First Learner Test" for row in course_view["results"])
    learner=fixture["students"]["learner"]
    grade=dict(student_id=learner,class_id=fixture["class"],subject_id=fixture["subject"],marks_obtained=87.25,percentage=87.25,academic_year=2026)
    req("grades",403,"assignedTeacher","POST",dict(grade,subject_id=fixture["opsRecords"]["unassigned_subject"]))
    req("grades",403,"otherTeacher","POST",grade)
    result=req("grades",200,"assignedTeacher","POST",grade)
    decision={"release":result["pending_review"]}
    mark_path="grades/"+str(result["id"])
    def visible(expected):
        rows=req(course+"?subject_code="+module,200,"learner")["results"]
        assert any(float(row["percentage"])==87.25 for row in rows)==expected
        transcript=req("grades/student/"+str(learner)+"?year=2026",200,"learner")["grades"]
        assert any(str(row["id"])==str(result["id"]) for row in transcript)==expected
        assert (b"87.25" in req("export/grades/csv",200,"facilitator"))==expected
    visible(False)
    req(mark_path,403,"facilitator","PUT",decision)
    req(mark_path,200,"assignedTeacher","PUT",decision)
    visible(True)
    req(course+"?subject_code=HI00123456789",403,"learner")
    req(course+"/cover-search?query=History",503,"assignedTeacher")
    req(course+"/cover",403,"learner","PUT",{"id":None})
    req(course+"/cover",200,"assignedTeacher","PUT",{"id":None})
    req(course+"/recording",422,"assignedTeacher","POST",{"title":"Example MP4","subject_code":module})

    sample_mp4=bytes.fromhex("000000186674797069736f6d0000020069736f6d6d703431000000086d646174")
    delimiter="AcademicRecordingFixture"
    media=(f"--{delimiter}\r\nContent-Disposition: form-data; name=\"title\"\r\n\r\nSynthetic recording\r\n"
        f"--{delimiter}\r\nContent-Disposition: form-data; name=\"subject_code\"\r\n\r\n{module}\r\n"
        f"--{delimiter}\r\nContent-Disposition: form-data; name=\"recording\"; filename=\"fixture.mp4\"\r\n"
        "Content-Type: video/mp4\r\n\r\n").encode()+sample_mp4+f"\r\n--{delimiter}--\r\n".encode()
    media_type={"Content-Type":"multipart/form-data; boundary="+delimiter}
    req(course+"/recording",403,"learner","POST",media,media_type)
    recording=req(course+"/recording",201,"assignedTeacher","POST",media,media_type)["code"]
    recording_path="academics/recordings/"+recording
    req(recording_path,401)
    req(recording_path,403,"outsider")
    assert req(recording_path,200,"learner")==sample_mp4
    assert req(course+"?subject_code="+module,200,"learner")["recordings"][0]["code"]==recording

    questions=[
        {"type":"choice","prompt":"Select two","marks":2,"options":["One","Two"],"key":1},
        {"type":"boolean","prompt":"A square has four sides","marks":1,"key":True},
        {"type":"blank","prompt":"The colour of a clear daytime sky","marks":2,"accepted":["blue"]},
        {"type":"matching","prompt":"Match places","marks":2,"pairs":[{"left":"Alfa","right":"Zulu"},{"left":"Bravo","right":"Echo"}]},
        {"type":"short","prompt":"Name a planet","marks":2,"accepted":["Earth","Mars"],"rubric":"Accept a Solar System planet"},
        {"type":"short","prompt":"Name a metal","marks":1,"accepted":["iron"],"rubric":"Any metal"},
        {"type":"long","prompt":"Explain your example","marks":2,"rubric":"Give a clear reason"},
    ]
    body={**context,"title":"Course assessment fixture","minutes":10,"integrity":True,"immediate":True,"questions":questions}
    req(quizzes,403,"learner","POST",body)
    code=req(quizzes,200,"owner","POST",body)["code"]
    detail=quizzes+"/"+code
    assert req(quizzes+query,200,"learner")==[]
    req(detail,404,"learner")
    assert req(detail,200,"assignedTeacher")["questions"][0]["key"]==1
    req(detail+"/publish",403,"learner","POST",{})
    req(detail+"/publish",200,"assignedTeacher","POST",{})
    req(detail,409,"owner","PUT",body)
    req(detail,403,"outsider")
    unopened=req(detail,200,"learner")
    assert unopened["attempt"] is None and "questions" not in unopened and unopened["settings"]["integrity"]
    opened=req(detail+"/attempt",200,"learner","POST",{"action":"start"})
    assert all(not {"key","rubric","accepted","pairs"} & set(q) for q in opened["questions"])
    matching=opened["questions"][3]["options"]
    answers=[1,True,"  BLUE ",[matching.index("Zulu"),matching.index("Echo")],"  EaRth  ","Gold","Clear answer"]
    attempt=opened["attempt"]
    saved=req(detail+"/attempt",200,"learner","POST",{"action":"save","answers":answers,"version":attempt["version"]})
    req(detail+"/attempt",409,"learner","POST",{"action":"save","answers":answers,"version":attempt["version"]})
    assert req(detail,200,"learner")["answers"]==answers[:2]+["BLUE"]+answers[3:4]+["EaRth"]+answers[5:]
    req(detail+"/attempt",200,"learner","POST",{"action":"focus"})
    submitted=req(detail+"/attempt",200,"learner","POST",{"action":"submit","answers":answers,"version":saved["attempt"]["version"]})
    assert submitted["attempt"]["submitted"] and submitted["score"] is None and submitted["result_status"]=="review"
    req(detail+"/attempt",200,"learner","POST",{"action":"start"})
    req(detail+"/review",403,"learner")
    queue=req(detail+"/review",200,"assignedTeacher")
    assert len(queue)==1 and queue[0]["focus_changes"]==1 and queue[0]["grading"]==[2,1,2,2,2,None,None]
    req(detail+"/review",422,"assignedTeacher","POST",{"student_code":queue[0]["student_code"],"marks":[20,1,2,2,2,1,2]})
    req(detail+"/review",200,"assignedTeacher","POST",{"student_code":queue[0]["student_code"],"marks":[2,1,2,2,2,1,2]})
    assert req(detail,200,"learner")["score"]==12
    assert req(course+"?subject_code="+module,200,"learner")["online_results"][0]["marks"]==12
    assert req(course+"?subject_code="+module,200,"peer")["online_results"]==[]
    assert req(detail,200,"peer")["attempt"] is None
    req(detail+"/suggest",200,"learner","POST",{})
    # An objectively correct attempt must still wait, even if an older client requests immediate release.
    single=req(quizzes,200,"assignedTeacher","POST",{**body,"title":"Release check","questions":questions[:1]})
    path=quizzes+"/"+single["code"]
    req(path+"/publish",200,"assignedTeacher","POST",{})
    started=req(path+"/attempt",200,"learner","POST",{"action":"start"})
    submitted=req(path+"/attempt",200,"learner","POST",{"action":"submit","answers":[1],"version":started["attempt"]["version"]})
    assert submitted["score"] is None and req(path,200,"learner")["score"] is None
    assert next(x for x in req(course+"?subject_code="+module,200,"learner")["online_results"] if x["title"]=="Release check")["marks"] is None
    review={"student_code":queue[0]["student_code"],"marks":[2]}
    req(path+"/review",403,"facilitator","POST",review)
    req(path+"/review",200,"assignedTeacher","POST",review)
    assert req(path,200,"learner")["score"]==2
    note=dict(student_id=fixture["students"]["learner"],description="Helped organise the reading corner",incident_type="positive")
    req("discipline",422,"assignedTeacher","POST",dict(note,detention_duration=30))
    positive=req("discipline",200,"assignedTeacher","POST",note)
    assert positive["status"]=="resolved"
    req("discipline/"+str(positive["id"]),422,"facilitator","PUT",{"status":"open"})
    assert any(row["description"]==note["description"] for row in req("discipline",200,"learner"))
    assert not any(row["description"]==note["description"] for row in req("discipline",200,"peer"))
    draft=req(quizzes+"/import",200,"assignedTeacher","POST",{**context,"kind":"text","text":"1. Two plus two?\nA. One\nB. Four\nAnswer: B\n2. Is water wet?\nAnswer: true"})
    assert draft["questions"][0]["key"]==1 and draft["questions"][1]["key"] is True
    req(quizzes+"/import",503,"assignedTeacher","POST",{**context,"kind":"ai","text":"Fractions"})
    file=BytesIO()
    with ZipFile(file,'w',ZIP_DEFLATED) as document:
        document.writestr("word/document.xml",'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>1. A fictional short question</w:t></w:r></w:p></w:body></w:document>')
    boundary="AcademicWorkspaceFixture"
    fields={**context,"kind":"word"}
    multipart=b""
    for name,value in fields.items():
        multipart+=f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode()
    multipart+=(f"--{boundary}\r\nContent-Disposition: form-data; name=\"document\"; filename=\"fixture.docx\"\r\n"
        "Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n").encode()
    multipart+=file.getvalue()+f"\r\n--{boundary}--\r\n".encode()
    assert req(quizzes+"/import",200,"assignedTeacher","POST",multipart,{"Content-Type":"multipart/form-data; boundary="+boundary})["questions"][0]["type"]=="short"

    register=req("attendance/class/"+class_code+"?date=2030-01-01",200,"assignedTeacher")
    assert register["students"] and register["students"][0]["student_code"]
    req("attendance/bulk",200,"assignedTeacher","POST",{"class_code":class_code,"date":"2030-01-01",
        "attendance":[{"student_id":register["students"][0]["id"],"status":"present"}]})
    assert any(row["date"]=="2030-01-01" for row in req(course,200,"assignedTeacher")["attendance"])

    settings="settings/school/"+str(school)
    req(settings,200,"owner","PUT",{"brand_mode":"school","brand_primary":"#5224a9","school_type":"university"})
    assert req("auth/me",200,"learner")["branding"]["mode"]=="school"
    assert req("auth/me",200,"assignedTeacher")["branding"]["primary"]=="#5224a9"
    req(settings,422,"owner","PUT",{"brand_mode":"bad-mode"})

    room=req("learning/classrooms",201,"assignedTeacher","POST",{**context,"title":"Synthetic module lesson","minutes":10})["room"]
    assert any(item["room"]==room and item["subject_code"]==module for item in req("learning/classrooms",200,"learner")["rooms"])
    room_path="learning/classrooms/"+room
    ticket=req(room_path+"/join",200,"learner","POST",{})
    token=ticket["token"].split(".")[1]
    claims=json.loads(base64.urlsafe_b64decode(token+"="*(-len(token)%4)))
    status=room_path+"/status?since="+str(ticket["joined_at"])
    assert req(status,200,"learner")["state"]=="waiting"
    req(room_path+"/end",403,"learner","POST",{})

    def event(kind, data, stamp):
        body=json.dumps({"appId":provider_app,"fqn":provider_app+"/"+room,"eventType":kind,
                         "timestamp":stamp,"data":data}).encode()
        second=str(int(time.time()))
        signed=base64.b64encode(hmac.digest(webhook_key.encode(),second.encode()+b"."+body,"sha256")).decode()
        req("learning/jaas-events",200,None,"POST",body,{"X-Jaas-Signature":f"t={second},v1={signed}"})

    data={"id":claims["context"]["user"]["id"],"participantId":"learnertest"}
    stamp=int(time.time()*1000)
    event("PARTICIPANT_JOINED",data,stamp)
    assert req(status,200,"learner")["state"]=="connected"
    event("PARTICIPANT_LEFT",data,stamp+1)
    assert req(status,200,"learner")["state"]=="left"
    event("ROOM_DESTROYED",{"isBreakout":False},stamp+2)
    assert req(status,200,"learner")["state"]=="ended"
    req(room_path+"/join",404,"learner","POST",{})
    assert all(item["room"]!=room for item in req("learning/classrooms",200,"learner")["rooms"])
    return request_count
