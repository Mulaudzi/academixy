"""A new high school with two subjects, two direct reports and no learner logins."""
def check_small_school(request,tokens,school):
    tokens['valley']=request('smallOwner','auth/open-school',data={'school_id':school})['token']
    def visit(path='operations/setup',**args):
        return request('valley',path,**args)
    def update(path,data):
        return visit(path,data=data,method='PUT')
    assert not visit()['ready']
    request('smallTeacher','operations/setup',403)
    assert visit('auth/me')['school_type']=='high_school'
    update('settings/school/'+str(school),dict(school_type='high_school',phone='0000000000',address='1 Example Road',city='Example',province='Gauteng'))
    calendar='academics/calendar'
    suggested=visit(calendar+'?year=2027')
    assert len(suggested['periods'])==4
    update(calendar,dict(year=2027,periods=suggested['periods']))
    assert visit(calendar+'?year=2027')['saved']
    assert any(step['done'] and 'calendar' in step['path'] for step in visit()['steps'])
    org='operations/organisation'
    tree=visit(org)
    people={p['name']:int(p['id']) for p in tree['people']}
    assert set(people)=={'Valley Teacher Test','Valley Owner Test','Valley HR Test'}
    for employee,title in [('Valley Teacher Test','Teacher'),('Valley HR Test','HR officer')]:
        update('operations/position',dict(person=people[employee],titles=[title],supervisor=people['Valley Owner Test'],revision=visit(org)['revision']))
    policy='governance/onboarding'
    assert visit(policy)['can_edit']
    recommendations=visit(policy)['config']
    update(policy,{'deletion_approver_role':'owner','role_permissions':recommendations['role_permissions']})
    assert visit(policy)['config']['role_permissions']==recommendations['role_permissions']
    assert not visit()['ready']
    for who in ['smallTeacher','smallHR','smallGuardian']:
        request(who,'dashboard/activity',403)
        request(who,'operations/credits',403)
        request(who,org,403)
    for slot in [0,1]:
        path='operations/teaching?class_code=ValleyRoom001&subject_code=ValleyArea00'+str(slot)
        roster=request('smallTeacher',path)['items']
        assert len(roster)==1 and roster[0]['student_code']=='ValleyPupil01'
        assert roster[0]['account'] is None and len(roster[0]['guardians'])==1
        request('smallHR',path,403)
        request('assignedTeacher',path,403)
    assert 'Valley Teacher Test' in str(request('smallHR','operations/employment'))
    assert 'class' not in request('smallHR','operations/report-options')
    request('smallHR','grades',403)
    request('smallTeacher','operations/employment',403)
    request('smallTeacher','operations/teaching?class_code=ValleyRoom001&subject_code=FG00123456789',403)
    slot=dict(subject_code='ValleyArea000',academic_year=2027,term=1,room='Hall',start_time='09:00',end_time='10:00',day_of_week='tuesday')
    request('smallTeacher','academics/courses/ValleyRoom001/time',data=slot)
    for current in [visit(),visit()]:
        assert current['ready'],[s['label'] for s in current['steps'] if not s['done'] and not s['optional']]
        assert all(s['done'] for s in current['steps'] if not s['optional'])
        assert any(s['optional'] and not s['done'] for s in current['steps'])
    assert visit(policy)['complete']
    children=request('smallGuardian','operations/family')['children']
    assert [x['code'] for x in children]==['ValleyPupil01']
    request('guardian','operations/family?child=ValleyPupil01',403)
    request('smallGuardian','operations/family?child=JuniorCode001',403)
    # An explicit change continues to win over recommendations and existing sessions.
    update(policy,{'role_permissions':{'teacher':{'people':False},'staff':{'people':False}}})
    assert visit(policy)['config']['role_permissions']['teacher']['people'] is False
    request('smallTeacher',path,403)
    request('smallHR','operations/employment',403)
    assert 'teaching:roster' not in request('smallTeacher','auth/me')['navigation']['actions']
    update(policy,{'deletion_approver_role':'owner'})
    request('smallTeacher',path,403)
    assert len(request('smallGuardian','operations/family')['children'])==1
    print('Passed small high school setup and resume, two subjects, HR, guardian without learner login, teacher restrictions and preserved owner choices',flush=True)
