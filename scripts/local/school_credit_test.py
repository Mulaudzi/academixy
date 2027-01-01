"""A separate payment simulator. Only this test can settle, never the Academixy HTTP client."""
import json
import urllib.error
import urllib.request
import sqlite3
from contextlib import closing


def check_credits(portal,request,change,teacher,admin,tokens,school,checkout,unverified):
    path='operations/credits'
    def service(action,status=200,actor="lead",**values):
        return request(actor,path,status,dict(action=action,**values))
    def topup(letter,quantity=100,purpose="both"):
        return dict(request_key=letter*32,quantity=quantity,purpose=purpose)
    def confirm(letter,cents=3500):
        return dict(request_key=letter*32,confirmed=True,quoted_cents=cents,pricing_version="rehearsal-only-1")
    def status(letter):
        return dict(request_key=letter*32)
    for actor in ("facilitator","fixtureStaff","assignedTeacher","fixtureDriver","guardian","learner","outsideAdmin","smsReadOnlyAdmin"):
        request(actor,path,403)
        assert "/dashboard/communication-credits" not in request(actor,"auth/me")["navigation"]["pages"]
    assert "/dashboard/communication-credits" in request("lead","auth/me")["navigation"]["pages"]
    for actor in ("smsLocalOwner","smsForeignSubject"):
        tokens["badOwner"]=request(actor,"auth/open-school",data={"school_id":school})["token"]
        request("badOwner",path,403)
    centre=request("lead",path)
    assert not centre["external_delivery"] and not centre["orders"]
    for invalid in ['?page=0','?page[]=1','?page=2.1','?history=rejected','?history[]=paid']:
        request('lead',path+invalid,422)
    assert not request('lead',path+'?history=paid')['orders']
    service("quote",422,**topup('a'),payer='someone-else')
    service("quote",422,**topup('a',0))
    service("quote",422,**topup('a',False))
    service("quote",422,**topup('a'),receipt="forged")
    service("request",**topup('e',200,'email'))
    assert service("request",**topup('e',200,'email'))["replayed"]
    service("request",409,**topup('e',30,'sms'))
    service("confirm",409,**confirm('e'))
    assert service("cancel",**status('e'))["state"]=="cancelled"
    change("rule",teacher,ability="credits.purchase",effect="allow")
    assert not request("assignedTeacher",path)["orders"]
    change("rule",unverified,ability="credits.purchase",effect="allow")
    request("otherTeacher",path,403) # grant without a verified Central identity
    assert "/dashboard/communication-credits" not in request('otherTeacher','auth/me')['navigation']['pages']
    change("rule",unverified,ability="credits.purchase",effect="reset")
    change("rule",teacher,ability="credits.purchase",effect="reset")
    change("rule",admin,ability="credits.purchase",effect="allow")
    assert not request("facilitator",path)["orders"]
    if portal is None:
        assert not centre["available"] and 'billing' not in centre
        service("consent",503,accepted=True,review="invalid")
        service("quote",503,**topup("a"))
        for number in range(23):
            service('request',request_key=format(number,'032x'),purpose='email',quantity=100)
        latest=request('lead',path+'?page=1')
        older=request('lead',path+'?page=2')
        assert len(latest['orders'])==20 and latest['has_more'] and len(older['orders'])==4 and not older['has_more']
        assert len({o['request_key'] for o in latest['orders']+older['orders']})==24
        assert not request('facilitator',path+'?page=2')['orders']
        change("rule",admin,ability="credits.purchase",effect="reset")
        return
    assert centre["available"] and portal.exists()
    billing=centre['billing']
    assert billing["rehearsal"] and not billing["bound"]
    assert not request("facilitator",path)["available"]
    service("consent",403,actor="facilitator",accepted=True,review=billing['review'])
    service("consent",403,accepted=False,review=billing['review'])
    service("quote",403,**topup('a'))
    service("consent",409,accepted=True,review="wrong")
    service("consent",accepted=True,review=billing["review"])
    service("consent",409,accepted=True,review=billing["review"])
    assert request("lead",path)["billing"]["available_tenths"]==0
    assert request("facilitator",path)["billing"]["can_buy"]
    service("quote",422,**topup('a',10))
    service("quote",422,**topup('a',501))
    assert service("request",**topup('a',100,'sms'))["state"]=="requested"
    service("quote",409,**topup('a',100,'email'))
    assert service("quote",**topup('a',100,'sms'))["state"]=="quoted"
    service("request",409,**topup('a',100,'sms'))
    service("quote",409,**topup('a',100,'email'))
    assert service("quote",**topup('a',100,'sms'))["replayed"]
    service("confirm",409,**confirm('a',1))
    service("confirm",404,actor="facilitator",**confirm("a"))
    original=service("confirm",**confirm("a"))
    assert original["state"]=="checkout"
    with closing(sqlite3.connect(portal)) as db,db:
        prior=json.loads(db.execute("SELECT body FROM orders WHERE request_key=?",('a'*32,)).fetchone()[0])
        prior['expires']=1
        db.execute("UPDATE orders SET body=? WHERE request_key=?",(json.dumps(prior),'a'*32))
    # A new checkout would now be rejected as expired. A second click must only read status.
    resumed=service("confirm",**confirm("a"))
    assert resumed["replayed"] and resumed["checkout_url"]==original["checkout_url"]
    service("refresh",422,**status('a'),state="paid")
    assert service("refresh",**status('a'))["state"]=="checkout"
    def settle(letter,result,receipt=None):
        with closing(sqlite3.connect(portal)) as db,db:
            row=db.execute("SELECT state,body FROM orders WHERE request_key=?",(letter*32,)).fetchone()
            if row[0]!="checkout": return False
            details=json.loads(row[1])
            db.execute("UPDATE orders SET state=?,receipt=? WHERE request_key=?",(result,receipt,letter*32))
            if result=="paid":
                db.execute("UPDATE institutions SET units=units+? WHERE school=?",(details["quantity"]*10,details["school"]))
            return True
    assert settle("a","paid","fixture-receipt-1")
    assert not settle("a","paid","fixture-receipt-1")
    assert service("refresh",**status('a'))["state"]=="paid"
    assert service("refresh",**status('a'))["replayed"]
    assert service("cancel",**status("a"))["state"]=="paid"
    service("quote",**topup('b',30,'email'))
    assert service("confirm",**confirm("b",1050))["state"]=="checkout"
    assert service("cancel",**status('b'))["state"]=="cancelled"
    assert not settle("b","paid","wrong")
    service("quote",**topup('c'))
    service("confirm",**confirm("c"))
    assert settle("c","failed")
    assert service("refresh",**status('c'))["state"]=="failed"
    assert request("lead",path)["billing"]["available_tenths"]==1000
    service("quote",actor="facilitator",**topup("d",200,"email"))
    service("confirm",actor="facilitator",**confirm("d",6600))
    assert settle("d","paid","fixture-receipt-2")
    # Payment completed before the delegate's permission ended. Receipt reconciliation
    # must still be possible without granting the owner a second checkout session.
    service('inspect',403,actor='facilitator',**status('d'))
    change("rule",admin,ability="credits.purchase",effect="reset")
    service('refresh',403,actor='facilitator',**status('d'))
    assert next(row for row in request('lead',path)['orders'] if row['request_key']=='d'*32)['can_check']
    with closing(sqlite3.connect(portal)) as db,db:
        original=db.execute('SELECT body FROM orders WHERE request_key=?',('d'*32,)).fetchone()[0]
        db.execute('UPDATE orders SET body=? WHERE request_key=?',(json.dumps({**json.loads(original),'authority':'0'*64}),'d'*32))
    service('inspect',503,**status('d'))
    with closing(sqlite3.connect(portal)) as db,db:
        db.execute('UPDATE orders SET body=? WHERE request_key=?',(original,'d'*32))
    proof=service('inspect',**status('d'))
    assert proof=={'state':'paid','replayed':False} and service('inspect',**status('d'))['replayed']
    assert request("lead",path)["billing"]["available_tenths"]==3000
    assert next(row for row in request("lead",path)['orders'] if row['request_key']=='d'*32)['receipt_ref']=='fixture-receipt-2'
    change("rule",admin,ability="credits.purchase",effect="allow")
    service("quote",actor="facilitator",**topup("f"))
    change("rule",admin,ability="credits.purchase",effect="reset")
    service("confirm",403,actor="facilitator",**confirm("f"))
    change("rule",admin,ability="credits.purchase",effect="allow")
    service("confirm",403,actor="facilitator",**confirm("f"))
    change("rule",admin,ability="credits.purchase",effect="reset")
    service("quote",**topup("1"))
    service("confirm",**confirm("1"))
    with closing(sqlite3.connect(portal)) as db,db:
        db.execute("UPDATE orders SET state='paid',receipt='fixture-receipt-1' WHERE request_key=?",('1'*32,))
    service("refresh",503,**status('1'))  # duplicate proof cannot settle a second purchase
    with closing(sqlite3.connect(portal)) as db,db:
        assert db.execute("SELECT COUNT(*) FROM orders WHERE request_key=?",('a'*32,)).fetchone()[0]==1
        db.execute("UPDATE orders SET state='failed',receipt=NULL WHERE request_key=?",('1'*32,))
    service("refresh",**status('1'))
    assert request("lead",path)["billing"]["available_tenths"]==3000
    def hosted(order,method,expected):
        assert order['checkout_url'].startswith(checkout.origin+'/rehearsal/')
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        attempt=urllib.request.Request(order['checkout_url'],data=b'action=check' if method=='POST' else None,
                                       method=method,headers={'Origin':checkout.origin})
        try: res=opener.open(attempt,timeout=18)
        except urllib.error.HTTPError as ex: res=ex
        with res:
            assert res.status==expected,(method,expected,res.status)
            assert b'No money will move' in res.read()
    service('quote',**topup('2',100,'email'))
    window=service('confirm',**confirm('2'))
    hosted(window,'GET',200)
    assert service('refresh',**status('2'))['checkout_url']==window['checkout_url']
    hosted(window,'POST',200)
    hosted(window,'POST',409)
    assert service("refresh",**status('2'))['state']=='paid'
    assert request('lead',path)['billing']['available_tenths']==4000
    change("rule",admin,ability="credits.purchase",effect="allow")
    service('quote',actor='facilitator',**topup('3',100,'sms'))
    opened=service('confirm',actor='facilitator',**confirm('3'))
    hosted(opened,'GET',200)
    change("rule",admin,ability="credits.purchase",effect="reset")
    hosted(opened,'POST',403)
    assert service('inspect',**status('3'))=={'state':'checkout','replayed':True}
    service('confirm',404,**confirm('3'))
    service('cancel',404,**status('3'))
    change("rule",admin,ability="credits.purchase",effect="allow")
    hosted(opened,'POST',403)
    change("rule",admin,ability="credits.purchase",effect="reset")
    assert request('lead',path)['billing']['available_tenths']==4000
    change("rule",admin,ability="credits.purchase",effect="allow")
    service("quote",actor="facilitator",**topup("4",100,"email"))
    service("confirm",actor="facilitator",**confirm("4"))
    assert settle("4","paid","fixture-receipt-4")
    assert service("refresh",actor="facilitator",**status("4"))["state"]=="paid"
    assert request('lead',path)['billing']['available_tenths']==5000
    assert all(o['state']=='paid' and o['receipt_ref'] for o in request('lead',path+'?history=paid')['orders'])
    assert [o['request_key'] for o in request('lead',path+'?history=checkout')['orders']]==['3'*32]
    assert all(o['mine'] and not o['can_check'] for o in request('facilitator',path+'?history=paid')['orders'])
    change("rule",admin,ability="credits.purchase",effect="reset")
    print('Passed simulated payment, receipt verification, same-buyer retries and read-only owner reconciliation',flush=True)
