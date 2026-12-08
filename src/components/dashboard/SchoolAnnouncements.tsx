import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { downloadLearningPdf } from '@/lib/api';
import { schoolDateLabel } from '@/lib/schoolNotices';

type Audience = 'school' | 'grade' | 'group';
type Announcement = {
  notice_code: string;
  title: string;
  details: string;
  audience_label: string;
  published_at: string;
  scheduled_at: string | null;
  released: boolean;
  can_interact: boolean;
  file_name: string | null;
  acknowledged_at: string | null;
  acknowledgement_count?: number;
};
type Feed = {
  can_publish: boolean;
  grades?: string[];
  groups?: { id: number | string; name: string }[];
  notices: Announcement[];
};

type Report = {
  recipients: { first_name: string; last_name: string; acknowledged_at: string }[];
  has_more: boolean;
};

const field = 'block w-full rounded-md border bg-background p-2';
const endpoint = '/school-announcements';
const newCode = () => crypto.randomUUID().replace(/-/g, '');
const dateTimeLabel = (utc: string) =>
  new Date(utc.replace(' ', 'T') + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function SchoolAnnouncements({ scope }: { scope: string }) {
  const begin = useRequestLease(scope);
  const [feed, setFeed] = useState<Feed>();
  const [audience, setAudience] = useState<Audience | ''>('');
  const [requestCode, setRequestCode] = useState(newCode);
  const [busy, setBusy] = useState(false);
  const [interaction, setInteraction] = useState<string>();
  const [report, setReport] = useState<{ code: string; page: number; data: Report }>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    const lease = begin();
    try {
      const { data } = await api.get<Feed>(endpoint, { signal: lease.signal });
      if (lease.current()) setFeed(data);
    } catch {
      if (lease.current()) setError('Could not load announcements. Try refreshing.');
    } finally {
      lease.finish();
    }
  }, [begin]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !audience) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const lease = begin('publish');
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const schedule = String(fields.get('scheduled_at') ?? '');
      const when = schedule ? new Date(schedule) : null;
      if (when && (!Number.isFinite(when.getTime()) || when.getTime() <= Date.now())) {
        throw new Error('Choose a future publication time.');
      }
      const attachment = fields.get('document');
      if (attachment instanceof File && attachment.size > 2 * 1024 * 1024) {
        throw new Error('Choose a PDF no larger than 2 MB.');
      }
      const content = {
        notice_code: requestCode, audience, title: fields.get('title'), details: fields.get('details'),
        ...(audience === 'grade' ? { grade: fields.get('grade') } : {}),
        ...(audience === 'group' ? { group_id: Number(fields.get('group_id')) } : {}),
        ...(when ? { scheduled_at: when.toISOString().replace('.000Z', 'Z') } : {}),
      };
      let body: FormData | typeof content = content;
      if (attachment instanceof File && attachment.name) {
        body = new FormData();
        body.set('announcement', JSON.stringify(content));
        body.set('document', attachment);
      }
      await api.post(endpoint, body, { signal: lease.signal });
      if (!lease.current()) return;
      form.reset();
      setAudience('');
      setRequestCode(newCode());
      setMessage(when ? 'Announcement scheduled.' : 'Announcement published.');
      await refresh();
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Could not publish the announcement.');
    } finally {
      if (lease.current()) setBusy(false);
      lease.finish();
    }
  }

  async function interact(notice: Announcement, action: 'attachment' | 'acknowledge') {
    if (interaction || !notice.can_interact) return;
    const lease = begin('interact');
    const path = endpoint + '/' + notice.notice_code + '/' + action;
    setError('');
    setInteraction(notice.notice_code);
    try {
      if (action === 'attachment' && notice.file_name) {
        await downloadLearningPdf(path, notice.file_name, lease.signal);
      } else if (action === 'acknowledge') {
        await api.post(path, {}, { signal: lease.signal });
        if (lease.current()) await refresh();
      }
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Could not complete the request.');
    } finally {
      if (lease.current()) setInteraction(undefined);
      lease.finish();
    }
  }

  async function loadReport(code: string, page = 1) {
    const lease = begin('report');
    setError('');
    try {
      const { data } = await api.get<Report>(endpoint + '/' + code + '/acknowledgements?page=' + page,
        { signal: lease.signal });
      if (lease.current()) setReport({ code, page, data });
    } catch (problem) {
      if (lease.current()) {
        setReport(undefined);
        setError(problem instanceof Error ? problem.message : 'Could not load acknowledgements.');
      }
    } finally {
      lease.finish();
    }
  }

  return <section className="space-y-4" aria-labelledby="school-announcements-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="school-announcements-title" className="text-xl font-semibold">Announcements</h2>
      <Button type="button" variant="outline" onClick={() => { setError(''); void refresh(); if (report) void loadReport(report.code, report.page); }}>Refresh announcements</Button>
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!feed && !error && <p role="status">Loading announcements...</p>}
    {feed?.can_publish && <form onSubmit={publish} className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
      <h3 className="text-lg font-semibold sm:col-span-2">Publish an announcement</h3>
      <label htmlFor="announcement-audience">Audience
        <select id="announcement-audience" required value={audience} className={field} onChange={event => {
          const selection = event.target.value;
          if (selection === '' || selection === 'school' || selection === 'grade' || selection === 'group') setAudience(selection);
        }}>
          <option value="" disabled>Select an audience</option>
          <option value="school">Whole school</option><option value="grade">Grade</option><option value="group">Contact group</option>
        </select>
      </label>
      {audience === 'grade' && <label htmlFor="announcement-grade">Grade
        <select id="announcement-grade" name="grade" className={field} required defaultValue="">
          <option value="" disabled>Choose a grade</option>
          {feed.grades?.map(grade => <option key={grade}>{grade}</option>)}
        </select>
      </label>}
      {audience === 'group' && <label htmlFor="announcement-group">Contact group
        <select id="announcement-group" name="group_id" className={field} required defaultValue="">
          <option value="" disabled>Choose a group</option>
          {feed.groups?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>}
      <label className="sm:col-span-2">Title<input name="title" className={field} maxLength={120} required /></label>
      <label className="sm:col-span-2">Message<textarea name="details" className={field} rows={4} maxLength={4000} required /></label>
      <label>Publish later (local time)<input name="scheduled_at" type="datetime-local" className={field} /></label>
      <label>PDF attachment (up to 2 MB)<input name="document" type="file" accept=".pdf,application/pdf" className={field} /></label>
      {audience && <p className="text-sm text-muted-foreground sm:col-span-2">
        {audience === 'school' ? 'Visible in Academixy to members of this school.' :
          audience === 'grade' ? 'Visible to learners in this grade and their linked guardians.' :
            'Visible to members with linked school accounts and to guardians of learners in the group.'}
      </p>}
      <Button disabled={busy || !audience} className="justify-self-start">Publish announcement</Button>
    </form>}
    {feed?.notices.length === 0 && <p>No announcements for your account yet.</p>}
    {feed?.notices.map(notice => <article key={notice.notice_code} className="space-y-2 rounded-lg border bg-card p-4">
      <h3 className="break-words text-lg font-semibold">{notice.title}</h3>
      <p className="break-words text-sm text-muted-foreground">{feed.can_publish && <>{notice.audience_label} · </>}
        {notice.scheduled_at ? (notice.released ? 'Published ' : 'Scheduled for ') + dateTimeLabel(notice.scheduled_at)
          : schoolDateLabel(notice.published_at.slice(0, 10))}</p>
      <p className="whitespace-pre-wrap break-words">{notice.details}</p>
      {feed.can_publish && notice.released && <>
        <p className="text-sm">Acknowledged by {notice.acknowledgement_count} {notice.acknowledgement_count === 1 ? 'recipient' : 'recipients'}</p>
        {!!notice.acknowledgement_count && <Button type="button" variant="outline"
          onClick={() => void loadReport(notice.notice_code)}>View acknowledgements</Button>}
        {report?.code === notice.notice_code && <section className="space-y-2" aria-label="Acknowledgement report">
          <ul className="list-disc pl-5 text-sm">
            {report.data.recipients.map((recipient, index) => <li key={index}>
              {recipient.first_name} {recipient.last_name} · {dateTimeLabel(recipient.acknowledged_at)}
            </li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            {report.page > 1 && <Button type="button" variant="outline"
              onClick={() => void loadReport(notice.notice_code, report.page - 1)}>Previous page</Button>}
            {report.data.has_more && <Button type="button" variant="outline"
              onClick={() => void loadReport(notice.notice_code, report.page + 1)}>Next page</Button>}
          </div>
        </section>}
      </>}
      {notice.can_interact && <div className="flex flex-wrap items-center gap-2">
        {notice.file_name && <Button type="button" variant="outline" disabled={!!interaction}
          onClick={() => void interact(notice, 'attachment')}>Download attachment</Button>}
        {notice.acknowledged_at
          ? <span className="text-sm">Acknowledged {dateTimeLabel(notice.acknowledged_at)}</span>
          : <Button type="button" variant="outline" disabled={!!interaction}
            onClick={() => void interact(notice, 'acknowledge')}>Acknowledge</Button>}
      </div>}
    </article>)}
  </section>;
}

