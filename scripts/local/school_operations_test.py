"""Use only the isolated two-school fixture in run-learning-test.py."""
import json
import urllib.request
import urllib.error
import urllib.parse


def textbook():
    """Two printable pages without embedded uploads or personal information."""
    pdf=b'%PDF-1.4\n'
    parts=[b'<</Type /Catalog /Pages 2 0 R>>',b'<</Type /Pages /Kids [3 0 R 5 0 R] /Count 2>>']
    for n in [1,2]:
        text=b'BT /F 16 Tf 60 740 Td (Practice book, page '+str(n).encode()+b') Tj ET\n'
        parts.extend([f'<</Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources <</Font <</F 7 0 R>>>> /Contents {n*2+2} 0 R>>'.encode(),
                      f'<</Length {len(text)}>>\nstream\n'.encode()+text+b'endstream'])
    parts.append(b'<</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>')
    offsets=[b'0000000000 65535 f \n']
    for i,part in enumerate(parts):
        offsets.append(f'{len(pdf):010d} 00000 n \n'.encode())
        pdf+=f'{i+1} 0 obj\n'.encode()+part+b'\nendobj\n'
    return pdf+f'xref\n0 {len(offsets)}\n'.encode()+b''.join(offsets)+f'trailer\n<</Size {len(offsets)} /Root 1 0 R>>\nstartxref\n{len(pdf)}\n%%EOF\n'.encode()


def check_operations(base, fixture, guard, accept_link, scan=False, portal=None, ai=False, checkout=None, directory_only=False, foundation=False, set_operations=None):
    assert urllib.parse.urlsplit(base).hostname == "127.0.0.1" and base.startswith("http://127.0.0.1:")
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    tokens=dict(fixture["tokens"])
    count=0
    def request(actor, path, status=200, data=None, method=None):
        nonlocal count
        guard()
        headers={"Authorization":"Bearer "+tokens[actor], "Content-Type":"application/json"}
        req=urllib.request.Request(base+'/api/'+path,headers=headers,
            data=None if data is None else json.dumps(data).encode(),method=method)
        try:
            response=opener.open(req,timeout=15)
        except urllib.error.HTTPError as error:
            response=error
        with response:
            try: payload=json.load(response)
            except (ValueError,UnicodeDecodeError):
                raise AssertionError((actor,path,response.status,"expected JSON")) from None
            assert response.status==status,(actor,path,response.status,status,payload.get('message'))
            assert bool(payload.get("success"))==(status<400),(actor,path,status)
            count+=1
            return payload.get('data')
    school=fixture["profileSchools"][0]
    request('owner','operations/organisation',403)
    tokens["lead"]=request("owner","auth/open-school",data={"school_id":school})["token"]
    if fixture.get("smallSchool"):
        from school_onboarding_test import check_small_school
        check_small_school(request,tokens,fixture["smallSchool"])
        return count
    if set_operations:
        # A flag is a visibility boundary. It cannot grant staff authority or
        # discard holds, changes, approvals or existing restrictions on rollback.
        def access(who,visible):
            nav=request(who,"auth/me")["navigation"]
            for feature in ("meetings","communications-centre"):
                assert ("/dashboard/"+feature in nav["pages"])==visible
            assert ("work:board" in nav["actions"])==visible
            if who=="lead":
                assert ("/dashboard/organisation" in nav["pages"])==visible
                assert ("/dashboard/communication-credits" in nav["pages"])==visible
                assert ("directory:restore" in nav["actions"])==visible
            request(who,"operations/meetings",200 if visible else 403)
            request(who,"operations/organisation",200 if who=="lead" and visible else 403)
            if not visible:
                request(who,"operations/position",403,{"person":1},"PUT")
                request(who,"operations/credits",403)
        first="cdb8e45382e08"
        second="a0123456789ab"
        set_operations(first)
        access("lead",True)
        access("outsideAdmin",False)
        request("assignedTeacher","operations/credits",403)
        listing=request("lead","operations/organisation")
        teacher=next(p["id"] for p in listing["people"] if p["name"]=="Assigned Teacher Test")
        request("lead","operations/rule",data={"person":teacher,"revision":listing["revision"],"ability":"academic.export","effect":"deny"},method="PUT")
        for invalid in ("", first.upper(), "*, "+first,first+",",second):
            set_operations(invalid)
            access("lead",False)
            denied=request("assignedTeacher","auth/me")["navigation"]
            assert "academic:download" not in denied["actions"]
            assert "/dashboard/activity/full" not in denied["pages"]
            request("assignedTeacher","dashboard/activity",403)
            request("lead","operations/credits",403,{"action":"request","purpose":"sms","request_key":"d"*32,"quantity":10})
        access("outsideAdmin",True)
        set_operations(first)
        access("lead",True)
        access("outsideAdmin",False)
        resumed=request("lead","operations/organisation")
        assert next(p for p in resumed["people"] if p["id"]==teacher)["decisions"]["academic.export"]=="Blocked"
        assert not request("lead","operations/credits")["orders"]
        print("Passed exact school pilot, direct URL isolation, pause and permission recovery",flush=True)
        return count
    if foundation:
        from school_portal_test import check_preparation
        check_preparation(request)
        return count
    from school_directory_test import check_directory
    if directory_only:
        check_directory(request,accept_link)
        return count
    request("lead","dashboard/activity")
    for actor in ["facilitator","assignedTeacher","fixtureMaster","guardian","learner","outsideAdmin"]:
        request(actor,"dashboard/activity",403)
        request(actor,"operations/organisation",403)
        assert "/dashboard/activity/full" not in request(actor,"auth/me")["navigation"]["pages"]
    assert "activity" not in request("facilitator","home/admin")["blocks"]
    assert "/dashboard/organisation" in request("lead","auth/me")["navigation"]["pages"]
    org=request("lead","operations/organisation")
    by_name={p['name']:int(p['id']) for p in org["people"]}
    assert 'Other Admin Test' not in by_name
    teacher=by_name["Assigned Teacher Test"]
    admin=by_name["Fixture Admin Test"]
    staff=by_name["Fixture Staff Test"]
    owner=by_name["Fixture Owner Test"]
    def change(path,person,status=200,actor='lead',**values):
        revision=request('lead','operations/organisation')['revision']
        return request(actor,'operations/'+path,status,dict(person=person,revision=revision,**values),'PUT')
    change("position",admin,titles=["Principal"],supervisor=owner)
    change("position",teacher,titles=["Teacher"],unit="Grade 6",supervisor=admin)
    assert any(p["id"]==admin and p["previous"] and not p["view"] for p in org["auditReview"])
    def attendance_control(effect):
        revision=request('lead','operations/organisation')['revision']
        policy=dict(title='Teacher',unit='Grade 6',ability='attendance.create',effect=effect,revision=revision)
        preview='operations/position-rule/review'
        save='operations/position-rule'
        request('facilitator',preview,403,policy)
        request('lead',preview,403,{**policy,'ability':'audit.view'})
        proposed=request('lead',preview,data=policy)
        assert [p['id'] for p in proposed['impact']]==[teacher]
        request('lead',save,409,policy,'PUT')
        commit={**policy,'review':proposed['review']}
        request('lead',save,data=commit,method='PUT')
        request('lead',save,409,commit,'PUT')
    def attendance(who='assignedTeacher'):
        return 'create:/attendance' in request(who,'auth/me')['navigation']['actions']
    def student_actions():
        return set(request('facilitator','auth/me')['navigation']['actions']) & {'create:/students','import:preview:/students'}
    assert len(student_actions())==2
    assert 'students.create' in org['restrictions']
    change('rule',admin,403,ability='students.create',effect='allow')
    change('rule',admin,ability='students.create',effect='deny')
    assert not student_actions()
    request('facilitator','students',403,{'first_name':'Synthetic','last_name':'Blocked'})
    request('facilitator','imports/students/preview',403,{'csv':'first_name,last_name\nSynthetic,Blocked'})
    change('rule',admin,ability='students.create',effect='reset')
    assert len(student_actions())==2
    print('Passed owner restrictions on manual creation, spreadsheet import and navigation',flush=True)
    assert attendance()
    path='operations/role-policy'
    for who in ['assignedTeacher','guardian','facilitator','outsideAdmin','learner']:
        request(who,path,403)
        request(who,path,403,{},'PUT')
    def limit(role,key,mode,status=200):
        current=request('lead',path)
        assert set(current['items'])=={'teacher','admin','master','staff','parent','student','driver'}
        payload=dict(role=role,key=key,mode=mode,revision=current['revision'])
        request('lead',path,status,payload,'PUT')
        if status==200:
            request('lead',path,409,payload,'PUT')
            loaded=request('lead',path)['items'][role]
            assert next(x for x in loaded if x['key']==key)['mode']==mode
    limit('admin','import.students','deny')
    assert student_actions()=={'create:/students'}
    request('facilitator','imports/students/preview',403,{'csv':'first_name,last_name\nSynthetic,Blocked'})
    limit('admin','import.students','default')
    assert len(student_actions())==2
    limit('teacher','report.work.download','deny')
    assert request('assignedTeacher','operations/reports?kind=work')['export'] is False
    request('assignedTeacher','operations/reports?kind=work&format=pdf',403)
    limit('teacher','report.work.download','default')
    limit('owner','attendance.create','deny',422)
    limit('staff','credits.purchase','allow',422)
    limit('teacher','attendance.create','deny')
    assert not attendance()
    request('assignedTeacher','attendance',403,{'student_id':1})
    limit('teacher','attendance.create','default')
    assert attendance()
    limit('parent','report.attendance.view','deny')
    assert 'attendance' not in request('guardian','operations/report-options')
    request('guardian','operations/reports?kind=attendance',403)
    limit('parent','report.attendance.view','default')
    print('Passed owner rules, stale edits, family reports and attendance checks',flush=True)
    attendance_control('review')
    assert not attendance()
    request('assignedTeacher','attendance',403,{'student_id':1})
    request('assignedTeacher','attendance/bulk',403,{'class_id':1})
    change('rule',admin,ability='attendance.create',effect='delegate',delegation=True,unit_scope='Grade 6',expires='2031-01-01')
    delegated=request('facilitator','operations/organisation')
    assert [p['id'] for p in delegated['people']]==[teacher] and not delegated['auditReview']
    assert list(delegated['people'][0]['blockedBy'])==['attendance.create']
    assert 'individual approval' in delegated['people'][0]['blockedBy']['attendance.create']
    assert not delegated['restrictions']
    change('rule',teacher,actor='facilitator',ability='attendance.create',effect='allow')
    assert attendance()
    change('rule',admin,ability='attendance.create',effect='reset',delegation=True)
    assert not attendance()
    attendance_control('reset')
    assert attendance()
    print("Passed position review, direct department-limited attendance, stale confirmation and owner revocation",flush=True)
    change("position",admin,422,titles=["Principal"],supervisor=teacher)
    change("position",staff,titles=["HR officer"],supervisor=admin)
    for flag in ['assessment.evidence','assessment.keys','academic.export']:
        change('rule',staff,403,ability=flag,effect='allow')
    from school_marking_test import check_marking
    check_marking(fixture,request,change,teacher,ai)
    print("Passed teaching roster, AI boundaries and review with release",flush=True)
    assert "people" in request("fixtureStaff","operations/employment")
    bio=f'operations/employment/profile?employee={teacher}'
    limit('staff','staff.profiles','own')
    request('fixtureStaff',bio,403)
    assert all(int(p['id'])==staff for p in request('fixtureStaff','operations/employment')['people'])
    limit('staff','staff.profiles','default')
    record=request('fixtureStaff',bio)['record']
    assert set(record)=={'employee_id','hire_date','qualification','specialization','experience_years'},list(record)
    for actor in ['assignedTeacher','guardian','facilitator','outsideAdmin']:
        request(actor,bio,403)
    request('fixtureStaff','operations/employment/profile?employee=99999999',403)
    change('rule',staff,ability='staff.profiles',effect='deny')
    request('fixtureStaff',bio,403)
    change('rule',staff,ability='staff.profiles',effect='reset')
    request("assignedTeacher","operations/employment",403)
    change("rule",teacher,403,actor='facilitator',ability='audit.view',effect='allow')
    change("rule",teacher,ability='audit.view',effect='allow')
    request("assignedTeacher","dashboard/activity")
    assert "/dashboard/activity/full" in request("assignedTeacher","auth/me")["navigation"]["pages"]
    change("rule",teacher,ability='audit.view',effect='reset')
    request("assignedTeacher","dashboard/activity",403)
    request("lead","operations/organisation?school_id=99999",403)
    setup=request("lead","operations/setup")
    assert len(setup["steps"])>=10 and setup["school"]=="Synthetic IEOSUIA School"
    request("assignedTeacher","operations/setup",403)
    calendar=next(step for step in setup["steps"] if "academic calendar" in step["label"])
    assert calendar["path"].endswith("focus=calendar") and not calendar["optional"]
    def ask(who,question,page='/help-center',**extra):
        return request(who,'help/assistant',data=dict(question=question,page=page,**extra))
    review=ask('lead','What is missing from school setup?',chat_version=2)
    assert review['source']=='checklist' and review['local_only'] and 'Synthetic' not in review['answer']
    assert [item['path'] for item in review['links']]==['/dashboard/school-setup']
    for item in [step for step in setup['steps'] if not step['done'] and not step['optional']][:3]:
        assert item['label'] in review['answer']
    for who in ('guardian','assignedTeacher'):
        forged=ask(who,'What is missing from school setup?','/dashboard/school-setup')
        assert forged['source']!='checklist'
        assert not {link['path'] for link in forged['links']} & {'/dashboard/school-setup','/dashboard/organisation'}
    for who,question,dest in [('lead','Buy SMS and email credits','communication-credits'),
            ('assignedTeacher','Assign a task or request help','tasks'),('guardian','Use the family planner','my-family'),
            ('fixtureStaff','Review employment profiles','employment'),('assignedTeacher','Download work reports','work-reports')]:
        response=ask(who,question)
        assert response['source']=='guides' and any(item['path']=='/dashboard/'+dest for item in response['links']),(question,response['links'])
    for q in ['Buy SMS and email credits','View the school audit trail','Set reporting lines and delegate access']:
        answer=ask('assignedTeacher',q)
        assert not {item['path'] for item in answer['links']} & {'/dashboard/communication-credits','/dashboard/activity/full','/dashboard/organisation'}
    request('lead','tutorials/progress',data={'tutorial_key':'school-credits','step':0,'status':'completed'},method='PUT')
    print('Passed scoped Lufuno checklist, credit and work guidance',flush=True)
    for person in ["facilitator","fixtureStaff","assignedTeacher","guardian"]:
        request(person,"operations/members",403)
    change("rule",staff,ability="people.create",effect="allow")
    assert "admin" not in request("fixtureStaff","operations/members")["roles"]
    sender=dict(local_part='harbour-primary',signature='School office')
    request('facilitator','operations/sender',403,sender,'PUT')
    request('lead','operations/sender',422,dict(sender,local_part='support'),'PUT')
    request('lead','operations/sender',data=sender,method='PUT')
    setup=request('lead','operations/setup')
    assert setup['sender_status']==('awaiting_provider' if setup['ready'] else 'awaiting_setup')
    assert setup['sender']['address']=='harbour-primary@academixy.com'
    assert set(setup['sender'])=={'address','local_part','signature','revision'}
    request('lead','operations/sender',409,dict(sender,local_part='replacement',revision=setup['sender']['revision']),'PUT')
    request('lead','operations/sender',data=dict(sender,revision=setup['sender']['revision'],signature='Grade team'),method='PUT')
    centre=request('lead','operations/communications')
    assert centre['email_sender']['signature']=='Grade team' and not centre['send_sms'] and not centre['send_email']
    print('Passed unique sender choice, signature and delivery holds',flush=True)
    sample=dict(name="Synthetic Invitee",role="teacher",email="sample@invite.invalid",reviewed=True)
    request("fixtureStaff","operations/members/invite",403,{**sample,"role":"admin"})
    request("fixtureStaff","operations/members/invite",403,{**sample,"supervisor":admin})
    request("fixtureStaff","operations/members/review",403,{**sample,"title":"Principal"})
    request("lead","operations/members/review",403,{**sample,"role":"parent","title":"HR manager"})
    request("lead","operations/members/review",422,{**sample,"title":"Owner"})
    link=request("fixtureStaff","operations/members/invite",data=sample)
    assert link['delivery']=='held'
    request("lead","operations/members/invite",409,sample)
    pending=request("lead","operations/members")["pending"]
    assert len(pending)==1 and "fragment" not in pending[0]
    request("lead","operations/members/cancel",data={"request_key":link["request_key"]})
    accept_link(link["fragment"],sample["email"],False)
    change("rule",staff,ability="people.create",effect="reset")
    request("fixtureStaff","operations/members",403)
    planned={**sample,"email":"stale@invite.invalid","supervisor":admin,"title":"Teacher","unit":"Grade 6"}
    def appointment(invite):
        view=request("lead","operations/members/review",data=invite)["appointment"]
        assert view["manager"]=="Fixture Admin Test" and view["supervisor"]==admin
        assert all("audit" not in s and "credits" not in s for s in view["defaults"])
        return {**invite,"appointment_review":view["review"]}
    reviewed=appointment(planned)
    request("lead","operations/members/invite",409,{**reviewed,"unit":"Grade 7"})
    request("lead","operations/members/invite",409,{**reviewed,"title":"Principal"})
    stale=request("lead","operations/members/invite",data=reviewed)
    attendance_control('deny')
    accept_link(stale["fragment"],planned["email"],False)
    assert "Record attendance for authorised classes" not in request("lead","operations/members/review",data=planned)["appointment"]["defaults"]
    request("lead","operations/members/cancel",data={"request_key":stale["request_key"]})
    attendance_control('reset')
    sample.update(email="accepted@invite.invalid")
    reviewed=appointment({**sample,"title":"Teacher","unit":"Grade 7","supervisor":admin})
    def extra_role(name,permission):
        return request('lead','role-management/roles',201,dict(person_type='teacher',name=name,permissions=[permission]))['role_code']
    codes=[extra_role('Reading mentor','tasks.view'),extra_role('Planning team','classes.view')]
    request('lead','operations/members/review',422,dict(sample,role='parent',extra_roles=codes))
    request('lead','operations/members/review',422,dict(sample,extra_roles=codes+codes))
    reviewed['extra_roles']=codes
    details=request('lead','operations/members/review',data=reviewed)
    assert len(details['extras'])==2
    request('lead','operations/members/invite',409,reviewed)
    reviewed['roles_review']=details['roles_review']
    invited=request("lead","operations/members/invite",data=reviewed)
    accept_link(invited["fragment"],"wrong@invite.invalid",False)
    accept_link(invited["fragment"],sample["email"],True)
    accept_link(invited["fragment"],sample["email"],False)
    request("lead","operations/members/invite",409,sample)
    request('lead','operations/members/review',409,dict(sample,extra_roles=codes))
    third=extra_role('Staff meetings','events.view')
    assert request('lead','operations/members/review',data=dict(sample,extra_roles=[third]))['extension']
    print('Passed compatible roles, duplicate prevention and existing identity review',flush=True)
    assert not request("lead","operations/members")["pending"]
    joined=next(p for p in request("lead","operations/organisation")["people"] if p["name"]=="Synthetic Invitee")
    assert joined["role"]=="teacher" and int(joined["position"]["supervisor_id"])==admin
    assert joined["position"]["titles"]==["Teacher"] and joined["position"]["unit"]=="Grade 7"
    print("Passed reviewed appointment, position rules changed before acceptance, and exact supervisor binding",flush=True)
    board=request("assignedTeacher","operations/work")
    assert any(p["id"]==admin and p["direction"]=="request" for p in board["recipients"])
    assert not any(p["id"]==owner for p in board["recipients"])
    task=dict(recipient=teacher,direction="assignment",title="Grade exercise",due_date="2027-01-30")
    request("lead","operations/work",403,task)
    request("guardian","operations/work",403)
    request("assignedTeacher","operations/work",403,{**task,"recipient":admin})
    request("assignedTeacher","operations/work",403,{**task,"recipient":owner,"direction":"request"})
    request("facilitator","tasks",403,{"title":"Bypass","assignee_id":1})
    assigned=request("facilitator","operations/work",data=task)
    target=assigned["id"]
    request("facilitator","tasks/"+str(target),404,{"title":"Old form"},"PUT")
    def update(actor,action,revision,status=200,job=target,comment="Fictional evidence"):
        return request(actor,"operations/work",status,dict(task=job,revision=revision,action=action,comment=comment),"PUT")
    update("fixtureStaff","submit",1,404)
    update("outsideAdmin","submit",1,404)
    update("assignedTeacher","submit",1,422,comment="")
    update("assignedTeacher","start",1)
    update("assignedTeacher","submit",1,409)
    update("assignedTeacher","submit",2)
    update("assignedTeacher","approve",3,403)
    update("facilitator","return",3)
    update("assignedTeacher","submit",4)
    update("facilitator","approve",5)
    finished=request("assignedTeacher","operations/work")["items"][0]
    assert finished["stage"]=="completed" and len(finished["notes"])==5
    up=request("assignedTeacher","operations/work",data={**task,"recipient":admin,"direction":"request"})["id"]
    update("facilitator","clarify",1,job=up)
    update("assignedTeacher","resubmit",2,job=up)
    update("facilitator","accept",3,job=up)
    forwarded=request("facilitator","operations/work",data={**task,"direction":"request","recipient":owner,"parent_task":up})["id"]
    update("lead","decline",1,job=forwarded)
    request("assignedTeacher","operations/work",data={**task,"direction":"collaboration","recipient":staff})
    calendar=request("assignedTeacher","operations/meetings")
    assert calendar["host"]
    parent=next(p["id"] for p in calendar["contacts"] if p["role"]=="parent")
    meeting=dict(action="create",title="Progress meeting",venue="School hall",duration=30,starts_at="2031-02-03T09:00",participants=[parent,admin])
    request("guardian","operations/meetings",403,meeting)
    request("otherTeacher","operations/meetings",403,meeting)
    meeting_key=request("assignedTeacher","operations/meetings",data=meeting)["meeting_key"]
    agenda=request("facilitator","home/admin")["blocks"]["agenda"]["data"]
    assert agenda["meetings"]==[{"title":"Progress meeting","start":"2031-02-03 09:00"}] and agenda["work"]
    assert not request("outsideAdmin","operations/meetings")["items"]
    assert not request("unlinked","operations/meetings")["items"]
    assert "people" not in request("facilitator","operations/meetings")["items"][0]
    answer=dict(meeting_key=meeting_key,revision=1,action="accept")
    request("unlinked","operations/meetings",403,answer)
    request("facilitator","operations/meetings",data=answer)
    assert any(p["response"]=="accept" for p in request("assignedTeacher","operations/meetings")["items"][0]["people"])
    request("facilitator","operations/meetings",403,{**answer,"action":"cancel"})
    request("assignedTeacher","operations/meetings",data={**meeting,**answer,"action":"reschedule","starts_at":"2031-02-03T10:30"})
    request("facilitator","operations/meetings",409,answer)
    assert request("facilitator","operations/meetings")["items"][0]["response"]=="invited"
    request("assignedTeacher","operations/meetings",data={**answer,"revision":2,"action":"cancel"})
    assert request("facilitator","operations/meetings")["items"][0]["cancelled"]
    # Evidence uses the same private scanner as class content. Exercise an interrupted retry,
    # the signature allowlist in the disposable copy and an unavailable real scanner separately.
    from role_findings_test import material_samples
    content=material_samples()["note.pdf"]
    from school_inbox_test import check_inbox_files
    count+=check_inbox_files(base,opener,tokens,guard,scan,textbook())
    evidence_job=request("facilitator","operations/work",data={**task,"title":"Task document"})["id"]
    def evidence(actor,status,body=None,file_key=None,employee=None):
        nonlocal count
        guard()
        path=base+'/api/operations/'+('work/evidence' if employee is None else 'employment/document')
        headers={"Authorization":"Bearer "+tokens[actor]}
        if body is not None:
            boundary='AcademixyTask12345'
            headers["Content-Type"]="multipart/form-data; boundary="+boundary
            fields=(f'--{boundary}\r\nContent-Disposition: form-data; name="task"\r\n\r\n{evidence_job}\r\n'
                    f'--{boundary}\r\nContent-Disposition: form-data; name="revision"\r\n\r\n1\r\n'
                    f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="evidence.pdf"\r\nContent-Type: application/pdf\r\n\r\n')
            if employee is not None:
                fields=fields.replace('name="task"','name="employee"').replace(f'\r\n{evidence_job}\r\n',f'\r\n{employee}\r\n',1)
            body=fields.encode()+body+f'\r\n--{boundary}--\r\n'.encode()
        else: path+='?file='+file_key+('' if employee is None else '&employee='+str(employee))
        try: result=opener.open(urllib.request.Request(path,data=body,headers=headers),timeout=12)
        except urllib.error.HTTPError as error: result=error
        with result:
            assert result.status==status,("evidence",actor,status,result.status)
            count+=1
            if status>=400: return
            if body is not None: return json.load(result)["data"]
            assert "no-store" in result.headers["Cache-Control"] and result.headers.get_content_type()=="application/pdf"
            assert result.read()==content
    docs='operations/employment/files?employee='+str(teacher)
    withdraw='operations/employment/document'
    assert request("assignedTeacher",docs)['files']==[]
    assert request("fixtureStaff","operations/employment")['documents'] is False
    for who in ['fixtureStaff','facilitator','outsideAdmin','guardian','learner']:
        request(who,docs,403)
    evidence("assignedTeacher",422,b"not a pdf",employee=teacher)
    evidence("assignedTeacher",403,content,employee=staff)
    evidence("fixtureStaff",403,content,employee=teacher)
    if scan:
        folder=evidence('assignedTeacher',200,content,employee=teacher)['file_key']
        duplicate=evidence('assignedTeacher',200,content,employee=teacher)
        assert duplicate==dict(replayed=True,file_key=folder)
        evidence('fixtureStaff',403,file_key=folder,employee=teacher)
        change("rule",staff,ability="staff.documents",effect="allow")
        assert request("fixtureStaff","operations/employment")["documents"]
        listing=request('fixtureStaff',docs)
        assert len(listing['files'])==1 and not listing['files'][0]['withdraw']
        evidence('fixtureStaff',200,file_key=folder,employee=teacher)
        evidence('fixtureStaff',404,file_key=folder,employee=staff)
        evidence('assignedTeacher',200,file_key=folder,employee=teacher)
        evidence('outsideAdmin',403,file_key=folder,employee=teacher)
        change("rule",staff,ability="staff.profiles",effect="deny")
        evidence('fixtureStaff',403,file_key=folder,employee=teacher)
        change("rule",staff,ability="staff.profiles",effect="reset")
        payload={'employee':teacher,'file':folder}
        request('fixtureStaff',withdraw,403,payload,'PUT')
        request('assignedTeacher',withdraw,data=payload,method='PUT')
        assert not request('lead',docs)['files']
        evidence('assignedTeacher',404,file_key=folder,employee=teacher)
        evidence('lead',404,file_key=folder,employee=teacher)
        evidence('assignedTeacher',409,content,employee=teacher)
        change("rule",staff,ability="staff.documents",effect="reset")
        request('fixtureStaff',docs,403)
    else:
        evidence('assignedTeacher',503,content,employee=teacher)
        assert not request('lead',docs)['files']
    print('Passed school employment file isolation and access controls',flush=True)
    evidence("assignedTeacher",422,b"mismatched pdf")
    evidence("assignedTeacher",422,content+b"x")
    evidence("outsideAdmin",404,content)
    if scan:
        evidence("assignedTeacher",422,content.replace(b"Catalog",b"Changed"))
        key=evidence("assignedTeacher",200,content)["file_key"]
        replay=evidence("assignedTeacher",200,content)
        assert replay==dict(replayed=True,file_key=key)
        evidence("facilitator",200,file_key=key)
        evidence("assignedTeacher",200,file_key=key)
        evidence("outsideAdmin",404,file_key=key)
        evidence("fixtureStaff",404,file_key=key)
        change("position",teacher,titles=["Teacher"],supervisor=owner)
        evidence("facilitator",403,file_key=key)
        stale=next(t for t in request("assignedTeacher","operations/work")["items"] if t["id"]==evidence_job)
        assert stale["frozen"] and not stale["files"] and not stale["actions"]
        update("assignedTeacher","submit",2,403,job=evidence_job)
        change("position",teacher,titles=["Teacher"],unit="Grade 6",supervisor=admin)
    else:
        evidence("assignedTeacher",503,content)
        assert not any(t["files"] for t in request("assignedTeacher","operations/work")["items"])
    centre="operations/communications"
    def communicate(actor,action,status=200,**values):
        return request(actor,centre,status,dict(action=action,**values))
    def lookup(actor,key):
        result=request(actor,centre)
        assert result["send_email"] is False and result["send_sms"] is False
        return next((m for m in result["items"] if m["dispatch_key"]==key),None)
    def preview(channel,key,recipients,kind='selected'):
        return dict(dispatch_key=key*32,title="Synthetic reading notice",body="Read the sample pages.",
                    channel=channel,target_kind=kind,recipients=recipients)
    recipients=request("assignedTeacher",centre)["contacts"]
    assert recipients and all('email' not in c and 'phone' not in c for c in recipients)
    assert any(c['id']==parent for c in recipients)
    assert not request("guardian",centre)["internal"]
    assert "/dashboard/communications-centre" in request("guardian","auth/me")["navigation"]["pages"]
    notice=preview("internal","a",[admin,parent,admin])
    communicate("guardian","preview",403,**notice)
    communicate("assignedTeacher","preview",403,**preview("internal","b",[],"all"))
    communicate("otherTeacher","preview",403,**notice)
    sent=communicate("assignedTeacher","preview",**notice)
    key=sent["dispatch_key"]
    assert communicate("assignedTeacher","preview",**notice)["replayed"]
    communicate("assignedTeacher","preview",409,**{**notice,"title":"Something else"})
    assert lookup("guardian",key) is None
    assert lookup("assignedTeacher",key)["totals"]["included"]==2
    communicate("facilitator","publish",403,dispatch_key=key,revision=1)
    communicate("assignedTeacher","publish",dispatch_key=key,revision=1)
    communicate("assignedTeacher","publish",403,dispatch_key=key,revision=1)
    assert lookup("outsideAdmin",key) is None and lookup("unlinked",key) is None
    incoming=lookup("guardian",key)
    assert "totals" not in incoming and incoming["body"]==notice["body"]
    communicate("unlinked","read",403,dispatch_key=key)
    communicate("guardian","read",dispatch_key=key)
    assert lookup("assignedTeacher",key)["opened"]==1
    communicate("learner","preferences",403,sms=True,email=True)
    communicate("guardian","preferences",sms=True,email=True)
    communicate("facilitator","preferences",sms=True,email=True)
    sms=preview("sms","c",[parent,admin,staff])
    key=communicate("assignedTeacher","preview",**sms)["dispatch_key"]
    estimate=lookup("assignedTeacher",key)["estimate"]
    if portal:
        assert estimate["rehearsal"] and estimate["tenths"]==10 and set(estimate)=={"rehearsal","version","tenths","expires"}
        assert not lookup("assignedTeacher",communicate("assignedTeacher","preview",**{**sms,"dispatch_key":"9"*32,"body":"Complex → text"})["dispatch_key"])["estimate"]
    else:
        assert estimate is None
    assert lookup("assignedTeacher",key)["totals"]==dict(selected=3,included=1,duplicates=1,no_contact=1,no_consent=0)
    communicate("assignedTeacher","publish",403,dispatch_key=key,revision=1)
    communicate("assignedTeacher","submit",dispatch_key=key,revision=1)
    communicate("assignedTeacher","approve",403,dispatch_key=key,revision=2)
    communicate("facilitator","approve",403,dispatch_key=key,revision=2)
    assert not lookup("guardian",key)
    communicate("guardian","preferences",sms=False,email=False)
    communicate("lead","approve",409,dispatch_key=key,revision=2)
    communicate("lead","reject",422,dispatch_key=key,revision=2)
    communicate("lead","reject",dispatch_key=key,revision=2,note="Refresh recipients")
    assert lookup("assignedTeacher",key)["state"]=="rejected"
    email=preview("email","d",[admin,parent])
    key=communicate("assignedTeacher","preview",**email)["dispatch_key"]
    assert lookup("assignedTeacher",key)["totals"]["no_consent"]==1
    estimate=lookup("assignedTeacher",key)["estimate"]
    assert (estimate is None) if not portal else (estimate["tenths"]==2 and estimate["rehearsal"])
    communicate("assignedTeacher","submit",dispatch_key=key,revision=1)
    change("rule",teacher,ability="messages.external",effect="deny")
    communicate("lead","approve",403,dispatch_key=key,revision=2)
    change("rule",teacher,ability="messages.external",effect="reset")
    outcome=communicate("lead","approve",dispatch_key=key,revision=2)
    assert outcome==dict(state="approved",external_sent=False)
    assert lookup("facilitator",key) is None
    communicate("lead","send",403,dispatch_key=key,revision=3)
    communicate("assignedTeacher","send",403,dispatch_key=key,revision=3)
    def simulate(actor,key,status=200,revision=3):
        return request(actor,"operations/simulation",status,dict(dispatch_key=key,revision=revision))
    simulate("assignedTeacher",key,403 if portal else 404)
    if portal:
        change("rule",teacher,ability="messages.send",effect="allow")
        simulate("lead",key,403)
        simulate("assignedTeacher",key,409,revision=2)
        communicate("assignedTeacher","send",403,dispatch_key=key,revision=3)
        for channel in ["email","sms"]:
            if channel=="sms":
                key=communicate("assignedTeacher","preview",**preview(channel,"f",[admin]))["dispatch_key"]
                communicate("assignedTeacher","submit",dispatch_key=key,revision=1)
                simulate("assignedTeacher",key,403)
                communicate("lead","approve",dispatch_key=key,revision=2)
            assert simulate("assignedTeacher",key)==dict(delivered=0,failed=1,replayed=0,external_sent=False)
            communicate("facilitator","preferences",sms=False,email=False)
            simulate("assignedTeacher",key,409)
            communicate("facilitator","preferences",sms=True,email=True)
            assert simulate("assignedTeacher",key)==dict(delivered=1,failed=0,replayed=0,external_sent=False)
            assert simulate("assignedTeacher",key)==dict(delivered=0,failed=0,replayed=1,external_sent=False)
        change("rule",teacher,ability="messages.send",effect="reset")
        simulate("assignedTeacher",key,403)
    material='academics/courses/'+fixture['code']+'/materials'
    listing=material+'?subject_code=FG00123456789'
    def book(actor,visibility,status):
        nonlocal count
        guard()
        fields=dict(action="upload",subject_code="FG00123456789",title="Practice book.pdf",visibility=visibility,folder="textbooks")
        body=b''.join(f'--testbook\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k,v in fields.items())
        body+=b'--testbook\r\nContent-Disposition: form-data; name="file"; filename="practice.pdf"\r\nContent-Type: application/pdf\r\n\r\n'+textbook()+b'\r\n--testbook--\r\n'
        http=urllib.request.Request(base+'/api/'+material,data=body,headers={"Authorization":"Bearer "+tokens[actor],"Content-Type":"multipart/form-data; boundary=testbook"})
        try: res=opener.open(http,timeout=15)
        except urllib.error.HTTPError as ex: res=ex
        with res:
            result=json.load(res)
            assert res.status==status,("book",actor,res.status,status,result.get("message"))
            count+=1
            return result.get("data")
    assert not request("guardian",listing)["editable"]
    # "unlinked" is a linked grandparent, unrelated to the meeting but entitled to the class book.
    assert not request("unlinked",listing)["editable"]
    request("groupGuardian",listing,403)
    request("outsideGuardian",listing,403)
    book("guardian","visible",403)
    change("rule",teacher,ability="materials.share",effect="deny")
    book("assignedTeacher","visible",403)
    assert not request("assignedTeacher",listing)["editable"]
    change("rule",teacher,ability="materials.share",effect="reset")
    book("assignedTeacher","draft",200 if scan else 503)
    if scan:
        assert book("assignedTeacher","visible",200)["replayed"]
        draft=request("assignedTeacher",listing)["items"]
        assert len(draft)==1 and not request("guardian",listing)["items"]
        url=listing+'&open='+str(draft[0]["id"])
        request("guardian",url,403)
        request("assignedTeacher",material,data=dict(action="release",id=draft[0]["id"],subject_code="FG00123456789",visibility="visible"))
        for actor in ["guardian","learner"]:
            for attempt in range(2):
                assert len(request(actor,listing)["items"])==1
                with opener.open(urllib.request.Request(base+'/api/'+url,headers={"Authorization":"Bearer "+tokens[actor]}),timeout=12) as res:
                    assert res.read()==textbook()
                    count+=1
        request("groupGuardian",url,403)
        request("outsideGuardian",url,403)
        request("otherTeacher",url,403)
    from school_credit_test import check_credits
    if checkout:
        # Match only generated fixture accounts. Selecting an account here cannot
        # authorise an order. The API checks the session and current grant again.
        import base64
        buyers={}
        for handle in ('lead','facilitator','assignedTeacher'):
            encoded=tokens[handle].split('.')[1]
            claims=json.loads(base64.urlsafe_b64decode(encoded+'='*(-len(encoded)%4)))
            proof=claims['central_login']
            assert int(claims['school_id'])==int(school) and proof['issuer']=='https://auth.fixture.test'
            buyer=(proof['issuer'],proof['sub'],handle=='lead')
            assert buyer not in buyers
            buyers[buyer]=handle
        def active_purchase(record):
            # The mock provider asks the synthetic school to confirm the buyer and order again.
            guard()
            user=buyers.get((record['issuer'],record['subject'],record['owner']))
            if not user or record['source_id']!=str(school):
                return False
            http=urllib.request.Request(base+'/api/operations/credits',headers={'Authorization':'Bearer '+tokens[user]})
            try:
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(http,timeout=15) as response:
                    info=json.load(response)['data']
            except urllib.error.HTTPError:
                return False
            return info.get('billing',{}).get('can_buy') and any(
                r['request_key']==record['key'] and r['state']=='checkout' and r['current'] and r['mine']
                and r['quantity']==record['quantity'] and r['quoted_cents']==record['cents']
                and r['purpose']==record['purpose'] and r['pricing_version']==record['pricing_version']
                for r in info['orders'])
        checkout.validate=active_purchase
    check_credits(portal,request,change,teacher,admin,tokens,school,checkout,by_name["Unassigned Teacher Test"])
    from school_reports_test import check_reports
    binaries=check_reports(request,change,teacher,opener,base,tokens,fixture,guard)
    from school_family_test import check_family
    binaries+=check_family(request,change,teacher,opener,base,tokens,fixture,guard,scan)
    access="operations/memberships"
    for user in ["assignedTeacher","fixtureStaff","outsideAdmin","facilitator","guardian"]:
        request(user,access,403)
    members=request("lead",access)["people"]
    assert all(p['id']!=owner and p['role'] not in ['developer','owner'] for p in members)
    target=next(p for p in members if p['id']==admin)
    assert not target['paused'] and target['level']=='full'
    assert request("lead",access+"?search="+target["code"])["people"]==[target]
    change('rule',admin,ability='audit.view',effect='allow')
    change('rule',admin,ability='people.create',effect='allow')
    change('rule',admin,ability='messages.internal',effect='deny')
    pending=request('facilitator','operations/members/invite',data={**sample,'email':'pending@invite.invalid','supervisor':None})
    pause=dict(person=admin,pause=True,revision=target['revision'],reviewed=True)
    request('lead',access,403,{**pause,'person':owner},'PUT')
    request('lead',access,409,{**pause,'revision':'old'},'PUT')
    request('fixtureStaff',access,403,pause,'PUT')
    before=request('facilitator','auth/switch-school',data={'school_id':school})
    tokens["sessionBefore"]=before["token"]
    request('sessionBefore','auth/me')
    request('lead',access,data=pause,method='PUT')
    request('lead',access,409,pause,'PUT')
    for old in ["facilitator","sessionBefore"]:
        request(old,'auth/me',401)
        request(old,'operations/meetings',401)
    assert not any(p['id']==admin for p in request('lead','operations/organisation')['people'])
    assert not request('lead','operations/members')['pending']
    request('smsReadOnlyAdmin','auth/me')
    request('smsReadOnlyAdmin','auth/switch-school',403,{'school_id':school})
    held=next(p for p in request('lead',access)['people'] if p['id']==admin)
    assert held['paused'] and held['revision']!=target['revision'] and held['can_resume']
    request('lead',access,data={**pause,'pause':False,'revision':held['revision']},method='PUT')
    request("sessionBefore","auth/me",401)
    request("sessionBefore","auth/refresh",401,dict(refresh_token=before['refresh_token']))
    tokens["resumed"]=request('smsReadOnlyAdmin','auth/switch-school',data={'school_id':school})["token"]
    request('resumed','auth/me')
    request('resumed','dashboard/activity',403)
    request('resumed','operations/members',403)
    assert 'Blocked'==next(p for p in request('lead','operations/organisation')['people'] if p['id']==admin)['decisions']['messages.internal']
    accept_link(pending["fragment"],'pending@invite.invalid',False)
    print('Passed single-school pause, separate active membership, stale session and explicit resumption',flush=True)
    tokens["facilitator"]=tokens["resumed"]  # negative permissions must exercise a current session
    check_directory(request,accept_link,change)
    return count+binaries
