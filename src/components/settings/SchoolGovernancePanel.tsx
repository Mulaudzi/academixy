import { WorkspaceLink } from '@/components/auth/WorkspaceLink';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import { normalizeOwnerSetupAreaIds, ownerSetupAreas, type OwnerSetupAreaId } from '@/lib/ownerSetupPlan';

const endpoint = '/school-governance';
const approverRoles = ['admin', 'master', 'owner'] as const;
const labels = { admin: 'Administrator', master: 'Master', owner: 'Owner' };
type Approver = typeof approverRoles[number];
type Request = {
  request_code: string; action_key: string; target_id: number; target_label: string; requester_role: string;
  status: 'pending' | 'approved' | 'declined' | 'used'; own: boolean; can_decide: boolean;
};
type Governance = {
  owner: boolean; completed: boolean; can_configure: boolean; has_approval_password: boolean;
  setup_areas: OwnerSetupAreaId[]; completed_setup_areas: OwnerSetupAreaId[];
  actions: Record<string, string>; rules: Record<string, Approver>; requests: Request[];
  delegates: { user_code: string; first_name: string; last_name: string }[];
};

export function SchoolGovernancePanel({ setup = false }: { setup?: boolean }) {
  const { user, currentSchoolId } = useAuth();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, api.getToken()]);
  const deferKey = 'academixy-school-setup-deferred:' + user?.id + ':' + currentSchoolId;
  return <GovernanceContent key={scope} scope={scope} setup={setup} deferKey={deferKey} />;
}

function GovernanceContent({ scope, setup, deferKey }: { scope: string; setup: boolean; deferKey: string }) {
  const begin = useRequestLease(scope);
  const [state, setState] = useState<Governance>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const lease = begin('read');
    try {
      const response = await api.get<Governance>(endpoint, { signal: lease.signal });
      if (lease.current()) {
        const selected=normalizeOwnerSetupAreaIds(response.data.setup_areas);
        const completed=Array.isArray(response.data.completed_setup_areas)
          ? selected.filter(id=>response.data.completed_setup_areas.includes(id)) : [];
        setState({...response.data,setup_areas:selected,completed_setup_areas:completed});
      }
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Could not load school approval settings.');
    } finally {
      lease.finish();
    }
  }, [begin]);
  useEffect(() => { void load(); }, [load]);

  async function save(path: string, data: Record<string, unknown>, method: 'PUT' | 'POST', form?: HTMLFormElement) {
    if (busy) return;
    const lease = begin('save');
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const response = await api.request(endpoint + path, { method, body: data, signal: lease.signal });
      if (lease.current()) {
        form?.reset();
        setStatus(response.message);
        await load();
      }
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Could not save changes.');
    } finally {
      if (lease.current()) {
        for (const field of form?.querySelectorAll<HTMLInputElement>('input[type=password]') ?? []) field.value = '';
        setBusy(false);
      }
      lease.finish();
    }
  }

  function password(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const fields = new FormData(form);
    if (fields.get('password') !== fields.get('confirm')) {
      setError('The approval passwords do not match.');
      return;
    }
    void save('/credential', { password: fields.get('password') }, 'PUT', form);
  }

  return <section className="max-w-4xl space-y-5">
    <h2 className="text-xl font-semibold">{setup ? 'Set up your school' : 'School approvals'}</h2>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {status && <p role="status">{status}</p>}
    {!state && <Button type="button" variant="outline" onClick={() => void load()}>Reload school settings</Button>}
    {setup && state?.owner && <div className="space-y-4 rounded-lg border p-4">
      <div>
        <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">System readiness checklist</h3><strong>{state.completed_setup_areas.length} of {state.setup_areas.length}</strong></div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="School setup progress" aria-valuemin={0} aria-valuemax={state.setup_areas.length} aria-valuenow={state.completed_setup_areas.length}>
          <div className="h-full bg-primary transition-all" style={{width:`${state.setup_areas.length?state.completed_setup_areas.length/state.setup_areas.length*100:0}%`}} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">This is the setup plan chosen during enrolment. Mark each area complete after reviewing its information and access.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {ownerSetupAreas.filter(area=>state.setup_areas.includes(area.id)).map(area=>{const done=state.completed_setup_areas.includes(area.id);return <article key={area.id} className={`rounded-lg border p-4 ${done?'border-emerald-300 bg-emerald-50/50':''}`}>
          <label className="flex cursor-pointer items-start gap-3"><input className="mt-1 h-4 w-4 accent-primary" type="checkbox" checked={done} disabled={busy} onChange={()=>void save('/setup-area',{area:area.id,completed:!done},'PUT')} /><span><span className="font-semibold">{area.label}</span><span className="mt-1 block text-sm text-muted-foreground">{area.description}</span></span></label>
          <WorkspaceLink className="mt-3 inline-block text-sm font-medium text-primary underline" to={area.href}>Open this setup area</WorkspaceLink>
        </article>;})}
      </div>
      <div className="flex flex-wrap gap-3">
        {!state.completed && <Button disabled={busy||state.completed_setup_areas.length!==state.setup_areas.length} onClick={() => void save('/complete', {}, 'POST')}>Finish setup</Button>}
        <Button variant="outline" asChild><Link to="/dashboard" onClick={() => {
          sessionStorage.setItem(deferKey, 'true');
        }}>{state.completed ? 'Go to dashboard' : 'Continue later'}</Link></Button>
      </div>
      {state.completed && <p role="status">School setup is complete. You can change these settings any time.</p>}
    </div>}
    {!setup && state && <>
      <form onSubmit={password} className="grid gap-3 rounded-lg border p-4">
        <h3 className="font-semibold">Your approval password</h3>
        <p className="text-sm text-muted-foreground">Choose a separate password for decisions you approve. A fresh IEOSUIA sign-in is needed to set or replace it.</p>
        <label className="space-y-1">New approval password<Input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
        <label className="space-y-1">Confirm approval password<Input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
        <Button type="submit" className="justify-self-start" disabled={busy}>{state.has_approval_password ? 'Replace approval password' : 'Set approval password'}</Button>
      </form>
      {state.can_configure && <div className="space-y-3 rounded-lg border p-4">
        <h3 className="font-semibold">Approval rules</h3>
        <p className="text-sm text-muted-foreground">The approver must meet the selected minimum and hold a higher role than the requester. The school owner can act directly.</p>
        {Object.entries(state.actions).map(([action, label]) => <form key={action + (state.rules[action] ?? '')} className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const choice = new FormData(event.currentTarget).get('role');
          void save('/rule', { action, minimum_role: choice || null }, 'PUT');
        }}>
          <label className="space-y-1">{label}<select className="block rounded-md border bg-background p-2" name="role" defaultValue={state.rules[action] ?? ''}>
            <option value="" disabled={!state.owner}>No additional approval</option>
            {approverRoles.map(role => <option key={role} value={role}>{labels[role]}</option>)}
          </select></label>
          <Button type="submit" variant="outline" disabled={busy}>Save rule</Button>
        </form>)}
      </div>}
      {state.owner && <div className="space-y-3 rounded-lg border p-4">
        <h3 className="font-semibold">Delegate rule management</h3>
        <p className="text-sm text-muted-foreground">Choose a current Administrator or Master by their user code from Settings → Users. Delegates can set stricter rules that require someone above them.</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          void save('/delegation', { delegate_code: new FormData(form).get('user_code'), enabled: true }, 'PUT', form);
        }}>
          <label className="space-y-1">User code<Input name="user_code" required pattern="[A-Za-z0-9]{13}" /></label>
          <Button type="submit" disabled={busy}>Grant rule management</Button>
        </form>
        {state.delegates.map(delegate => <div key={delegate.user_code} className="flex items-center gap-3">
          <span>{delegate.first_name} {delegate.last_name}</span>
          <Button variant="outline" type="button" disabled={busy} onClick={() => void save('/delegation', {
            delegate_code: delegate.user_code, enabled: false,
          }, 'PUT')}>Remove delegation</Button>
        </div>)}
      </div>}
      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Approval requests</h3><Button type="button" variant="outline" onClick={() => void load()}>Refresh requests</Button></div>
        {state.requests.length === 0 && <p>No current requests.</p>}
        {state.requests.map(request => <article className="space-y-2 border-t pt-3" key={request.request_code}>
          <h4 className="font-medium">{state.actions[request.action_key]} · {request.target_label}</h4>
          <p className="text-sm capitalize">{request.own ? 'Your request' : request.requester_role} · {request.status}</p>
          {request.own && request.status === 'approved' && <p className="text-sm">Retry the original action within 10 minutes of approval.</p>}
          {request.can_decide && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
            event.preventDefault();
            const form = event.currentTarget;
            const submit = (event.nativeEvent as SubmitEvent).submitter;
            if (!(submit instanceof HTMLButtonElement)) return;
            void save('/decision', { request_code: request.request_code, decision: submit.value,
              password: new FormData(form).get('password') }, 'POST', form);
          }}>
            <label className="space-y-1">Approval password<Input name="password" type="password" autoComplete="off" required maxLength={72} /></label>
            <Button type="submit" value="approved" disabled={busy || !state.has_approval_password}>Approve</Button>
            <Button type="submit" value="declined" variant="outline" disabled={busy || !state.has_approval_password}>Decline</Button>
          </form>}
        </article>)}
      </div>
    </>}
  </section>;
}

