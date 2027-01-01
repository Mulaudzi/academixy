import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';

type Conversation = { id: string; application_number: string };
type Account = { id: number; first_name: string; last_name: string };
type Participants = {
  applicants: Account[];
  staff: Account[];
  current: { applicant_user_id: number; assigned_staff_user_id: number | null } | null;
};
type Message = { id: number; sender: 'applicant' | 'school'; body: string; created_at: string };

const eligible = ['owner', 'admin', 'master', 'teacher', 'staff', 'student', 'parent'];
const inputStyle = 'w-full rounded-md border bg-background p-2';

export function AdmissionConversations({ application }: { application?: string }) {
  const { user, currentSchoolId } = useAuth();
  if (!user || !eligible.includes(user.role) || user.school_test_role_active) return null;
  const scope = JSON.stringify([user.id, user.role, currentSchoolId, application]);
  return <Conversations key={scope} scope={scope} application={application}
    writable={user.school_access_level !== 'view'} />;
}

function Conversations({ application, scope, writable }: { application?: string; scope: string; writable: boolean }) {
  const begin = useRequestLease(scope);
  const [threads, setThreads] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState(application ?? '');
  const [options, setOptions] = useState<Participants | null>(null);
  const [applicant, setApplicant] = useState('');
  const [staff, setStaff] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const lease = begin('inbox');
    const url = application
      ? '/admission-conversations/' + encodeURIComponent(application) + '/participants'
      : '/admission-conversations';
    if (application) {
      void api.get<Participants>(url, { signal: lease.signal }).then(({ data }) => {
        if (!lease.current() || !data) return;
        setOptions(data);
        setApplicant(String(data.current?.applicant_user_id ?? ''));
        setStaff(String(data.current?.assigned_staff_user_id ?? ''));
      }).catch(error => { if (lease.current()) setNotice(error.message); });
    } else {
      void api.get<Conversation[]>(url, { signal: lease.signal }).then(({ data }) => {
        if (lease.current()) setThreads(data ?? []);
      }).catch(error => { if (lease.current()) setNotice(error.message); });
    }
    return lease.cancel;
  }, [application, begin]);

  function assign(event: FormEvent) {
    event.preventDefault();
    if (!application || !applicant || !confirmed) return;
    const lease = begin('allocation');
    setConfirmed(false);
    setNotice('');
    void api.put('/admission-conversations/' + encodeURIComponent(application) + '/participants', {
      applicant_user_id: Number(applicant), assigned_staff_user_id: staff ? Number(staff) : null, confirmed: true,
    }).then(() => {
      if (!lease.current()) return;
      setOptions(previous => previous && { ...previous, current: {
        applicant_user_id: Number(applicant), assigned_staff_user_id: staff ? Number(staff) : null,
      } });
      setNotice('Conversation access saved.');
    }).catch(error => { if (lease.current()) setNotice(error.message); }).finally(lease.finish);
  }

  if (!application && threads.length === 0 && !notice) return null;
  return <section className="mb-5 space-y-4 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">Admissions messages</h2>
    {notice && <p role="status">{notice}</p>}
    {application && !options && !notice && <p>Loading application participants…</p>}
    {options && <form onSubmit={assign} className="space-y-3">
      <label className="block">Verified applicant account
        <select className={inputStyle} value={applicant} onChange={event => { setApplicant(event.target.value); setConfirmed(false); }}
          disabled={!writable || Boolean(options.current)}>
          <option value="">Choose the applicant’s account</option>
          {options.applicants.map(account => <option key={account.id} value={account.id}>
            {account.first_name} {account.last_name} · account {account.id}
          </option>)}
        </select>
      </label>
      <label className="block">Staff member
        <select className={inputStyle} value={staff} disabled={!writable} onChange={event => { setStaff(event.target.value); setConfirmed(false); }}>
          <option value="">School administrators only</option>
          {options.staff.map(account => <option key={account.id} value={account.id}>{account.first_name} {account.last_name}</option>)}
        </select>
      </label>
      {writable && <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        I verified the applicant account against this application.
      </label>}
      {writable && <Button type="submit" variant="outline" disabled={!applicant || !confirmed}>Save conversation access</Button>}
    </form>}
    {!application && threads.length > 0 && <label className="block">Application
      <select className={inputStyle} value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Choose a conversation</option>
        {threads.map(thread => <option key={thread.id} value={thread.id}>{thread.application_number}</option>)}
      </select>
    </label>}
    {selected && (!application || options?.current) &&
      <AdmissionThread key={selected} application={selected} scope={scope} writable={writable} />}
  </section>;
}

function AdmissionThread({ application, scope, writable }: { application: string; scope: string; writable: boolean }) {
  const begin = useRequestLease(scope + application);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const url = '/admission-conversations/' + encodeURIComponent(application) + '/messages';

  useEffect(() => {
    const lease = begin('read');
    void api.get<Message[]>(url, { signal: lease.signal }).then(({ data }) => {
      if (lease.current()) setMessages(data ?? []);
    }).catch(error => { if (lease.current()) setError(error.message); });
    return lease.cancel;
  }, [begin, url]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || !writable || sending) return;
    const lease = begin('send');
    setSending(true);
    setError('');
    try {
      await api.post(url, { message: body.trim() });
      if (!lease.current()) return;
      setBody('');
      const response = await api.get<Message[]>(url, { signal: lease.signal });
      if (lease.current()) setMessages(response.data ?? []);
    } catch (error) {
      if (lease.current()) setError(error instanceof Error ? error.message : 'Could not refresh the conversation.');
    } finally {
      if (lease.current()) setSending(false);
      lease.finish();
    }
  }

  return <div className="space-y-3">
    {messages?.length === 0 && <p className="text-sm text-muted-foreground">No messages yet.</p>}
    {messages && messages.length > 0 && <ol aria-label="Application messages" className="max-h-64 space-y-2 overflow-auto">
      {messages.map(message => <li key={message.id} className="rounded-lg border p-3">
        <p className="text-sm font-semibold">{message.sender === 'school' ? 'Admissions team' : 'Applicant'}</p>
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
      </li>)}
    </ol>}
    {error && <p role="alert">{error}</p>}
    {writable && messages !== null && <form onSubmit={send} className="space-y-2">
      <label className="block">Message<textarea className={inputStyle} rows={3} value={body}
        onChange={event => setBody(event.target.value)} maxLength={4000} /></label>
      <Button type="submit" disabled={!body.trim() || sending}>Send in Academixy</Button>
    </form>}
  </div>;
}
