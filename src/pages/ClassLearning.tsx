import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { downloadLearningPdf } from '@/lib/api';

type SchoolClass = { class_code: string; name: string; can_manage: boolean };
type Resource = { resource_code: string; title: string; video_url: string | null; file_name: string | null };
type Room = { room: string; title: string; class_code: string };
type Ticket = { app: string; room: string; token: string; moderator: boolean };
type Learner = { provider_user: string; name: string; blocked_at: number | null; provider_banned_at: number | null; connected: number };
const field = 'block w-full rounded-md border bg-background px-3 py-2';

export default function ClassLearning() {
  const { user, currentSchoolId } = useAuth();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, api.getToken()]);
  return <DashboardLayout><Workspace key={scope} scope={scope} /></DashboardLayout>;
}

function Workspace({scope}: {scope: string}) {
  const begin = useRequestLease(scope);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selected, setSelected] = useState('');
  const [resources, setResources] = useState<Resource[]>([]);
  const [resourceQuery, setResourceQuery] = useState('');
  const [resourceType, setResourceType] = useState<'all' | 'video' | 'pdf'>('all');
  const [rooms, setRooms] = useState<Room[]>();
  const [ticket, setTicket] = useState<Ticket>();
  const [roster, setRoster] = useState<Learner[]>([]);
  const [target, setTarget] = useState<Learner>();
  const [kind, setKind] = useState('video');
  const [drafts, setDrafts] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const library = useCallback(async (code: string, signal: AbortSignal) => {
    const { data } = await api.get<{ classes: SchoolClass[]; resources: Resource[]; drafts: boolean }>(
      '/learning/library' + (code ? '?class_code=' + encodeURIComponent(code) : ''), {signal});
    if (!signal.aborted) {
      setClasses(data.classes);
      setResources(data.resources);
      setDrafts(data.drafts);
      if (!code) setSelected(data.classes[0]?.class_code ?? '');
    }
  }, []);
  const loadRooms = useCallback(async (signal: AbortSignal) => {
    const {data} = await api.get<{ rooms: Room[] }>('/learning/classrooms', {signal});
    if (!signal.aborted) setRooms(data.rooms);
  }, []);
  useEffect(() => {
    const lease = begin('library');
    setResources([]);
    void library(selected, lease.signal).catch(() => { if (lease.current()) setError('The class library could not be loaded.'); });
    return lease.cancel;
  }, [begin, library, selected]);
  useEffect(() => {
    const lease = begin('rooms');
    void loadRooms(lease.signal).catch(() => { if (lease.current()) setRooms(undefined); });
    return lease.cancel;
  }, [begin, loadRooms]);
  useEffect(() => {
    if (!ticket?.moderator) return;
    const path = '/learning/classrooms/' + ticket.room + '/roster';
    async function update() {
      const lease = begin('roster');
      try {
        const {data} = await api.get<Learner[]>(path, {signal: lease.signal});
        if (lease.current()) setRoster(data);
      } catch {
        if (lease.current()) { setRoster([]); setError('The learner roster could not be refreshed.'); }
      }
    }
    void update();
    const timer = window.setInterval((): void => { void update(); }, 5000);
    return () => { window.clearInterval(timer); const lease = begin('roster'); lease.cancel(); };
  }, [begin, ticket]);

  async function action(work: (signal: AbortSignal) => Promise<void>) {
    const lease = begin('action');
    setBusy(true);
    setError('');
    setMessage('');
    try { await work(lease.signal); }
    catch (e) { if (lease.current()) setError(e instanceof Error ? e.message : 'The request could not be completed.'); }
    finally { if (lease.current()) setBusy(false); }
  }
  async function join(room: string, signal: AbortSignal) {
    const {data} = await api.post<Ticket>('/learning/classrooms/' + room + '/join', {}, {signal});
    if (signal.aborted) return;
    if (data.room !== room || !/^acx-[a-f0-9]{32}$/.test(data.room) || !/^vpaas-magic-cookie-[a-f0-9]{32}$/.test(data.app)
      || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(data.token)) throw Error('Invalid classroom ticket.');
    setRoster([]);
    setTicket(data);
  }
  function addResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set('class_code', selected);
    void action(async (signal): Promise<void> => {
      await api.post('/learning/library', body, {signal});
      await library(selected, signal);
      if (!signal.aborted) { form.reset(); setMessage('Resource added.'); }
    });
  }
  function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    void action(async signal => {
      const {data} = await api.post<{ room: string }>('/learning/classrooms',
        {class_code: selected, title: body.get('title'), minutes: Number(body.get('minutes'))}, {signal});
      await loadRooms(signal);
      if (!signal.aborted) await join(data.room, signal);
    });
  }
  function remove() {
    if (!target || !ticket) return;
    const participant = target.provider_user;
    setTarget(undefined);
    void action(async signal => {
      const {data} = await api.post<{ provider_ban_accepted: boolean; connected_kick_commands_accepted: boolean }>(
        '/learning/classrooms/' + ticket.room + '/remove', {participant}, {signal});
      if (!signal.aborted) setMessage(data.provider_ban_accepted && data.connected_kick_commands_accepted
        ? 'Jitsi accepted the block and any kick commands. Check the roster for disconnection.'
        : 'Academixy has blocked new join requests. Jitsi enforcement is pending. Retry removal.');
    });
  }
  function generateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setDraft('');
    void action(async signal => {
      const { data } = await api.post<{ draft: string }>('/learning/assessment-draft', {
        class_code: selected, topic: form.get('topic'), grade: Number(form.get('grade')), kind: form.get('kind'),
      }, {signal});
      if (!signal.aborted) setDraft(data.draft);
    });
  }
  const manage = classes.find(row => row.class_code === selected)?.can_manage;
  const normalizedQuery = resourceQuery.trim().toLowerCase();
  const visibleResources = resources.filter(resource =>
    resource.title.toLowerCase().includes(normalizedQuery)
    && (resourceType === 'all' || (resourceType === 'video' ? resource.video_url : resource.file_name))
  );
  return <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <h1 className="text-3xl font-semibold">Classroom</h1>
    <label className="block max-w-sm">Class<select className={field} value={selected} disabled={busy || Boolean(ticket)} onChange={e => {setDraft(''); setSelected(e.target.value);}}>
      <option value="" disabled>Choose a class</option>
      {classes.map(row => <option key={row.class_code} value={row.class_code}>{row.name}</option>)}
    </select></label>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {message && <p role="status">{message}</p>}
    <section className="space-y-4 rounded-lg border bg-card p-5"><h2 className="text-xl font-semibold">Video and document library</h2>
      {selected && !resources.length && <p>No resources have been added for this class.</p>}
      {resources.length > 0 && <>
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <label>Search library<input className={field} type="search" value={resourceQuery} onChange={event => setResourceQuery(event.target.value)} /></label>
          <label>Show resources<select className={field} value={resourceType} onChange={event => {
            const type = event.target.value;
            if (type === 'all' || type === 'video' || type === 'pdf') setResourceType(type);
          }}>
            <option value="all">All resources</option>
            <option value="video">Videos</option>
            <option value="pdf">PDF documents</option>
          </select></label>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {visibleResources.length ? `Showing ${visibleResources.length} of ${resources.length} resources` : 'No matching resources.'}
        </p>
      </>}
      <ul className="space-y-2">{visibleResources.map(row => <li key={row.resource_code} className="flex items-center justify-between gap-2 border-b py-2">
        <span>{row.title}</span>
        {row.video_url && <a className="underline" href={row.video_url} target="_blank" rel="noopener noreferrer">Watch video</a>}
        {row.file_name && <Button size="sm" variant="outline" disabled={busy} onClick={() => void action(signal =>
          downloadLearningPdf('/learning/library/' + row.resource_code + '/download', row.file_name!, signal))}>Download PDF</Button>}
      </li>)}</ul>
      {manage && <form onSubmit={addResource} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
        <label>Title<input className={field} name="title" maxLength={120} required /></label>
        <label>Resource type<select className={field} value={kind} onChange={e => setKind(e.target.value)}>
          <option value="video">Video link</option><option value="pdf">PDF document</option></select></label>
        {kind === 'video' ? <label>YouTube or Vimeo URL<input className={field} name="video_url" type="url" required /></label>
          : <label>PDF document<input className={field} name="document" type="file" accept="application/pdf" required /></label>}
        <Button className="self-end" disabled={busy}>Add to library</Button>
      </form>}
    </section>
    {drafts && manage && <section className="space-y-4 rounded-lg border bg-card p-5">
      <h2 className="text-xl font-semibold">Draft a test or exam</h2>
      <p>Review the questions, answer key and marking rubric before using the draft. No learner records are sent.</p>
      <form className="grid gap-3 sm:grid-cols-4" onSubmit={generateDraft}>
        <label>Topic<select className={field} name="topic">
          <option value="fractions">Fractions</option><option value="algebra">Linear equations</option><option value="ecosystems">Ecosystems</option>
          <option value="electricity">Electric circuits</option><option value="comprehension">Reading comprehension</option>
        </select></label>
        <label>Grade<input className={field} type="number" min="4" max="12" defaultValue="7" name="grade" required/></label>
        <label>Assessment<select className={field} name="kind"><option value="test">Test</option><option value="exam">Exam</option></select></label>
        <Button className="self-end" disabled={busy}>Generate draft</Button>
      </form>
      {draft && <label>Draft for teacher review<textarea readOnly className={field} value={draft} rows={16}/></label>}
    </section>}
    <section className="space-y-4 rounded-lg border bg-card p-5"><h2 className="text-xl font-semibold">Live classroom</h2>
      {!rooms && <p>Live classes are currently unavailable.</p>}
      {rooms && !ticket && <>
        <Button variant="outline" disabled={busy} onClick={() => void action(loadRooms)}>Refresh classes</Button>
        <ul className="space-y-2">{rooms.filter(room => room.class_code === selected).map(room => <li className="flex justify-between gap-2" key={room.room}>
          {room.title}<Button variant="outline" disabled={busy} onClick={() => void action(signal => join(room.room, signal))}>Join class</Button>
        </li>)}</ul>
        {manage && <form className="grid gap-3 sm:grid-cols-3" onSubmit={createRoom}>
          <label>Class title<input className={field} name="title" maxLength={120} required /></label>
          <label>Minutes<input className={field} name="minutes" type="number" min={5} max={120} defaultValue={45} required /></label>
          <Button className="self-end" disabled={busy}>Start live class</Button>
        </form>}
      </>}
      {ticket && <>
        <Button variant="outline" disabled={busy} onClick={() => { setTicket(undefined); setTarget(undefined); }}>Leave class</Button>
        <iframe className="h-[55vh] w-full rounded-md bg-black" title="Jitsi live classroom"
          src={'https://8x8.vc/' + ticket.app + '/' + ticket.room + '?jwt=' + encodeURIComponent(ticket.token)
            + '#config.prejoinConfig=%7B%22enabled%22%3Afalse%7D&config.disableInitialGUM=true&config.startWithAudioMuted=true&config.startWithVideoMuted=true'}
          allow="camera; microphone; display-capture; fullscreen; autoplay" referrerPolicy="no-referrer" allowFullScreen />
        {ticket.moderator && <section><h3 className="font-semibold">Learners in this session</h3>
          {!roster.length && <p>Waiting for learners to join.</p>}
          <ul className="space-y-2">{roster.map(learner => <li key={learner.provider_user} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
            <span>{learner.name} ({learner.blocked_at ? (learner.provider_banned_at ? 'Blocked' : 'Provider block pending') : (learner.connected ? 'Connected' : 'Disconnected')})</span>
            {(!learner.provider_banned_at || Boolean(learner.connected)) && <Button variant="destructive" size="sm" disabled={busy} onClick={() => setTarget(learner)}>
              {learner.blocked_at ? 'Retry removal' : 'Remove and block re-entry'}</Button>}
          </li>)}</ul>
        </section>}
      </>}
    </section>
    <AlertDialog open={Boolean(target)} onOpenChange={open => { if (!open) setTarget(undefined); }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove {target?.name}?</AlertDialogTitle>
        <AlertDialogDescription>This learner will be blocked from rejoining this live class.</AlertDialogDescription>
      </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={remove}>Remove and block re-entry</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>;
}
