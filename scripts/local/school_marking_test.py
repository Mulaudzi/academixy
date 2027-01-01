"""Simulated AI and assessed work. Never uses a credential or external transport."""


def check_marking(fixture,request,change,teacher,ai):
    classroom=fixture["code"]
    context=dict(class_code=classroom,subject_code="FG00123456789")
    quizzes='academics/quizzes'
    course='academics/courses/'+classroom+'?subject_code=FG00123456789'
    def post(path,payload,status=200,actor='assignedTeacher'):
        return request(actor,path,status,payload)
    def permission(ability,effect):
        change("rule",teacher,ability=ability,effect=effect)
    actions=request("assignedTeacher","auth/me")["navigation"]["actions"]
    assert ('assessment:draft' in actions)==ai
    assert ('assessment:mark' in actions)==ai
    assert 'quiz:review' in actions
    assert 'assessment:mark' not in request('guardian','auth/me')['navigation']['actions']
    roster="operations/teaching?class_code="+classroom+"&subject_code=FG00123456789"
    pupils=request("assignedTeacher",roster)
    assert len(pupils["items"])==2 and pupils["can_meet"] and pupils["can_write"]
    linked=next(s for s in pupils["items"] if s['student_code']==fixture['studentCodes']['learner'])
    assert linked['guardians'] and 'email' not in str(pupils) and 'phone' not in str(pupils)
    for who in ['learner','guardian','otherTeacher','fixtureStaff','outsideAdmin']:
        request(who,roster,403)
    permission('students.view','deny')
    request('assignedTeacher',roster,403)
    permission('students.view','reset')
    draft=dict(context,kind='ai',text='A topic about planets')
    post(quizzes+'/import',draft,403,'learner')
    post(quizzes+'/import',draft,403,'otherTeacher')
    permission('assessment.draft','deny')
    post(quizzes+'/import',draft,403)
    assert 'assessment:draft' not in request('assignedTeacher','auth/me')['navigation']['actions']
    permission('assessment.draft','reset')
    post(quizzes+'/import',dict(draft,text='Do not send someone@example.invalid'),422)
    generated=post(quizzes+'/import',draft,200 if ai else 503)
    first=dict(type='short',prompt='Name a planet',accepted=['Earth'],marks=2,rubric='Name the planet.')
    if ai:
        assert generated['source']=='lufuno'
        first=generated['questions'][0]
    body=dict(context,title='Reading for understanding',minutes=8,ai=ai,immediate=True,
              questions=[first, dict(type="blank",prompt="Write SA",accepted=["SA"],marks=1,case_sensitive=True),
                         dict(type="short",prompt="Explain the idea",accepted=[],marks=3,rubric="Explain clearly"),
                         dict(type="blank",prompt="Name this city",accepted=["Cape Town"],marks=2)])
    if ai:
        permission('assessment.mark','deny')
        post(quizzes,body,403)
        permission('assessment.mark','reset')
    quiz=post(quizzes,body)['code']
    path=quizzes+'/'+quiz
    assert not request('learner',quizzes+'?class_code='+classroom)
    post(path+'/publish',{})
    start=post(path+'/attempt',{'action':'start'},actor='learner')
    assert 'rubric' not in str(start) and 'accepted' not in str(start)
    response=post(path+'/attempt',dict(action='submit',answers=['  EARTh ','sa','Fictional result','  Cape   TOWN  '],
                                       version=start['attempt']['version']),actor='learner')
    assert response['score'] is None and 'feedback' not in response
    queue=path+'/review'
    request('learner',queue,403)
    request('otherTeacher',queue,403)
    row=request('assignedTeacher',queue)[0]
    assert row['grading']==[2,0,None,2] and not row['reviewed_at']
    assert request('assignedTeacher',queue+'?page=2')==[]
    example=dict(kind='quiz',record=quiz,student_code=row['student_code'],item=2,
                question='Explain this example.',answer='One fictional example',rubric='Look for clear reasoning.',reviewed=True)
    helper='operations/marking'
    for actor in ['learner','facilitator','otherTeacher','guardian','outsideAdmin']:
        post(helper,example,403,actor)
    for current in ['assignment','exam']:
        rec=fixture['opsRecords']['submission' if current=='assignment' else 'exam']
        other=dict(example,kind=current,record=rec)
        post(helper,other,403,'otherTeacher')
        post(helper,dict(other,record=9999999),403)
        result=post(helper,other,200 if ai else 503)
        if ai: assert result['maximum']==(12 if current=='assignment' else 20)
    if ai:
        post(helper,dict(example,reviewed=False),422)
        post(helper,dict(example,answer="Contact me at test@example.invalid"),422)
        post(helper,dict(example,item=1),403)
        permission('assessment.mark','deny')
        post(helper,example,403)
        permission('assessment.mark','reset')
        for bad in ['unclear','ambiguous','invalid']:
            assert post(helper,dict(example,answer=bad))['marks'] is None
        suggestion=post(helper,example)
        assert suggestion['marks']==1.5 and suggestion['maximum']==3 and suggestion['requires_review']
        assert request('assignedTeacher',queue)[0]['grading']==row['grading']
    review=dict(student_code=row['student_code'],marks=row['grading'],review_revision=0,feedback='Private first impression',action='draft')
    post(queue,review,403,'facilitator')
    post(queue,dict(review,action='release'),422)
    assert not post(queue,review)['released']
    post(queue,review,409)
    assert request('assignedTeacher',queue)[0]['feedback']=='Private first impression'
    for who in ['learner','guardian']:
        grade=request(who,course)['online_results'][0]
        assert grade['marks'] is None and 'Private first impression' not in str(grade)
    assert 'feedback' not in request('learner',path)
    parent_view=request('guardian','operations/family?child='+fixture['studentCodes']['learner'])
    assert not parent_view['results'] and 'Private first impression' not in str(parent_view)
    release=dict(review,action='release',marks=[2,0,2,2],review_revision=1,feedback='Clear answer. Add an example.')
    permission('grades.update','deny')
    post(queue,release,403)
    permission('grades.update','reset')
    assert post(queue,release)['released']
    post(queue,release,409)
    post(helper,example,403)
    final=request('learner',path)
    assert final['feedback']==release['feedback'] and final['score']==6
    for who in ['learner','guardian']:
        assert request(who,course)['online_results'][0]['marks']==6
    assert request('peer',course)['online_results']==[]
    request('groupGuardian',course,403)
    request('outsideGuardian',course,403)
