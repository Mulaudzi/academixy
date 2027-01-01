import {MessageHistory,type Folder} from '@/components/dashboard/MessageHistory'
import { AdmissionConversations } from '@/components/chat/AdmissionConversations';
import {FamilyContacts} from '@/components/chat/FamilyContacts';
import { LearnerCare } from '@/components/dashboard/LearnerCare';
import { NotificationContent } from './Notifications';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GuardianRequests } from '@/components/dashboard/GuardianRequests';
import { SchoolAnnouncements } from '@/components/dashboard/SchoolAnnouncements';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import { canAnswerNotice, guardianNoticeId, schoolDateLabel as dateLabel, type Decision, type GuardianInbox, type GuardianNotice, type SchoolNotice as Notice } from '@/lib/schoolNotices';

type RosterMember = {
  student_code: string;
  learner: string;
  decision: Decision | null;
  currently_enrolled: number | string | null;
  has_linked_guardian: number | string;
  revision: number | string;
};
type CorrectionHistory = {
  original_decision: Decision;
  responded_at: string;
  corrections: { actor_name: string; previous_decision: Decision; decision: Decision; reason: string; corrected_at: string }[];
};
type Inbox = GuardianInbox | {
  mode: 'staff';
  today: string;
  classes: { class_code: string; name: string }[];
  notices: (Notice & { can_cancel: number | string | null })[];
  can_correct: boolean;
};

const field = 'block w-full rounded-md border bg-background p-2';
const noticesApi = '/school-notices';
const newCode = () => crypto.randomUUID().replace(/-/g, '');

export default function SchoolInbox() {
  const { user, currentSchoolId } = useAuth();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, api.getToken()]);
  const showSlips = canAct(user, 'inbox:slips');
  const showRequests = canAct(user, 'inbox:guardian');
  return <DashboardLayout><InboxContent key={scope} scope={scope} showSlips={showSlips} showRequests={showRequests} /></DashboardLayout>;
}

function InboxContent({ scope, showSlips, showRequests }: { scope: string; showSlips: boolean; showRequests: boolean }) {
  const begin = useRequestLease(scope);
  const { user } = useAuth();
  const alerts = canOpen(user, '/dashboard/notifications');
  const { hash } = useLocation();
  const [inbox, setInbox] = useState<Inbox>();
  type Tab=Folder|'history'|'calendar'|'care'
  const [tab,select]=useState<Tab>(hash==='#chat'&&canAct(user,'chat:read')?'chat':hash&&showSlips?'inbox':'history')
  const [focus,setFocus]=useState('')
  const [compose,setCompose]=useState('')
  function setTab(next:Tab,code='',mode=''){
    if(next===tab&&code===focus&&mode===compose)return
    select(next);setFocus(code);setCompose(mode);setInbox(undefined);setError('');setMessage('')
  }
  const [roster, setRoster] = useState<{ code: string; rows: RosterMember[] }>();
  const [history, setHistory] = useState<{ code: string; student: string; data: CorrectionHistory }>();
  const [requestCode, setRequestCode] = useState(newCode);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const lease = begin('inbox');
    try {
      const response = await api.get<Inbox>(noticesApi+(focus?'?focus='+encodeURIComponent(focus):''), { signal: lease.signal });
      if (lease.current()) setInbox(response.data);
    } catch {
      if (lease.current()) setError('Could not load the school inbox. Try refreshing.');
    } finally {
      lease.finish();
    }
  }, [begin,focus]);

  useEffect(() => { if (showSlips && (tab === 'inbox' || tab === 'calendar')) void refresh(); }, [refresh, showSlips, tab]);
  const requestedNotice = inbox?.mode === 'guardian' && inbox.notices.find(notice => '#' + guardianNoticeId(notice) === hash);
  const noticeId = requestedNotice ? guardianNoticeId(requestedNotice) : undefined;
  useEffect(() => {
    if (noticeId && tab === 'inbox') document.getElementById(noticeId)?.focus();
  }, [noticeId, tab]);

  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (busy) return;
    const lease = begin('action');
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work(lease.signal);
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'The request could not be completed.');
    } finally {
      if (lease.current()) setBusy(false);
      lease.finish();
    }
  }

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void run(async signal => {
      await api.post(noticesApi, { ...values, notice_code: requestCode }, { signal });
      if (signal.aborted) return;
      form.reset();
      setRequestCode(newCode());
      setMessage('Permission slip published.');
      await refresh();
    });
  }

  function respond(event: FormEvent<HTMLFormElement>, notice: GuardianNotice) {
    event.preventDefault();
    const decision = new FormData(event.currentTarget).get('decision');
    if (decision !== 'approved' && decision !== 'declined') return;
    void run(async signal => {
      await api.post(noticesApi + '/' + notice.notice_code + '/respond', { student_code: notice.student_code, decision }, { signal });
      if (signal.aborted) return;
      setMessage('Response recorded.');
      await refresh();
    });
  }

  async function loadRoster(code: string, signal: AbortSignal) {
    const response = await api.get<RosterMember[]>(noticesApi + '/' + code + '/roster', { signal });
    if (!signal.aborted) setRoster({ code, rows: response.data });
  }

  function showRoster(code: string) {
    setHistory(undefined);
    if (roster?.code === code) { setRoster(undefined); return; }
    void run(signal => loadRoster(code, signal));
  }

  function cancelTrip(event: FormEvent<HTMLFormElement>, code: string) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    void run(async signal => {
      await api.post(noticesApi + '/' + code + '/cancel', { reason }, { signal });
      if (signal.aborted) return;
      setMessage('Trip cancelled.');
      await refresh();
    });
  }

  function correctResponse(event: FormEvent<HTMLFormElement>, code: string, row: RosterMember) {
    event.preventDefault();
    const form = event.currentTarget;
    const reason = new FormData(form).get('reason');
    const decision = row.decision === 'approved' ? 'declined' : 'approved';
    void run(async signal => {
      await api.post(noticesApi + '/' + code + '/correct', {
        student_code: row.student_code, decision, reason, revision: Number(row.revision),
      }, { signal });
      if (signal.aborted) return;
      form.reset();
      setHistory(undefined);
      setMessage('Correction recorded.');
      await loadRoster(code, signal);
    });
  }

  function showHistory(code: string, student: string) {
    if (history?.code === code && history.student === student) { setHistory(undefined); return; }
    void run(async signal => {
      const response = await api.get<CorrectionHistory>(
        noticesApi + '/' + code + '/history?student_code=' + encodeURIComponent(student), { signal },
      );
      if (!signal.aborted) setHistory({ code, student, data: response.data });
    });
  }

  const upcoming = inbox?.notices.filter(notice => !notice.cancelled_at && notice.event_date >= inbox.today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date));

  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-semibold">Messages</h1>
      {(tab === 'inbox' || tab === 'calendar') && <Button variant="outline" disabled={busy} onClick={() => { setError(''); void refresh(); }}>Refresh</Button>}
    </div>
    {tab==='history'&&<MessageHistory open={setTab} slips={showSlips} requests={showRequests}/>}
    {tab==='chat'&&<><Button onClick={()=>window.dispatchEvent(new CustomEvent('academixy:open-chat'))}>Open conversations</Button><FamilyContacts/></>}
    {tab==='history'&&<AdmissionConversations/>}
    <div role="group" aria-label="School inbox views" className="flex flex-wrap gap-2">
      {tab!=='history'&&<Button onClick={()=>setTab('history')}>Back to inbox</Button>}
      {canOpen(user,'/dashboard/communication-credits')&&<Button variant="outline" asChild><Link to="/dashboard/communication-credits">Buy credits</Link></Button>}
      {canOpen(user,'/dashboard/communications-centre')&&<Button asChild variant="outline"><Link to="/dashboard/communications-centre">School communication</Link></Button>}
      {canOpen(user,'/communications/files')&&<Button variant="outline" asChild><a href="/communications/files">Files</a></Button>}
      {showSlips && <>
      <Button variant={tab === 'inbox' ? 'default' : 'outline'} aria-pressed={tab === 'inbox'} onClick={() => setTab('inbox')}>Notices</Button>
      <Button variant={tab === 'calendar' ? 'default' : 'outline'} aria-pressed={tab === 'calendar'} onClick={() => setTab('calendar')}>Calendar</Button>
      </>}
      {(canAct(user,'inbox:care') || canAct(user,'inbox:sharing')) &&
        <Button variant={tab==='care'?'default':'outline'} onClick={()=>setTab('care')}>{canAct(user,'inbox:care')?'Health and consent':'Family access'}</Button>}
      {alerts && <Button variant={tab === 'alerts' ? 'default' : 'outline'} aria-pressed={tab === 'alerts'} onClick={() => setTab('alerts')}>Notifications</Button>}
      <Button data-guide="announcements" variant={tab === 'announcements' ? 'default' : 'outline'} aria-pressed={tab === 'announcements'} onClick={() => setTab('announcements')}>Announcements</Button>
      {showRequests && <Button variant={tab === 'requests' ? 'default' : 'outline'} aria-pressed={tab === 'requests'}
        onClick={() => setTab('requests')}>Guardian requests</Button>}
    </div>
    {tab === 'care' && (canAct(user,'inbox:care') || canAct(user,'inbox:sharing')) && <LearnerCare key={scope} scope={scope} sharingOnly={!canAct(user,'inbox:care')} />}
    {alerts && tab === 'alerts' && <NotificationContent />}
    {tab === 'announcements' && <SchoolAnnouncements key={focus+compose} focus={focus} compose={compose} scope={scope} />}
    {showRequests && tab === 'requests' && <GuardianRequests key={focus} focus={focus} scope={scope} />}
    {(tab === 'inbox' || tab === 'calendar') && error && <p role="alert" className="text-destructive">{error}</p>}
    {(tab === 'inbox' || tab === 'calendar') && message && <p role="status">{message}</p>}
    {(tab === 'inbox' || tab === 'calendar') && !inbox && !error && <p role="status">Loading school notices...</p>}
    {inbox && tab === 'calendar' && <section className="space-y-3">
      <h2 className="text-xl font-semibold">Upcoming trips</h2>
      {!upcoming?.length && <p>No upcoming trips.</p>}
      <ul className="space-y-2">
        {upcoming?.map(notice => <li className="rounded-lg border bg-card p-3"
          key={'student_code' in notice ? guardianNoticeId(notice) : notice.notice_code}>
          <time dateTime={notice.event_date} className="font-semibold">{dateLabel(notice.event_date)}</time>
          <p>{notice.title} · {notice.class_name}{'learner' in notice ? ' · ' + notice.learner : ''}</p>
        </li>)}
      </ul>
    </section>}
    {inbox && tab === 'inbox' && <>
      {!focus && inbox.mode === 'staff' && inbox.classes.length > 0 && <form className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2" onSubmit={publish}>
        <h2 className="text-xl font-semibold sm:col-span-2">Publish a trip permission slip</h2>
        <label>Class<select name="class_code" className={field} required defaultValue="">
          <option value="" disabled>Select a class</option>
          {inbox.classes.map(item => <option key={item.class_code} value={item.class_code}>{item.name}</option>)}
        </select></label>
        <label>Trip title<input className={field} name="title" maxLength={120} required /></label>
        <label>Trip date<input className={field} name="event_date" type="date" min={inbox.today} required /></label>
        <label>Reply by<input className={field} name="reply_by" type="date" min={inbox.today} required /></label>
        <label className="sm:col-span-2">Trip details<textarea className={field} name="details" rows={4} maxLength={4000} required /></label>
        <p className="text-sm text-muted-foreground sm:col-span-2">Active learners in this class will be included. Guardians respond through their own accounts.</p>
        <Button className="justify-self-start" disabled={busy}>Publish permission slip</Button>
      </form>}
      {inbox.notices.length === 0 && <p>No class notices yet.</p>}
      {inbox.notices.map(notice => {
        const guardianId = 'student_code' in notice ? guardianNoticeId(notice) : undefined;
        return <article key={guardianId ?? notice.notice_code} id={guardianId} tabIndex={guardianId ? -1 : undefined}
          className="scroll-mt-6 space-y-3 rounded-lg border bg-card p-4">
          <h2 className="text-xl font-semibold">{notice.title}</h2>
          <p className="text-sm text-muted-foreground">{notice.class_name} · Trip {dateLabel(notice.event_date)} · Reply by {dateLabel(notice.reply_by)}</p>
          <p className="whitespace-pre-wrap break-words">{notice.details}</p>
          {notice.cancelled_at && <p className="break-words rounded-md border border-destructive/30 p-3">
            <strong>Trip cancelled.</strong> {notice.cancellation_reason}
          </p>}
          {inbox.mode === 'staff' && 'can_cancel' in notice && Number(notice.can_cancel) === 1 && !notice.cancelled_at &&
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer font-medium">Cancel this trip</summary>
              <form className="mt-3 space-y-2" onSubmit={event => cancelTrip(event, notice.notice_code)}>
                <p>Guardians will see this reason. The slip will stop accepting replies.</p>
                <label>Cancellation reason<textarea className={field} name="reason" maxLength={500} required /></label>
                <Button variant="destructive" disabled={busy}>Confirm cancellation</Button>
              </form>
            </details>}
          {'learner' in notice && <>
            <p><strong>{notice.learner}</strong> · {notice.cancelled_at ? 'Replies closed' : notice.decision === 'approved' ? 'Permission granted' : notice.decision === 'declined' ? 'Permission declined' : notice.reply_by < inbox.today ? 'Reply period closed' : 'Awaiting a response'}</p>
            {inbox.mode === 'guardian' && canAnswerNotice(inbox, notice) &&
              <form className="flex flex-wrap items-end gap-3" onSubmit={event => respond(event, notice)}>
                <label>Trip permission<select className={field} name="decision" required defaultValue="">
                  <option value="" disabled>Choose a response</option><option value="approved">Give permission</option><option value="declined">Decline permission</option>
                </select></label>
                <Button disabled={busy}>Send response</Button>
              </form>}
          </>}
          {inbox.mode === 'staff' && <Button variant="outline" disabled={busy}
            aria-expanded={roster?.code === notice.notice_code} onClick={() => showRoster(notice.notice_code)}>
            {roster?.code === notice.notice_code ? 'Hide responses' : 'View responses'}
          </Button>}
          {inbox.mode === 'staff' && roster?.code === notice.notice_code && <section className="space-y-2">
            <h3 className="font-semibold">Guardian responses</h3>
            {!notice.cancelled_at && <p>{roster.rows.filter(row => Number(row.currently_enrolled) === 1 && !row.decision).length} outstanding</p>}
            {!notice.cancelled_at && roster.rows.some(row => Number(row.currently_enrolled) === 1 && !row.decision && Number(row.has_linked_guardian) === 0)
              && <p className="text-sm text-muted-foreground">Learners without a linked guardian account need follow-up.</p>}
            <ul className="divide-y">{roster.rows.map(row => <li key={row.student_code} className="space-y-2 py-2">
              <div className="flex justify-between gap-3">
                <span>{row.learner}</span>
                <span>{row.decision === 'approved' ? 'Approved' : row.decision === 'declined' ? 'Declined' : Number(row.currently_enrolled) !== 1 ? 'No longer enrolled' : notice.cancelled_at ? 'No response before cancellation' : Number(row.has_linked_guardian) === 0 ? 'No linked guardian account' : 'Awaiting response'}</span>
              </div>
              {inbox.can_correct && row.decision && <>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => showHistory(notice.notice_code, row.student_code)}
                  aria-expanded={history?.code === notice.notice_code && history.student === row.student_code}>Response history</Button>
                {history?.code === notice.notice_code && history.student === row.student_code && <div className="space-y-2 break-words">
                  <p>Original response: {history.data.original_decision} · {history.data.responded_at} UTC</p>
                  <ol className="space-y-2">{history.data.corrections.map((entry, index) => <li key={index}>
                    <p>{entry.previous_decision} to {entry.decision} · {entry.actor_name} · {entry.corrected_at} UTC</p>
                    <p>{entry.reason}</p>
                  </li>)}</ol>
                </div>}
                {!notice.cancelled_at && Number(row.currently_enrolled) === 1 && <details className="rounded-md border p-3">
                  <summary className="cursor-pointer font-medium">Correct response</summary>
                  <form className="mt-3 space-y-2" onSubmit={event => correctResponse(event, notice.notice_code, row)}>
                    <p>Change {row.decision} to {row.decision === 'approved' ? 'declined' : 'approved'} for {row.learner}.</p>
                    <label>Correction reason<textarea className={field} name="reason" maxLength={500} required /></label>
                    <Button disabled={busy}>Save correction</Button>
                  </form>
                </details>}
              </>}
            </li>)}</ul>
          </section>}
        </article>;
      })}
    </>}
  </main>;
}

