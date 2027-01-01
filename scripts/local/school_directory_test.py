"""Directory contact, verified identity link and scoped school suspension regressions."""

def check_directory(request, accept_link, grant=None):
    def members():
        rows=request("lead","operations/memberships")["people"]
        return {p["id"]:p for p in rows}
    def review(row,role):
        return request("lead","operations/members/review",data={"role":role,"email":row["email"]})["choices"]
    before=members()
    for who in ["lead","facilitator"]:
        request(who,"users",403,{"email":"no-direct-access@example.invalid","role":"teacher"})
        request(who,"users/FA00000000001/schools",403,{"role":"teacher"})
        request(who,"users/FA00000000001/roles",403,{"role_id":1})
        request(who,"users/FA00000000001/roles/1",403,{},"DELETE")
    assert 'directory:restore' in request("lead","auth/me")["navigation"]["actions"]
    assert 'directory:restore' not in request("facilitator","auth/me")["navigation"]["actions"]
    admin=next(p for p in before.values() if p["name"]=="Fixture Admin Test")["id"]
    for title in ('Deputy','Manager','Deputy','Deputy','Manager'):
        updated=request("facilitator","users/"+str(admin)+"/profile",data={"title":title},method="PUT")
        assert updated["title"]==title
    request("lead","users/"+str(admin)+"/profile",403,{"title":"Blocked"},"PUT")
    request("facilitator","users/FA00000000001/schools/AA00000000001",403,{},"DELETE")
    records={}
    for directory,role,code in [
        ("students","student",201),("teachers","teacher",201),("staff","staff",200),
        ("parents","parent",201),("drivers","driver",201)
    ]:
        row=dict(first_name="Fictional",last_name=role.title(),email="fixture-"+role+"@directory.invalid",phone="0700000012")
        if role=="driver":
            row.update(license_number="DEMO-LIC-1",license_expiry_date="2035-01-01",emergency_contact_name="Test Control",
                       emergency_contact_phone="0700000013",license_class="C")
        request("lead",directory,422,{**row,"password":"invalid"})
        request("lead",directory,422,{**row,"user_id":99})
        request("lead",directory,code,row)
        request("lead",directory,409,row)
        choices=review(row,role)
        assert len(choices)==1 and choices[0]["last_name"]==role.title(), (directory,choices)
        rid=choices[0]["id"]
        records[role]=(row,rid)
        detail=request("lead",directory+"/"+str(rid))
        assert not detail.get("user_id") and detail["email"]==row["email"] and detail["phone"]==row["phone"], (directory,list(detail))
        request("lead",directory+"/"+str(rid),422,{"user_id":1},"PUT")
        assert not request("lead","imports/"+directory+"/preview",data={"csv":",".join(row)+"\n"+",".join(row.values())})["valid"]
        imported={**row,"first_name":"Imported","email":"second-"+row["email"]}
        if role=="driver": imported["license_number"]="DEMO-LIC-2"
        preview=request("lead","imports/"+directory+"/preview",data={"csv":",".join(imported)+"\n"+",".join(imported.values())})
        assert preview["valid"],(directory,preview.get("errors"))
        for _ in range(2):
            receipt=request("lead","imports/"+directory+"/commit",201,{"token":preview["token"]})
            assert receipt["count"]==1 and receipt["outcome"]=="COMMITTED"
        assert len(review(imported,role))==1
        path=directory+"/"+str(rid)
        field="employment_status" if role=="driver" else "status"
        request("lead",path,data={field:"inactive"},method="PUT")
        restore={field:"active","expected_status":"inactive"}
        request("lead",path,409,{**restore,"expected_status":"active"},"PUT")
        request("facilitator",path,403,restore,"PUT")
        if role=="student" and grant:
            grant("rule",admin,ability="people.restore",effect="allow")
            assert 'directory:restore' in request("facilitator","auth/me")["navigation"]["actions"]
            request("facilitator",path,data=restore,method="PUT")
            grant("rule",admin,ability="people.restore",effect="reset")
            assert 'directory:restore' not in request("facilitator","auth/me")["navigation"]["actions"]
        else:
            request("lead",path,data=restore,method="PUT")
        request("lead",path,409,restore,"PUT")
        assert request("lead",path)[field]=="active"
    print("Passed record restore, stale status, legacy role and self-profile checks",flush=True)
    assert members()==before, "Contact entry or CSV created a login"
    print("Passed directory-only manual and CSV records for five roles, including driver without login",flush=True)
    for n,role in enumerate(["student","driver","teacher"]):
        row,rid=records[role]
        target=("drivers" if role=="driver" else role+"s")+"/"+str(rid)
        subject="f50a12ee-ac49-4fb7-b238-bb9db26064a"+str(n)
        pending=request("lead","operations/members/invite",data={
            "name":"Fictional "+role.title(),"email":row["email"],"role":role,"record":rid,"reviewed":True})
        previous=members()
        if role=="teacher":
            request("lead",target,data={"email":"different@directory.invalid"},method="PUT")
            accept_link(pending["fragment"],row["email"],False,subject)
            assert members()==previous
            request("lead","operations/members/cancel",data={"request_key":pending["request_key"]})
            continue
        accept_link(pending["fragment"],row["email"],True,subject)
        accept_link(pending["fragment"],row["email"],False,subject)
        after=members()
        created=list(set(after)-set(previous))
        assert len(created)==1 and after[created[0]]["role"]==role
        uid=created[0]
        request("lead",target,data={"first_name":"Corrected","email":role+"-updated@directory.invalid"},method="PUT")
        assert members()[uid]==after[uid], "A school record edit rewrote the login identity"
        if role=="driver":
            request("lead",target,422,{"employment_status":"invalid"},"PUT")
            # A retried PUT is harmless. Separate changes inside a second must each work.
            for value in ('Corrected','Revised','Corrected','Revised','Revised','Corrected'):
                request("lead",target,data={"first_name":value},method="PUT")
        request("lead",target,data={"employment_status" if role=="driver" else "status":"inactive"},method="PUT")
        held=members()[uid]
        assert held["paused"] and held["needs_record"] and not held["can_resume"]
        payload=dict(person=uid,pause=False,reviewed=True,revision=held["revision"])
        request("lead","operations/memberships",409,payload,"PUT")
        request("lead",target,data={"employment_status" if role=="driver" else "status":"active"},method="PUT")
        restored=members()[uid]
        assert restored["paused"] and restored["can_resume"]
        request("lead","operations/memberships",data={**payload,"revision":restored["revision"]},method="PUT")
        assert not members()[uid]["paused"]
        # Pausing the membership first must not bypass a later profile archive.
        request("lead","operations/memberships",data={**payload,"pause":True,"revision":members()[uid]["revision"]},method="PUT")
        manual=members()[uid]
        assert manual["paused"] and manual["can_resume"]
        state_field="employment_status" if role=="driver" else "status"
        request("lead",target,data={state_field:"inactive"},method="PUT")
        inactive=members()[uid]
        assert inactive["needs_record"] and not inactive["can_resume"]
        for revision in (manual["revision"],inactive["revision"]):
            request("lead","operations/memberships",409,{**payload,"revision":revision},"PUT")
        request("lead",target,data={state_field:"active"},method="PUT")
        assert members()[uid]["paused"] and members()[uid]["can_resume"]
        request("lead","operations/memberships",409,{**payload,"revision":inactive["revision"]},"PUT")
        request("lead","operations/memberships",data={**payload,"revision":members()[uid]["revision"]},method="PUT")
    row,rid=records["staff"]
    before=members()
    offer=request("lead","operations/members/invite",data={
        "name":"Fictional Staff","email":row["email"],"role":"staff","reviewed":True})
    accept_link(offer["fragment"],row["email"],True,"f50a12ee-ac49-4fb7-b238-bb9db26064a9")
    after=members()
    uid=next(iter(set(after)-set(before)))
    assert after[uid]["can_link"]
    selection=dict(person=uid,revision=after[uid]["revision"])
    for actor in ["fixtureStaff","assignedTeacher","outsideAdmin"]:
        request(actor,"operations/memberships/review",403,selection)
    review_card=request("lead","operations/memberships/review",data=selection)
    assert review_card["choices"][0]["id"]==rid and review_card["email"]==row["email"]
    link={**selection,"review":review_card["review"],"record":rid,"reviewed":True}
    path="operations/memberships/profile"
    request("lead",path,409,{**link,"record":999999},"PUT")
    request("lead","staff/"+str(rid),data={"first_name":"Revised"},method="PUT")
    request("lead",path,409,link,"PUT")
    link["review"]=request("lead","operations/memberships/review",data=selection)["review"]
    request("lead",path,data=link,method="PUT")
    assert not members()[uid]["can_link"]
    request("lead",path,409,link,"PUT")
    print("Passed verified member profile review, owner restriction, stale preview protection and binding",flush=True)
    print("Passed verified driver and learner links, contact edits, stale invitation and owner-only recovery",flush=True)
