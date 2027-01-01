"""Synthetic invitations are never sent. Exercise inbox attachment authorisation in the local PHP fixture."""
import json
import urllib.error
import urllib.request

def check_inbox_files(base,opener,tokens,guard,scan,pdf):
    assert base.startswith('http://127.0.0.1:') and pdf.count(b'/Type /Page ')==2
    total=0
    endpoint=base+'/api/school-announcements'
    code='beb2a81a48ac4863b285931de1d9e2fb'
    def call(actor,expected,content=None,name='practice.pdf'):
        nonlocal total
        guard()
        headers={'Authorization':'Bearer '+tokens[actor]} if actor else {}
        url=endpoint+'/'+code+'/attachment'
        if content is not None:
            url=endpoint
            fields=json.dumps(dict(audience='grade',grade='Grade 6',title='Synthetic PDF exercise',details='Fixture only',notice_code=code))
            headers['Content-Type']='multipart/form-data; boundary=PrivateInboxTest'
            content=(f'--PrivateInboxTest\r\nContent-Disposition: form-data; name="announcement"\r\n\r\n{fields}\r\n'
                     f'--PrivateInboxTest\r\nContent-Disposition: form-data; name="document"; filename="{name}"\r\n'
                     'Content-Type: application/pdf\r\n\r\n').encode()+content+b'\r\n--PrivateInboxTest--\r\n'
        try:
            result=opener.open(urllib.request.Request(url,headers=headers,data=content),timeout=12)
        except urllib.error.HTTPError as err:
            result=err
        with result:
            total+=1
            raw=result.read()
            assert result.status==expected,('inbox PDF',actor,result.status,expected,raw[:150] if result.status>=400 else '')
            if expected==200 and content is None:
                assert result.headers.get_content_type()=='application/pdf' and raw==pdf
                assert 'no-store' in result.headers.get('Cache-Control','')
                assert result.headers.get('X-Content-Type-Options')=='nosniff'
            else:
                response=json.loads(raw)
                assert response['success']==(expected<400)
                if expected<400: assert response['data']['notice_code']==code
    call('guardian',403,pdf)
    call('facilitator',422,b'Plain text')
    call('facilitator',422,pdf,'not-a-document.txt')
    call('facilitator',422,pdf[:-12])
    call('facilitator',422,pdf+b'X'*(2*1024*1024))
    call('facilitator',201 if scan else 503,pdf)
    if scan:
        call('facilitator',200,pdf)
        call('facilitator',409,pdf.replace(b'Practice',b'Changed!',1))
        call(None,401)
        for who in ('guardian','learner'):
            call(who,200)
            call(who,200)
        for who in ('facilitator','outsideAdmin','outsider'):
            call(who,403)
        print('Passed School Inbox two-page PDF validation, retry and authorised reopening, grade and school exclusions',flush=True)
    else:
        call('guardian',403)
        print('Passed School Inbox mandatory scan unavailable, no document published',flush=True)
    return total
