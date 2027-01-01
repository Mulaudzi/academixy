"""Pin only the six public school metadata classes, with no production configuration or database."""
import hashlib
import shutil

PINS = {
    'SmsSchoolBillingContracts': '57892a87d427f0885ea2ff5112ebc1b2ee7ce16ae4493931b2e1538c481fafb1',
    'SmsSchoolBillingPreparation': '8bdb77beb496e76de278d4b3a6191143dbb12921e61f14413a9663f15a029430',
    'SmsSchoolBillingSchema': '119f56f15d4203a58933fa09b3bd6f9f450814a612c48ffe1142c102b687e0fe',
    'SmsSchoolWorkspaceContracts': '13b58ca16ee301a2a5ffe0121f7bdcd9a0460c8fdeba411337a4a39c6c3c5760',
    'SmsSchoolWorkspaceSchema': '4b957b07ab2e96539a7abb3f1484da7a148d528cfef761d65c1976491543d875',
    'SmsSchoolWorkspaceService': 'ff5c3203e8d4fa465fa96f045792f07b8200d6781eb8c531b68999f430c0102f'
}

def install_portal_fixture(work,domain):
    from pathlib import Path
    import os
    assert work.name=='site' and work.parent.name.startswith('academixy-learning-')
    assert work.parent.parent.resolve()==Path(os.environ['ACADEMIXY_OPS_TEST_DIR']).resolve(strict=True)
    target=work/'api/services/portal'
    target.mkdir()
    for name,pin in PINS.items():
        file=name+'.php'
        content=(domain/file).read_bytes()
        if hashlib.sha256(content).hexdigest()!=pin:
            raise RuntimeError('Review changed Portal contract before reusing '+file)
        (target/file).write_bytes(content)
    root=Path(__file__).resolve().parent
    shutil.copyfile(root/'school-portal-foundation.php',target.parent/'PortalSetupFixture.php')
    controller=work/'api/controllers/SchoolOperationsController.php'
    source=controller.read_text(encoding='utf-8')
    anchor="$result=match ($method.' '.$path) {"
    assert source.count(anchor)==1
    source=source.replace(anchor,"require_once __DIR__.'/../services/PortalSetupFixture.php'; "+anchor+
                          "'POST fixture/portal'=>$o->owner ? verifyPortalPreparation() : SchoolOperations::deny(),")
    controller.write_text(source,encoding='utf-8')
    print('Loaded six hash-verified SMS Portal preparation classes. No external connections.',flush=True)

def check_preparation(request):
    path='operations/credits'
    proof=dict(action='prepare_school',reviewed=True,request_key="7"*32)
    school=request('lead',path)
    assert not school['available'] and school['can_prepare']
    request('facilitator',path,403,proof)
    request('lead',path,403,{**proof,'reviewed':False})
    request('lead',path,422,{**proof,'source_id':'2'})
    request('lead',path,422,{**proof,'subject':'someone-else'})
    result=request('lead',path,data=proof)
    assert result['state']=='pending_consent' and set(result)=={'state','expires','request'}
    assert result==request('lead',path,data=proof)
    assert result==request('lead',path,data={**proof,'request_key':'8'*32})
    pending=request('lead',path)
    assert pending['setup_state']=='pending_consent' and pending['setup_expires']==result['expires']
    assert result['request'] not in str(pending) and not pending.get('billing')
    request('lead',path,422,{**proof,'request_id':result['request']})
    request('lead',path,503,dict(action='quote',purpose='email',quantity=60,request_key="8"*32))
    # A distinct Portal operation with its own test-only authority and consent.
    request('assignedTeacher','operations/fixture/portal',403,{})
    state=request('lead','operations/fixture/portal',data={})
    assert state['state']=='pending_wallet_schema' and state['wallet_exists'] is False
    assert not any(state['operations'].values())
    assert request('lead','operations/fixture/portal',data={})==state
    request('lead',path,503,dict(action='quote',purpose='sms',quantity=60,request_key="9"*32))
    latest=request('lead',path)
    assert latest['setup_state']=='consented_pending_decisions' and latest['setup_expires']==result['expires']
    confirm=request('lead',path,data={**proof,'request_key':'9'*32})
    assert confirm['request']==result['request'] and confirm['state']==latest['setup_state']
    assert not latest['orders'] and not latest['available'] and not latest['external_delivery']
    print('Passed exact school setup and separate consent. Portal reports pending_wallet_schema, no wallet, top-up or sending.',flush=True)
