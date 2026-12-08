import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import api from '@/lib/api';
import { useRequestLease } from '@/hooks/useRequestLease';
import { canAnswerNotice, guardianNoticeId, schoolDateLabel, schoolInboxPath, type GuardianInbox, type GuardianNotice } from '@/lib/schoolNotices';

type View = { status: 'loading' | 'error' } | { status: 'ready'; inbox: GuardianInbox };

export function ParentSchoolOverview({ scope, token }: { scope: string; token: string }) {
  const begin = useRequestLease(scope);
  const [view, setView] = useState<View>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const lease = begin();
    void api.get<GuardianInbox>('/school-notices', { signal: lease.signal })
      .then(({ data }) => {
        if (!lease.current() || api.getToken() !== token) return;
        setView(data.mode === 'guardian' ? { status: 'ready', inbox: data } : { status: 'error' });
      })
      .catch(() => {
        if (lease.current() && api.getToken() === token) setView({ status: 'error' });
      })
      .finally(lease.finish);
    return lease.cancel;
  }, [attempt, begin, token]);

  if (view.status !== 'ready') {
    return <section aria-labelledby="family-updates-title" className="space-y-2">
      <h2 id="family-updates-title" className="text-xl font-semibold">School updates</h2>
      {view.status === 'loading' ? <p role="status">Loading school updates…</p> : <>
        <p role="alert">School updates are temporarily unavailable.</p>
        <Button variant="outline" onClick={() => {
          setView({ status: 'loading' });
          setAttempt(value => value + 1);
        }}>Retry school updates</Button>
      </>}
    </section>;
  }

  const { inbox } = view;
  const needed = inbox.notices.filter(notice => canAnswerNotice(inbox, notice))
    .sort((a, b) => a.reply_by.localeCompare(b.reply_by));
  const upcoming = inbox.notices.filter(notice => !notice.cancelled_at && notice.event_date >= inbox.today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date));
  const latest = [...inbox.notices].sort((a, b) => b.published_at.localeCompare(a.published_at));

  return <section aria-labelledby="family-updates-title" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="family-updates-title" className="text-xl font-semibold">School updates</h2>
      <Button asChild variant="outline"><Link to={schoolInboxPath}>Open school inbox</Link></Button>
    </div>
    <div className="grid gap-3 lg:grid-cols-3">
      <NoticeCard title="Replies due" notices={needed} empty={inbox.can_reply ? 'No replies due.' : 'This account has read-only access.'}
        date={notice => `Reply by ${schoolDateLabel(notice.reply_by)}`} action="Review permission slip" />
      <NoticeCard title="Upcoming trips" notices={upcoming} empty="No trips are scheduled."
        date={notice => schoolDateLabel(notice.event_date)} />
      <NoticeCard title="Latest notices" notices={latest} empty="No school notices yet."
        date={notice => `Posted ${schoolDateLabel(notice.published_at.slice(0, 10))}`} />
    </div>
  </section>;
}

function NoticeCard({ title, notices, empty, date, action = 'View notice' }: {
  title: string;
  notices: GuardianNotice[];
  empty: string;
  date: (notice: GuardianNotice) => string;
  action?: string;
}) {
  return <Card>
    <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent>
      {notices.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> :
        <ul className="divide-y">
          {notices.slice(0, 3).map(notice => <li className="space-y-1 break-words py-3 first:pt-0 last:pb-0"
            key={guardianNoticeId(notice)}>
            <p className="font-medium">{notice.title}{notice.cancelled_at && <span className="text-destructive"> · Cancelled</span>}</p>
            <p className="text-sm text-muted-foreground">{notice.learner} · {notice.class_name}</p>
            <p className="text-sm">{date(notice)}</p>
            <Link className="inline-block py-1 text-sm font-medium text-primary underline underline-offset-4"
              aria-label={`${action} for ${notice.learner}: ${notice.title}`}
              to={schoolInboxPath + '#' + guardianNoticeId(notice)}>{action}</Link>
          </li>)}
        </ul>}
    </CardContent>
  </Card>;
}

