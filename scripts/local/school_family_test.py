"""Two siblings, a teacher/guardian, the unassigned class and a learner without a login."""
import urllib.request


def check_family(request,change,teacher,opener,base,tokens,fixture,guard,scan):
    route="operations/family"
    links=route+"-links"
    calendar="operations/meetings"
    name="/dashboard/my-family"
    def visible(who): return name in request(who,"auth/me")["navigation"]["pages"]
    s=fixture["studentCodes"]
    junior=route+"?child="+s['sibling']
    first=route+"?child="+s['learner']
    card="operations/family-report?child="+s['sibling']+"&term=1&year=2026"
    for actor in ["assignedTeacher","fixtureStaff","learner","facilitator"]:
        assert not visible(actor)
        request(actor,route,403)
    assert visible('guardian')
    both=request("guardian",first)
    assert {x['code'] for x in both['children']}=={s['learner'],s['sibling']}
    assert 'Teaching exercise' in str(both['dates']) and 'Progress meeting' not in str(both['dates'])
    assert 'Clear answer. Add an example.' in str(both['results']) and 'Private first impression' not in str(both)
    assert len(both['days'])==1 and both['days'][0]['status']=='present'
    secondary=request("guardian",junior)
    assert len(secondary['days'])==1 and secondary['days'][0]['status']=='late'
    assert len(secondary['marks'])==1 and float(secondary['marks'][0]['percentage'])==81
    assert 'Teaching exercise' not in str(secondary) and 'Clear answer.' not in str(secondary)
    for who,child in [('guardian','peer'),('guardian','outsider'),('outsideGuardian','sibling'),('unlinked','sibling')]:
        request(who,route+"?child="+s[child],403)
        request(who,card.replace(s['sibling'],s[child]),403)
    assert len(request('outsideGuardian',route)['children'])==1
    request('guardian',card.replace("term=1","term=5"),422)
    private="operations/family-books/"+s['learner']+"?subject_code=FG00123456789"
    assert bool(request("guardian",private)["items"])==scan
    request("guardian",private.replace(s['learner'],s['sibling']),403)
    request("assignedTeacher",private,403)
    # Associate a calendar item with a child only if that exact current guardian was invited.
    contacts=request('assignedTeacher',calendar)['contacts']
    guest=next(item for item in contacts if item['name']=='Fixture Guardian Test')
    assert [x['code'] for x in guest['children']]==[s['learner']]
    event=dict(action='create',title='Family discussion',venue='Grade room',duration=20,agenda='Private agenda',
               starts_at='2031-02-04T14:00',participants=[guest['id']],child=s['learner'])
    request('assignedTeacher',calendar,403,{**event,'child':s['sibling']})
    request('assignedTeacher',calendar,403,{**event,'child':s['peer']})
    request('assignedTeacher',calendar,422,{**event,'participants':[guest['id'],guest['id']]})
    request('assignedTeacher',calendar,data=event)
    dates=request('guardian',first)['dates']
    assert 'Family discussion' in str(dates) and 'Private agenda' not in str(dates)
    assert 'Family discussion' not in str(request('guardian',junior))
    assert 'Family discussion' not in str(request('unlinked',first))
    # HR and the current teacher cannot grant the family link. Owner review and employee acceptance both required.
    candidates=links+'?person='+str(teacher)
    for who in ['assignedTeacher','fixtureStaff','facilitator']: request(who,candidates,403)
    choices=request("lead",candidates)["choices"]
    assert len(choices)==1 and choices[0]['learners']==1
    offer=dict(action='offer',person=teacher,guardian=choices[0]['id'],checked=True)
    for who in ['assignedTeacher','fixtureStaff','facilitator']: request(who,links,403,offer)
    request('lead',links,403,{**offer,'checked':False})
    request('lead',links,403,{**offer,'guardian':999999})
    request('lead',links,data=offer)
    assert visible('assignedTeacher')
    pending=request('assignedTeacher',route)
    assert not pending['children'] and not pending['link']['accepted'] and 'Sunbeam' not in str(pending)
    request('assignedTeacher',card,403)
    ticket=pending['link']['ticket']
    accept=dict(action='accept',ticket=ticket,checked=True)
    request('assignedTeacher',links,422,{**accept,'checked':False})
    request('facilitator',links,403,{**accept,'person':teacher})
    request('assignedTeacher',links,data=accept)
    request('assignedTeacher',links,403,accept)
    assert len(request('assignedTeacher',junior)['children'])==1
    request('assignedTeacher',first,403)  # teaches First Learner but is not their parent
    request('assignedTeacher',private,403)
    request('assignedTeacher',card.replace(s['sibling'],s['learner']),403)
    request('assignedTeacher','operations/teaching?class_code=FirstGrade001',403)
    for who in ['assignedTeacher','guardian']:
        guard()
        req=urllib.request.Request(base+'/api/'+card,headers={'Authorization':'Bearer '+tokens[who]})
        with opener.open(req,timeout=15) as res:
            assert res.headers.get_content_type()=='application/pdf'
            assert 'no-store' in res.headers['Cache-Control']
            assert res.read().startswith(b'%PDF')
    request('facilitator',calendar,data={**event,'participants':[teacher],'child':s['sibling'],'title':'Staff family meeting'})
    assert 'Staff family meeting' in str(request('assignedTeacher',junior)['dates'])
    assert 'Staff family meeting' in str(request('assignedTeacher',calendar)['items'])
    request('lead',links,data=dict(action='remove',person=teacher,ticket=ticket))
    request('assignedTeacher',card,403)
    request('assignedTeacher',junior,403)
    assert not visible('assignedTeacher')
    assert 'Staff family meeting' not in str(request('assignedTeacher',calendar)['items'])
    assert request('assignedTeacher','operations/teaching?class_code='+fixture['code'])['items']
    # A fresh offer cannot be accepted with the previous ticket.
    request('lead',links,data=offer)
    request('assignedTeacher',links,409,accept)
    new=request('assignedTeacher',route)['link']['ticket']
    request('assignedTeacher',links,data={**accept,'ticket':new})
    print('Passed sibling separation, optional learner login, staff/parent approval and withdrawn access',flush=True)
    return 2
