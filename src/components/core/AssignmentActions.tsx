import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import type { Row } from './resourceRows';

export function AssignmentActions({ assignment }: { assignment: Row }) {
  const { user, currentSchoolId } = useAuth();
  const school = currentSchoolId ?? user?.school_id;
  const token = api.getToken();
  if (!user || !token || !['admin', 'master', 'owner', 'developer', 'teacher', 'student', 'parent'].includes(user.role) || (assignment.school_id != null && Number(assignment.school_id) !== school)) return null;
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
  const canGrade = ['admin', 'master', 'owner', 'developer', 'teacher'].includes(role);
  const current = (lease: ReturnType<typeof begin>) => lease.current() && api.getToken() === token;

  function close() {
    session.current?.cancel(); session.current = null; ready.current = false;
    setOpen(false); setDetails(null); setSubmissions([]); setAnswer(''); setError(''); setFailed(false); setLoading(false);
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
  async function submit(event: React.FormEvent) {
    event.preventDefault(); const modal = session.current;
    if (!modal || !current(modal) || !ready.current || writing.current || role !== 'student' || details?.status !== 'published' || submissions.length) return;
    const text = answer.trim(); if (!text) { setError('Enter your answer'); return; }
    writing.current = true; setBusy(true); setError('');
    try {
      const response = await api.get<{ id: number }>('/auth/profile-entity?type=student', { signal: modal.signal });
      if (!current(modal)) return;
      await api.post(`/assignments/${assignment.id}/submit`, { student_id: response.data.id, submission_text: answer });
      if (!current(modal)) return;
      setAnswer(''); await load(modal);
    } catch (e) { if (current(modal)) setError(e instanceof Error ? e.message : 'Unable to confirm submission. Refresh before retrying.'); }
    finally { writing.current = false; setBusy(false); }
  }
  async function grade(event: React.FormEvent<HTMLFormElement>, submission: Row) {
    event.preventDefault(); const modal = session.current;
    if (!modal || !current(modal) || !ready.current || writing.current || !canGrade || !details) return;
    const form = new FormData(event.currentTarget), text = String(form.get('marks') ?? '').trim(), marks = Number(text), total = Number(details.total_marks);
    if (!text || !Number.isFinite(marks) || marks < 0 || !Number.isFinite(total) || total <= 0 || marks > total) { setError('Enter marks within the current assignment total'); return; }
    writing.current = true; setBusy(true); setError('');
    try {
      await api.post(`/assignments/submissions/${submission.id}/grade`, { marks_obtained: marks, feedback: String(form.get('feedback') ?? '') });
      if (current(modal)) await load(modal);
    } catch (e) { if (current(modal)) setError(e instanceof Error ? e.message : 'Unable to confirm grading. Refresh before retrying.'); }
    finally { writing.current = false; setBusy(false); }
  }
  const total = Number(details?.total_marks), gradeable = Number.isFinite(total) && total > 0;
  return <><Button size="sm" variant="outline" disabled={busy} onClick={() => void show()}>Submissions</Button>{busy && <p role="status">Saving assignment changes…</p>}
    <Dialog open={open} onOpenChange={next => { if (!next) close(); }}><DialogContent className="max-h-[85vh] overflow-auto"><DialogHeader><DialogTitle>{String(details?.title ?? assignment.title)}: submissions</DialogTitle></DialogHeader>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {loading && <p role="status">Loading submissions...</p>}
      {failed && <Button type="button" variant="outline" onClick={() => void show()}>Retry</Button>}
      {!loading && !failed && details && <>
        <p>Due: {String(details.due_date ?? '')}{details.due_time ? ' ' + String(details.due_time) : ''}</p>
        {Boolean(details.description) && <section><h2 className="font-semibold">Instructions</h2><p className="whitespace-pre-wrap">{String(details.description)}</p></section>}
        {role === 'student' && !submissions.length && details.status === 'published' && <form onSubmit={submit} className="space-y-3"><label htmlFor="assignment-answer">Your answer</label><textarea id="assignment-answer" className="w-full border rounded p-2 bg-background" required value={answer} onChange={e => setAnswer(e.target.value)} /><Button type="submit" disabled={busy}>Submit assignment</Button></form>}
        {submissions.map(s => <article key={JSON.stringify([s.id, s.marks_obtained, s.feedback, s.graded_at])} className="border rounded p-3 space-y-2"><p className="font-semibold">{String(s.student_name)} — {String(s.status)}</p><p className="whitespace-pre-wrap">{String(s.submission_text ?? '')}</p>{s.marks_obtained != null && <p>Marks: {String(s.marks_obtained)} / {String(details.total_marks)}</p>}{Boolean(s.feedback) && <p>Feedback: {String(s.feedback)}</p>}{canGrade && gradeable && <form onSubmit={e => void grade(e, s)} className="space-y-2"><label>Marks<input aria-label={'Marks for ' + s.student_name} className="w-full border rounded p-2 bg-background" name="marks" type="number" min={0} max={total} step="0.01" required defaultValue={String(s.marks_obtained ?? '')} /></label><label>Feedback<textarea className="w-full border rounded p-2 bg-background" name="feedback" defaultValue={String(s.feedback ?? '')} /></label><Button type="submit" disabled={busy}>Save grade</Button></form>}</article>)}
        {canGrade && !gradeable && <p>Current total marks are unavailable. Grading is disabled.</p>}
        {!submissions.length && <p>No submissions recorded.</p>}
      </>}
    </DialogContent></Dialog>
  </>;
}
