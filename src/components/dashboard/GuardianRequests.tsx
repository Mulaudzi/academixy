import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import { schoolDateLabel } from '@/lib/schoolNotices';

type RequestRow = {
  request_code: string;
  kind: string;
  learner: string;
  guardian_name: string;
  absence_date: string | null;
  note: string | null;
  proposed_email: string | null;
  proposed_phone: string | null;
  status: 'pending' | 'approved' | 'declined';
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};
type Feed = {
  mode: 'guardian' | 'review';
  can_submit: boolean;
  request_types?: Record<string, string>;
  children: { student_code: string; learner: string }[];
  requests: RequestRow[];
};

const endpoint = '/guardian-requests';
const legacyTypes: Record<string, string> = { absence: 'Absence note', contact: 'Contact update' };
const field = 'block w-full rounded-md border bg-background p-2';
const newCode = () => crypto.randomUUID().replace(/-/g, '');

export function GuardianRequests({ scope,focus='' }: { scope: string;focus?:string }) {
  const begin = useRequestLease(scope);
  const [feed, setFeed] = useState<Feed>();
  const [kind, setKind] = useState('absence');
  const [code, setCode] = useState(newCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const lease = begin('load');
    try {
      const { data } = await api.get<Feed>(endpoint+(focus?'?focus='+encodeURIComponent(focus):''), { signal: lease.signal });
      if (lease.current()) setFeed(data);
    } catch (problem) {
      if (lease.current()) {
        setFeed(undefined);
        setError(problem instanceof Error ? problem.message : 'Could not load guardian requests.');
      }
    } finally {
      lease.finish();
    }
  }, [begin,focus]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>, requestCode?: string) {
    event.preventDefault();
    if (busy) return;
    const lease = begin('write');
    const form = event.currentTarget;
    const input = new FormData(form);
    const path = requestCode ? endpoint + '/' + requestCode + '/review' : endpoint;
    const body = requestCode
      ? { decision: input.get('decision'), review_note: input.get('review_note') }
      : {
          request_code: code, kind, student_code: input.get('student_code'),
          ...(kind === 'absence'
            ? { absence_date: input.get('absence_date'), note: input.get('note') }
            : kind === 'contact'
              ? { email: input.get('email'), phone: input.get('phone') }
              : { note: input.get('note') }),
        };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post(path, body, { signal: lease.signal });
      if (!lease.current()) return;
      form.reset();
      if (!requestCode) setCode(newCode());
      setNotice(requestCode ? 'Review saved.' : 'Request submitted for review.');
      await load();
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Could not save the request.');
    } finally {
      if (lease.current()) setBusy(false);
      lease.finish();
    }
  }

  const types = feed?.request_types ?? legacyTypes;
  return <section className="space-y-4" aria-labelledby="guardian-requests-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="guardian-requests-title" className="text-xl font-semibold">Guardian requests</h2>
      <Button type="button" variant="outline" disabled={busy} onClick={() => { setError(''); void load(); }}>Refresh requests</Button>
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!feed && !error && <p role="status">Loading requests…</p>}
    {feed?.mode === 'guardian' && feed.children.length === 0 &&
      <p>Ask the school to link your account to a learner before you submit a request.</p>}
    {!focus && feed?.can_submit && feed.children.length > 0 && <form onSubmit={submitEvent => void submit(submitEvent)}
      className="space-y-3 rounded-lg border bg-card p-4">
      <h3 className="font-semibold">Send a request</h3>
      <fieldset disabled={busy} className="space-y-3">
        <div>
          <label htmlFor="guardian-request-learner">Learner</label>
          <select id="guardian-request-learner" name="student_code" className={field} required defaultValue="">
            <option value="" disabled>Choose a learner</option>
            {feed.children.map(child => <option key={child.student_code} value={child.student_code}>{child.learner}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="guardian-request-type">Request type</label>
          <select id="guardian-request-type" className={field} value={kind} onChange={event => setKind(event.target.value)}>
            {Object.entries(types).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </div>
        {kind === 'absence' ? <>
          <label>Absence date<input name="absence_date" type="date" className={field} required /></label>
          <label>Absence note<textarea name="note" className={field} rows={3} maxLength={1000} required /></label>
        </> : kind === 'contact' ? <>
          <p className="text-sm text-muted-foreground">Enter a new email address or phone number for the school to use. Leave a field blank to keep it as it is. Your sign-in email stays the same.</p>
          <label>New contact email<input name="email" type="email" maxLength={255} className={field} /></label>
          <label>New contact phone<input name="phone" type="tel" maxLength={20} className={field} /></label>
        </> : <label key={kind}>{kind === 'other' ? 'Describe your request' : 'Request details'}
          <textarea name="note" className={field} rows={3} maxLength={1000} required />
        </label>}
        <Button type="submit">Submit request</Button>
      </fieldset>
    </form>}
    {feed && feed.requests.length === 0 && <p>No guardian requests yet.</p>}
    {feed?.requests.map(request => <article key={request.request_code} className="space-y-2 rounded-lg border bg-card p-4">
      <h3 className="break-words font-semibold">{types[request.kind] ?? 'Guardian request'} · {request.learner}</h3>
      <p className="text-sm text-muted-foreground">
        {feed.mode === 'review' && <>{request.guardian_name} · </>}
        {schoolDateLabel(request.created_at.slice(0, 10))}
        {' · '}{request.status === 'pending' ? 'Pending review' : request.status === 'approved' ? 'Approved' : 'Declined'}
      </p>
      {request.absence_date && <p>{schoolDateLabel(request.absence_date)}</p>}
      {request.note && <p className="whitespace-pre-wrap break-words">{request.note}</p>}
      {request.proposed_email && <p className="break-words">New contact email · {request.proposed_email}</p>}
      {request.proposed_phone && <p className="break-words">New contact phone · {request.proposed_phone}</p>}
      {request.review_note && <p className="whitespace-pre-wrap break-words">Review note · {request.review_note}</p>}
      {feed.mode === 'review' && request.status === 'pending' && <form
        onSubmit={submitEvent => void submit(submitEvent, request.request_code)}>
        <fieldset disabled={busy} className="space-y-2">
          <div>
            <label htmlFor={'guardian-decision-' + request.request_code}>Decision</label>
            <select id={'guardian-decision-' + request.request_code} name="decision" className={field} required defaultValue="">
              <option value="" disabled>Choose a decision</option><option value="approved">Approve</option><option value="declined">Decline</option>
            </select>
          </div>
          <label>Review note (required when declining)
            <textarea name="review_note" className={field} rows={2} maxLength={500} />
          </label>
          <Button type="submit">Save review</Button>
        </fieldset>
      </form>}
    </article>)}
  </section>;
}
