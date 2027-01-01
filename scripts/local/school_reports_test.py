"""Check fresh decisions, projection of released work and download contents."""
import io
import urllib.request
import zipfile


def check_reports(request,change,teacher,opener,base,tokens,fixture,guard):
    binary=0
    def download(actor,path,kind):
        nonlocal binary
        guard()
        http=urllib.request.Request(base+'/api/'+path+'&format='+kind,headers={'Authorization':'Bearer '+tokens[actor]})
        try: res=opener.open(http,timeout=18)
        except urllib.error.HTTPError as ex:
            raise AssertionError((actor,path,kind,ex.code,ex.read()[:120])) from None
        with res:
            assert 'no-store' in res.headers['Cache-Control'] and 'attachment' in res.headers['Content-Disposition']
            data=res.read()
            if kind=='pdf': assert data.startswith(b'%PDF-') and b'%%EOF' in data[-120:]
            if kind=='xlsx':
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    assert z.testzip() is None and 'xl/worksheets/sheet1.xml' in z.namelist()
            binary+=1
            return data
    path='operations/reports?kind='
    staff='assignedTeacher'
    for actor in ['guardian','learner',staff]:
        request(actor,'role-management/roles',403)
        assert 'settings:roles' not in request(actor,'auth/me')['navigation']['actions']
    for actor in ['lead','facilitator']:
        rights=request(actor,'auth/me')['navigation']['actions']
        assert 'settings:roles' in rights and ('settings:roles-write' in rights)==(actor=='lead')
        request(actor,'role-management/roles')
    request('facilitator','role-management/roles',403,{})
    print('Passed custom role visibility, owner management and admin write denial',flush=True)
    codes=fixture['studentCodes']
    personal=path+'attendance&student_code='+codes['learner']
    sibling=path+'results&student_code='+codes['sibling']
    for actor in ['learner','guardian']:
        assert '/dashboard/work-reports' in request(actor,'auth/me')['navigation']['pages']
        assert set(request(actor,'operations/report-options'))=={'attendance','results'}
        assert request(actor,personal)['tables'][0]['rows'][0][1]=='present'
        request(actor,path+'attendance&format=xlsx',403)
        request(actor,path+'statement&format=pdf',403)
        request(actor,personal+'&from=2030-01-01&to=2029-12-31',422)
    request('learner',sibling+'&format=pdf',403)
    request('outsideGuardian',personal+'&format=xlsx',403)
    request('assignedTeacher',personal,403)
    if request('facilitator','auth/me').get('finance_pilot'):
        assert len(request('facilitator',path+'statement')['tables'])==2
        for fmt in ['pdf','xlsx']:
            download('facilitator',path+'statement',fmt)
        print('Passed finance pilot statement PDF and Excel',flush=True)
    else:
        request('facilitator',path+'statement',403)
    marks=request('guardian',sibling)['tables'][0]['rows']
    assert len(marks)==1 and float(marks[0][-1])==81
    assert b'present' in download('learner',personal,'csv')
    download('guardian',sibling,'xlsx')
    download('learner',personal,'pdf')
    print('Passed scoped family reports and unrelated learner denials',flush=True)
    for who in ['learner','guardian','otherTeacher','fixtureStaff','facilitator']:
        request(who,path+'audit',403)
    assert 'audit' not in request('lead','operations/report-options')
    period='&from=2027-01-01&to=2027-02-28'
    work=path+'work'+period
    assert 'Grade exercise' in str(request(staff,work))
    assert b'Grade exercise' in download(staff,work,'csv')
    request('guardian',work,403)
    request(staff,path+'work&from=2027-01-01&to=2026-02-28',422)
    team=request('facilitator',path+'team'+period)
    assert 'Assigned Teacher Test' in str(team) and 'Grade exercise' not in str(team)
    for key in ['school','communication']:
        for who in [staff,'fixtureStaff','guardian']:
            request(who,path+key,403)
        result=request('facilitator',path+key)
        assert result['tables'] and 'email_address' not in str(result) and 'school_operations' not in str(result)
        if key=='communication': assert dict(result['cards'])['Messages']>0 and dict(result['cards'])['External deliveries']==0
    change('rule',teacher,ability='operations.report',effect='allow')
    redacted=request(staff,path+'school'+period)
    assert set(dict(redacted['cards']))=={'Period','Completed work','Scheduled meetings'}
    assert dict(redacted['cards'])['Period']=='2027-01-01 to 2027-02-28'
    assert len(redacted['tables'])==1 and 'Grade exercise' not in str(redacted)
    assert b'Attendance captured' not in download(staff,path+'school'+period,'csv')
    change('rule',teacher,ability='operations.report',effect='reset')
    request(staff,path+'school'+period+'&format=csv',403)
    print('Passed work, team, communication and operational summaries including restricted delegation',flush=True)
    audit=path+'audit'
    assert request('lead',audit)['tables'][0]['rows']
    change('rule',teacher,ability='audit.view',effect='allow')
    assert not request(staff,audit)['export']
    request(staff,audit+'&format=pdf',403)
    change('rule',teacher,ability='audit.export',effect='allow')
    assert 'School operations' in download(staff,audit,'csv').decode('utf-8')
    change('rule',teacher,ability='audit.view',effect='reset')
    request(staff,audit+'&format=csv',403)
    change('rule',teacher,ability='audit.export',effect='reset')
    print('Passed restricted audit and independently revoked export',flush=True)
    cls=path+'class'
    cl=cls+'&class_code='+fixture['code']+'&subject_code=FG00123456789'
    for who in ['guardian','learner','fixtureStaff','otherTeacher','outsideAdmin']:
        request(who,cl,403)
    assert request(staff,cls)['classes']
    request(staff,cl+'&term=2',422)
    request(staff,cl+'&from=2026-01-01',422)
    request(staff,cl+'&student_code=AA99999999999',403)
    report=request(staff,cl)
    assert len(report['learners'])==2 and report['export'] and not report['papers']
    learner=cl+'&student_code='+fixture['studentCodes']['learner']
    report=request(staff,learner)
    assert 'Clear answer. Add an example.' in str(report) and 'Private first impression' not in str(report)
    assert 'Recorded marks awaiting release' in dict(report['cards'])
    assert 'Recorded marks awaiting release' not in dict(request('facilitator',learner)['cards'])
    quiz=next(p['code'] for p in report['papers'] if p['code'].startswith('quiz-'))
    paper=learner+'&paper='+quiz
    for who in ['guardian','facilitator','learner','otherTeacher']:
        request(who,paper,403)
    assert 'Restricted marking guide' not in str(request(staff,paper))
    request(staff,paper+'&keys=1',403)
    change('rule',teacher,ability='assessment.keys',effect='allow')
    assert 'Restricted marking guide' in str(request(staff,paper+'&keys=1'))
    assert b'Restricted marking guide' in download(staff,paper+'&keys=1','csv')
    change('rule',teacher,ability='assessment.keys',effect='reset')
    request(staff,paper+'&keys=1&format=csv',403)
    change('rule',teacher,ability='assessment.evidence',effect='deny')
    assert not request(staff,learner)['papers']
    request(staff,paper,403)
    change('rule',teacher,ability='assessment.evidence',effect='reset')
    download(staff,paper,'xlsx')
    download(staff,paper,'pdf')
    download(staff,learner,'pdf')
    assert b'Clear answer' in download(staff,learner,'csv')
    card="pdf/report-card/"+fixture['studentCodes']['learner']+"/1?year=2026"
    for person in [staff,'guardian']:
        http=urllib.request.Request(base+'/api/'+card,headers={'Authorization':'Bearer '+tokens[person]})
        with opener.open(http,timeout=18) as response:
            assert response.read().startswith(b'%PDF-')
            binary+=1
    assert 'academic:download' in request(staff,'auth/me')['navigation']['actions']
    assert request(staff,'reports/workspace?type=school')['can_export'] is True
    change('rule',teacher,ability='academic.export',effect='deny')
    assert 'academic:download' not in request(staff,'auth/me')['navigation']['actions']
    assert request(staff,'reports/workspace?type=school')['can_export'] is False
    request(staff,'reports/workspace?type=school&format=pdf',403)
    request(staff,card,403)
    assert not request(staff,learner)['export']
    for format in ['pdf','csv','xlsx']:
        request(staff,learner+'&format='+format,403)
    change('rule',teacher,ability='academic.export',effect='reset')
    assert request(staff,'reports/workspace?type=school')['can_export'] is True
    admin=next(p['id'] for p in request('lead','operations/organisation')['people'] if p['name']=='Fixture Admin Test')
    change('rule',admin,ability='academic.export',effect='deny')
    for file in ['export/grades/csv','export/students/pdf','export/attendance/csv','reports/workspace?type=school&format=csv',card]:
        request('facilitator',file,403)
    change('rule',admin,ability='academic.export',effect='reset')
    print('Passed assigned class, learner, response and guide exports with revocation',flush=True)
    return binary
