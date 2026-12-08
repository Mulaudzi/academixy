(() => {
  const element = (id) => document.getElementById(id);
  const status = element('status');
  const signIn = element('sign-in');
  const approval = element('approval');
  const consent = element('consent');
  const approve = element('approve');
  const revocation = element('revocation');
  const confirmRevoke = element('confirm-revoke');
  const revoke = element('revoke');
  let session;
  try { session = localStorage.getItem('auth_token'); } catch { /* Sign-in prompt below. */ }
  if (!session) {
    status.textContent = 'Sign in as a current school owner or administrator, then reopen this page.';
    signIn.hidden = false;
    return;
  }
  const headers = { Authorization: 'Bearer ' + session, Accept: 'application/json' };
  let busy = false;
  let requestKey;
  let ready = false;
  let activeGrant;
  let revokeKey;
  const update = () => { approve.disabled = !ready || busy || !consent.checked; };
  consent.addEventListener('change', update);
  const showSignIn = () => {
    status.textContent = 'Sign in again with IEOSUIA, then reopen this page within five minutes.';
    signIn.hidden = false;
    ready = false;
    approval.hidden = true;
    revocation.hidden = true;
  };
  approve.addEventListener('click', async () => {
    if (!ready || busy || !consent.checked) return;
    busy = true;
    update();
    try {
      requestKey ??= 'qr-consent-' + crypto.randomUUID();
      const response = await fetch('/api/integrations/qr/grants', {
        method: 'POST', cache: 'no-store', redirect: 'error',
        headers: { ...headers, 'Content-Type': 'application/json', 'Idempotency-Key': requestKey },
        body: JSON.stringify({ command: 'issue', consent: true, policy: 'qr-grant-v1', operations: ['qr:school:create','qr:school:read'] })
      });
      const result = await response.json();
      if (response.status === 401 || (response.status === 403 && /fresh/i.test(result.message ?? ''))) {
        showSignIn();
      } else if (response.ok && result.data?.status === 'active') {
        approval.hidden = true;
        ready = false;
        status.textContent = 'School consent recorded. Academixy can now finish pairing this grant with QR.';
        if (/^[a-f0-9]{32}$/.test(result.data.grant_id) && Number.isSafeInteger(result.data.grant_version)) {
          activeGrant = {id:result.data.grant_id,version:result.data.grant_version};
          revocation.hidden = false;
        }
      } else if (response.status === 503) {
        status.textContent = 'Consent could not be confirmed. Use the same button to retry before leaving this page.';
      } else {
        approval.hidden = true;
        ready = false;
        status.textContent = response.status === 409 ? 'An active grant already exists for this school.' : 'This school could not be authorized.';
      }
    } catch {
      status.textContent = 'Consent could not be confirmed. Use the same button to retry before leaving this page.';
    } finally {
      busy = false;
      update();
    }
  });
  confirmRevoke.addEventListener('change', () => { revoke.disabled = !confirmRevoke.checked || busy; });
  revoke.addEventListener('click', async () => {
    if (!activeGrant || busy || !confirmRevoke.checked) return;
    busy = true;
    revoke.disabled = true;
    try {
      revokeKey ??= 'qr-revoke-' + crypto.randomUUID();
      const response = await fetch('/api/integrations/qr/grants', {
        method:'POST', cache:'no-store', redirect:'error',
        headers:{...headers,'Content-Type':'application/json','Idempotency-Key':revokeKey},
        body:JSON.stringify({command:'revoke',grant_id:activeGrant.id,grant_version:activeGrant.version})
      });
      const result = await response.json();
      if (response.status===401 || (response.status===403 && /fresh/i.test(result.message??''))) showSignIn();
      else if (response.ok && result.data?.status==='revoked') {
        activeGrant = undefined;
        revocation.hidden = true;
        status.textContent = 'School QR access revoked.';
      } else if (response.status===409) {
        revocation.hidden = true;
        status.textContent = 'This grant changed. Reload this page to see its current state.';
      } else throw new Error('revocation unconfirmed');
    } catch {
      status.textContent = 'Revocation could not be confirmed. Use the same button to retry before leaving.';
    } finally {
      busy = false;
      revoke.disabled = !confirmRevoke.checked;
    }
  });
  fetch('/api/integrations/qr/pilot', { headers, cache: 'no-store', redirect: 'error' })
    .then(async (response) => {
      if (response.status === 401) { showSignIn(); return; }
      if (response.status === 403) { status.textContent = 'Only a current owner or administrator can open school QR settings.'; return; }
      if (!response.ok) throw new Error('unavailable');
      const { data } = await response.json();
      if (!data || typeof data.school_name !== 'string' || !/^[A-Za-z0-9]{13}$/.test(data.school_code)) throw new Error('invalid');
      element('school-name').textContent = data.school_name;
      element('school-code').textContent = data.school_code;
      element('school').hidden = false;
      if (data.consent_available !== true) {
        status.textContent = 'QR is currently disabled. You can still view your school code here.';
      } else if (data.fresh_sign_in !== true) {
        showSignIn();
      } else if (/^[a-f0-9]{32}$/.test(data.active_grant?.id) && Number.isSafeInteger(data.active_grant?.version)) {
        activeGrant = data.active_grant;
        status.textContent = 'This school has an active grant.';
        revocation.hidden = false;
      } else if (data.policy === 'qr-grant-v1' && JSON.stringify(data.operations) === '["qr:school:create","qr:school:read"]') {
        status.textContent = 'Review the permissions below.';
        ready = true;
        approval.hidden = false;
        update();
      } else throw new Error('invalid policy');
    })
    .catch(() => { status.textContent = 'Could not verify school access. Try reloading this page.'; });
})();
