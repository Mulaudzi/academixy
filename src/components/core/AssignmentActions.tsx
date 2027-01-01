import { MarkingAssistant } from '@/components/academics/MarkingAssistant';
import { canAct } from '@/config/navigationAccess';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { downloadLearningPdf } from '@/lib/api';
import type { Row } from './resourceRows';

const reviewFilters = [
  { key: 'all', label: 'All submissions' },
  { key: 'pending', label: 'Needs marking' },
  { key: 'marked', label: 'Marked' },
] as const;

function isMarked(submission: Row) {
  return submission.marks_obtained != null || submission.status === 'graded';
}

export function AssignmentActions({ assignment }: { assignment: Row }) {
  const { user, currentSchoolId } = useAuth();
  const school = currentSchoolId ?? user?.school_id;
  const token = api.getToken();
  if (!user || !token || !canAct(user, 'assignment:details') || !['admin', 'master', 'owner', 'developer', 'teacher', 'student', 'parent'].includes(user.role) || (assignment.school_id != null && Number(assignment.school_id) !== school)) return null;
  const scope = JSON.stringify([user.id, school, user.role, token, assignment.id, assignment.status, assignment.updated_at, assignment.total_marks]);
  return <ScopedAssignment key={scope} assignment={assignment} scope={scope} token={token} role={user.role} />;
}

function ScopedAssignment({ assignment, scope, token, role }: { assignment: Row; scope: string; token: string; role: string }) {
  const begin = useRequestLease(scope);
  const session = useRef<ReturnType<typeof begin> | null>(null);
  const ready = useRef(false), writing = useRef(false);
  const [open, setOpen] = useState(false), [loading, setLoading] = useState(false), [failed, setFailed] = useState(false);
  const [details, setDetails] = useState<Row | null>(null), [submissions, setSubmissions] = useState<Row[]>([]);
  const [answer, setAnswer] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<(typeof reviewFilters)[number]['key']>('all');
  const [notice, setNotice] = useState('');
  const { user } = useAuth();
  const canSubmit = canAct(user, 'assignment:submit');
  const canGrade = canAct(user, 'assignment:grade') && ['admin', 'master', 'owner', 'developer', 'teacher'].includes(role);
  const current = (lease: ReturnType<typeof begin>) => lease.current() && api.getToken() === token;

  function close() {
    session.current?.cancel(); session.current = null; ready.current = false;
    setOpen(false); setDetails(null); setSubmissions([]); setAnswer(''); setError(''); setFailed(false); setLoading(false);
    setFilter('all'); setNotice('');
  }
  async function load(lease: ReturnType<typeof begin>) {
    if (!current(lease)) return;
    ready.current = false; setLoading(true); setFailed(false); setDetails(null); setSubmissions([]);
    try {
      const response = await api.get<Row>(`/assignments/${assignment.id}`, { signal: lease.signal });
      if (!current(lease)) return;
      const loaded = response.data;
      if (!loaded || (String(loaded.id) !== String(assignment.id) && loaded.assignment_code !== assignment.id) || !Array.isArray(loaded.submissions) || !['draft', 'published', 'closed'].includes(String(loaded.status))) throw Error('Assignment details could not be confirmed. Retry.');
      const seen = new Set<string>();
      for (const value of loaded.submissions) {
        if (!value || typeof value !== 'object' || !Number.isInteger(Number(value.id)) || Number(value.id) <= 0 || seen.has(String(value.id)) || (value.assignment_id != null && String(value.assignment_id) !== String(loaded.id))) throw Error('Saved submissions could not be confirmed. Retry.');
        seen.add(String(value.id));
      }
      setDetails(loaded); setSubmissions(loaded.submissions as Row[]); ready.current = true;
    } catch (e) {
      if (current(lease)) { setFailed(true); setError(e instanceof Error ? e.message : 'Unable to load submissions'); }
    } finally { if (current(lease)) setLoading(false); }
  }
  async function show() {
    if (writing.current) return;
    const lease = begin('modal'); if (!current(lease)) return;
    session.current = lease; setOpen(true); setAnswer(''); setError(''); await load(lease);
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const modal = session.current;
    if (!modal || !current(modal) || !ready.current || writing.current || !canSubmit || role !== 'student' || details?.status !== 'published' || submissions.length) return;
    const form = new FormData(event.currentTarget);
    const file = form.get('document');
    if (!answer.trim() && !(file instanceof File && file.size)) { setError('Enter an answer or upload a PDF'); return; }
    writing.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const response = await api.get<{ id: number }>('/auth/profile-entity?type=student', { signal: modal.signal });
      if (!current(modal)) return;
      form.set('student_id', String(response.data.id));
      form.set('submission_text', answer);
      await api.post(`/assignments/${assignment.id}/submit`, form, { signal: modal.signal });
      if (!current(modal)) return;
      setNotice('Assignment submitted.');
      setAnswer(''); await load(modal);
    } catch (e) { if (current(modal)) setError(e instanceof Error ? e.message : 'Unable to confirm submission. Refresh before retrying.'); }
    finally { writing.current = false; setBusy(false); }
  }
  async function grade(event: React.FormEvent<HTMLFormElement>, submission: Row) {
    event.preventDefault(); const modal = session.current;
    if (!modal || !current(modal) || !ready.current || writing.current || !canGrade || !details) return;
    const form = new FormData(event.currentTarget), text = String(form.get('marks') ?? '').trim(), marks = Number(text), total = Number(details.total_marks);
    if (!text || !Number.isFinite(marks) || marks < 0 || !Number.isFinite(total) || total <= 0 || marks > total) { setError('Enter marks within the current assignment total'); return; }
    writing.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await api.post(`/assignments/submissions/${submission.id}/grade`, { marks_obtained: marks, feedback: String(form.get('feedback') ?? '') }, { signal: modal.signal });
      if (current(modal)) {
        setNotice(`Grade saved for ${String(submission.student_name)}.`);
        await load(modal);
      }
    } catch (e) { if (current(modal)) setError(e instanceof Error ? e.message : 'Unable to confirm grading. Refresh before retrying.'); }
    finally { writing.current = false; setBusy(false); }
  }
  async function release(s:Row) {
    const modal=session.current
    if (!modal || !current(modal) || !ready.current || writing.current || !canGrade || role!=='teacher' || !s.pending_review) return
    writing.current=true; setBusy(true); setError(''); setNotice('')
    try {
      await api.post(`/assignments/submissions/${s.id}/grade`,{release:s.pending_review},{signal:modal.signal})
      if(current(modal)){setNotice('Grade released.'); await load(modal)}
    } catch(e){if(current(modal)) setError(e instanceof Error?e.message:'Refresh and review this mark again.')}
    finally {writing.current=false; setBusy(false)}
  }
  async function downloadDocument(submission: Row) {
    const modal = session.current;
    if (!modal || !current(modal)) return;
    try {
      await downloadLearningPdf(`/assignments/${assignment.id}/submission-document/${submission.id}`, 'assignment-submission.pdf', modal.signal);
    } catch (e) {
      if (current(modal)) setError(e instanceof Error ? e.message : 'Document download failed');
    }
  }
  const total = Number(details?.total_marks), gradeable = Number.isFinite(total) && total > 0;
  const marked = submissions.filter(isMarked).length;
  const counts = { all: submissions.length, marked, pending: submissions.length - marked };
  const visibleSubmissions = canGrade && filter !== 'all'
    ? submissions.filter(submission => isMarked(submission) === (filter === 'marked'))
    : submissions;
  return <><Button size="sm" variant="outline" disabled={busy} onClick={() => void show()}>{canGrade ? 'Review submissions' : 'View assignment'}</Button>
    <Dialog open={open} onOpenChange={next => { if (!next) close(); }}><DialogContent className="max-h-[85vh] overflow-auto">
      <DialogHeader>
        <DialogTitle>{String(details?.title ?? assignment.title)}</DialogTitle>
        <DialogDescription>{canGrade ? 'Review submitted work and record marks and feedback.' : 'View the instructions, rubric and submitted work.'}</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {(busy || notice) && <p role="status" className={!busy && notice==='Assignment submitted.' ? 'handed-in' : undefined}>{busy ? 'Saving assignment changes…' : notice}</p>}
      {loading && <p role="status">Loading submissions...</p>}
      {failed && <Button type="button" variant="outline" onClick={() => void show()}>Retry</Button>}
      {!loading && !failed && details && <>
        <p>Due: {String(details.due_date ?? '')}{details.due_time ? ' ' + String(details.due_time) : ''}</p>
        {canGrade&&gradeable&&<p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">Saved marks and feedback stay private until a teacher releases them.</p>}
        {gradeable && <p>Maximum marks: {total}</p>}
        {Boolean(details.description) && <section><h2 className="font-semibold">Instructions</h2><p className="whitespace-pre-wrap">{String(details.description)}</p></section>}
        {Boolean(details.rubric) && <section><h2 className="font-semibold">Marking rubric</h2><p className="whitespace-pre-wrap">{String(details.rubric)}</p></section>}
        {canSubmit && role === 'student' && !submissions.length && details.status === 'published' && <form onSubmit={submit} className="space-y-3"><label htmlFor="assignment-answer">Your answer</label><textarea id="assignment-answer" className="w-full border rounded p-2 bg-background" value={answer} onChange={e => setAnswer(e.target.value)} /><label className="block">PDF attachment (up to 5 MB)<input className="block max-w-full" name="document" type="file" accept="application/pdf" /></label><Button type="submit" disabled={busy}>Submit assignment</Button></form>}
        {canGrade && submissions.length > 0 && <div role="group" aria-label="Filter submissions" className="flex flex-wrap gap-2">
          {reviewFilters.map(option => <Button key={option.key} type="button" size="sm"
            variant={filter === option.key ? 'default' : 'outline'} aria-pressed={filter === option.key}
            onClick={() => setFilter(option.key)}>{option.label} ({counts[option.key]})</Button>)}
        </div>}
        {visibleSubmissions.map(s => <article key={JSON.stringify([s.id, s.marks_obtained, s.feedback, s.graded_at])} className="space-y-2 rounded border p-3">
          <h2 className="font-semibold">{String(s.student_name)} <span className="font-normal text-muted-foreground">· {String(s.status)}</span></h2>
          {Boolean(s.submission_text) && <p className="whitespace-pre-wrap">{String(s.submission_text)}</p>}
          {Number(s.has_document) === 1 && <Button type="button" size="sm" variant="outline" onClick={() => void downloadDocument(s)}>
            Download PDF for {String(s.student_name)}
          </Button>}
          {s.marks_obtained != null && <p>Marks: {String(s.marks_obtained)} / {String(details.total_marks)}</p>}
          {Boolean(s.feedback) && <p>Feedback: {String(s.feedback)}</p>}
          {canGrade && Boolean(s.pending_review) && <div>Awaiting teacher release {role==='teacher' && <Button disabled={busy} onClick={()=>void release(s)}>Release saved grade</Button>}</div>}
          {canGrade && gradeable && role==='teacher' && <MarkingAssistant kind="assignment" record={Number(s.id)}
            prompt={String(details.description??details.title??'')} answer={String(s.submission_text??'')} maximum={Number(total)}/>}
          {canGrade && gradeable && <form onSubmit={e => void grade(e, s)} className="space-y-2">
            <label>Marks out of {String(total)}<input aria-label={'Marks for ' + s.student_name} className="w-full rounded border bg-background p-2" name="marks" type="number" min={0} max={total} step="0.01" required defaultValue={String(s.marks_obtained ?? '')} /></label>
            <label>Feedback<textarea className="w-full rounded border bg-background p-2" name="feedback" defaultValue={String(s.feedback ?? '')} /></label>
            <Button type="submit" disabled={busy}>Save grade</Button>
          </form>}
        </article>)}
        {canGrade && !gradeable && <p>Current total marks are unavailable. Grading is disabled.</p>}
        {!submissions.length && <p>No submissions recorded.</p>}
        {submissions.length > 0 && !visibleSubmissions.length && <p>{filter === 'pending' ? 'All submissions have been marked.' : 'No submissions have been marked yet.'}</p>}
      </>}
    </DialogContent></Dialog>
  </>;
}
