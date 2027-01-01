import { Link } from 'react-router-dom';
import { schoolTerminology } from '@/lib/schoolProfile';
import { canOpen } from '@/config/navigationAccess';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { ApiError, downloadLearningPdf, fetchPrivateFile } from '@/lib/api';

type SchoolClass = { class_code: string; name: string; can_manage: boolean };
type Resource = { resource_code: string; title: string; video_url: string | null; file_name: string | null };
type Room = { room: string; title: string; class_code: string; subject_code?: string | null; ends_at: number; automatic_recording?: boolean };
type TicketFields = { room: string; token: string; moderator: boolean; joined_at?: number };
type JitsiTicket = TicketFields & { provider: 'jitsi'; origin: string; automatic_recording: true };
type HostedTicket = TicketFields & { provider?: undefined; app: string; recording?: boolean };
type Ticket = JitsiTicket | HostedTicket;

function isJitsiTicket(ticket: Ticket): ticket is JitsiTicket {
  return ticket.provider === 'jitsi';
}
type JoinMode = 'listen' | 'audio' | 'video';
type LiveLesson = { ticket: Ticket; title: string; mode: JoinMode };
type Learner = { provider_user: string; name: string; blocked_at: number | null; provider_banned_at: number | null; connected: number };
const field = 'block w-full rounded-md border bg-background px-3 py-2';
function lessonIssue(problem: unknown, testRole: boolean) {
  if (problem instanceof ApiError && problem.status===401) {
    return testRole?'Your Test Role session expired. Choose Test role again to open a lesson.':'Your sign-in expired. Sign in again to open a lesson.';
  }
  return problem instanceof Error?problem.message:'The Classroom request could not be completed.';
}

const lessonControls = ['microphone', 'camera', 'participants-pane', 'raisehand', 'chat', 'whiteboard',
  'tileview', 'fullscreen', 'settings', 'hangup'];

function lessonUrl({ticket, mode}: LiveLesson) {
  const url = isJitsiTicket(ticket)
    ? new URL('/' + ticket.room, ticket.origin)
    : new URL('/' + ticket.app + '/' + ticket.room, 'https://8x8.vc');
  url.searchParams.set('jwt', ticket.token);
  url.hash = new URLSearchParams({
    'config.prejoinConfig.enabled': 'true',
    'config.disableInitialGUM': String(mode === 'listen'),
    'config.startWithAudioMuted': String(mode === 'listen'),
    'config.startWithVideoMuted': String(mode !== 'video'),
    'config.whiteboard.enabled': 'true',
    'config.toolbarButtons': JSON.stringify(ticket.moderator
      ? [...lessonControls.slice(0, 2), 'desktop', ...(!isJitsiTicket(ticket) && ticket.recording ? ['recording'] : []), ...lessonControls.slice(2)]
      : lessonControls),
  }).toString();
  return url.toString();
}

export default function ClassLearning() {
  const { user, currentSchoolId } = useAuth();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, api.getToken()]);
  return <DashboardLayout><LearningWorkspace key={scope} scope={scope} /></DashboardLayout>;
}

export function LearningWorkspace({scope,classCode,subjectCode,panel,canManage}: {
  scope: string; classCode?: string; subjectCode?: string; panel?: 'content'|'live'; canManage?: boolean;
}) {
  const begin = useRequestLease(scope);
  const { user } = useAuth();
  const terms=schoolTerminology(user?.school_type);
  const testRole=user?.school_test_role_active===true;
  const [media,setMedia]=useState<{scope:string;src:string;embed:boolean;title:string}>();
  useEffect(()=>()=>{if(media?.src.startsWith('blob:'))URL.revokeObjectURL(media.src);},[media]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selected, setSelected] = useState(classCode??'');
  const [resources, setResources] = useState<Resource[]>([]);
  const [resourceQuery, setResourceQuery] = useState('');
  const [resourceType, setResourceType] = useState<'all' | 'video' | 'pdf'>('all');
  const [rooms, setRooms] = useState<Room[]>();
  const [automaticRecording, setAutomaticRecording] = useState(false);
  const [lesson, setLesson] = useState<LiveLesson>();
  const ticket = lesson?.ticket;
  const [joinMode, setJoinMode] = useState<JoinMode>('listen');
  const [roomError, setRoomError] = useState('');
  const [refreshingRooms, setRefreshingRooms] = useState(false);
  const [roster, setRoster] = useState<Learner[]>([]);
  const [target, setTarget] = useState<Learner>();
  const [kind, setKind] = useState('video');
  const [testLessons, setTestLessons] = useState(false);
  const [drafts, setDrafts] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const library = useCallback(async (code: string, signal: AbortSignal) => {
    const { data } = await api.get<{ classes: SchoolClass[]; resources: Resource[]; drafts: boolean; test_lessons?: boolean }>(
      '/learning/library?' + new URLSearchParams({
        ...(code ? {class_code:code} : {}), ...(subjectCode ? {subject_code:subjectCode} : {}),
      }), {signal});
    if (!signal.aborted) {
      setClasses(data.classes);
      setResources(data.resources);
      setDrafts(data.drafts);
      setTestLessons(data.test_lessons === true);
      if (!code) setSelected(data.classes[0]?.class_code ?? '');
    }
  }, [subjectCode]);
  const loadRooms = useCallback(async (signal: AbortSignal) => {
    const {data} = await api.get<{ rooms: Room[]; automatic_recording?: boolean }>('/learning/classrooms', {signal});
    if (!signal.aborted) { setRooms(data.rooms); setAutomaticRecording(data.automatic_recording === true); setRoomError(''); }
  }, []);
  useEffect(() => {
    const lease = begin('library');
    setResources([]);
    void library(selected, lease.signal).catch(() => { if (lease.current()) setError('The class library could not be loaded.'); });
    return lease.cancel;
  }, [begin, library, selected]);
  const refreshRooms = useCallback(async (showProgress = true) => {
    const lease = begin('rooms');
    if (showProgress) setRefreshingRooms(true);
    try {
      await loadRooms(lease.signal);
    } catch (problem) {
      if (lease.current()) {
        setRooms(undefined);
        setRoomError(lessonIssue(problem,testRole));
      }
    } finally {
      if (lease.current()) setRefreshingRooms(false);
      lease.finish();
    }
  }, [begin, loadRooms,testRole]);
  useEffect(() => { if (panel!=='content') void refreshRooms(); }, [refreshRooms,panel]);
  const leave = useCallback((notice?: string) => {
    setLesson(undefined);
    setTarget(undefined);
    setRoster([]);
    if (notice) setMessage(notice);
    void refreshRooms(false);
  }, [refreshRooms]);

  useEffect(() => {
    if (!ticket?.joined_at) return;
    const controller = new AbortController();
    async function checkMeeting() {
      if (!ticket || controller.signal.aborted) return;
      try {
        const {data} = await api.get<{state: string}>(
          '/learning/classrooms/' + ticket.room + '/status?since=' + ticket.joined_at, {signal:controller.signal});
        if (controller.signal.aborted) return;
        if (data.state === 'ended') leave('The live lesson has ended.');
        if (data.state === 'left') leave('You left the live lesson.');
        if (data.state === 'removed') leave('The host removed you from the live lesson.');
      } catch (problem) {
        if (!controller.signal.aborted && problem instanceof ApiError && problem.status===401) {
          window.clearInterval(timer);
          setMessage(lessonIssue(problem,testRole));
        }
      }
    }
    const timer = window.setInterval((): void => { void checkMeeting(); }, 3000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [leave,ticket,testRole]);
  const roomsAvailable = rooms !== undefined;
  useEffect(() => {
    if (!roomsAvailable || ticket) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !refreshingRooms) void refreshRooms(false);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [refreshRooms, refreshingRooms, roomsAvailable, ticket]);
  useEffect(() => {
    if (!ticket?.moderator || isJitsiTicket(ticket)) return;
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
    finally { if (lease.current()) setBusy(false); lease.finish(); }
  }
  async function join(room: string, title: string, mode: JoinMode, signal: AbortSignal) {
    const {data} = await api.post<Ticket>('/learning/classrooms/' + room + '/join', {}, {signal});
    if (signal.aborted) return;
    const validMeeting = isJitsiTicket(data)
      ? /^acr-[a-f0-9]{32}$/.test(data.room) && /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(data.origin)
      : /^ac[xq]-[a-f0-9]{32}$/.test(data.room) && /^vpaas-magic-cookie-[a-f0-9]{32}$/.test(data.app);
    if (data.room !== room || !validMeeting
      || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(data.token)) throw Error('Invalid classroom ticket.');
    setRoster([]);
    setLesson({ticket:data, title, mode});
  }
  function addResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set('class_code', selected);
    if (subjectCode) body.set('subject_code', subjectCode);
    void action(async (signal): Promise<void> => {
      await api.post('/learning/library', body, {signal});
      await library(selected, signal);
      if (!signal.aborted) { form.reset(); setMessage('Resource added.'); }
    });
  }
  function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const title = String(body.get('title') ?? '').trim();
    void action(async signal => {
      const {data} = await api.post<{ room: string }>('/learning/classrooms',
        {class_code: selected, subject_code:subjectCode, title, minutes: Number(body.get('minutes'))}, {signal});
      if (signal.aborted) return;
      form.reset();
      try {
        await join(data.room, title, joinMode, signal);
      } catch {
        if (!signal.aborted) {
          await refreshRooms(false);
          throw Error('The lesson was started. Choose Join class to reconnect.');
        }
      }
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
  function watch(row:Resource) {
    const clip=youtubeClip(row.video_url);
    if (clip) {
      setMedia({scope:selected,src:'https://www.youtube-nocookie.com/embed/'+clip[1],embed:true,title:row.title});
      return;
    }
    if (row.file_name?.toLowerCase().endsWith('.mp4')) {
      void action(async signal=>{
        const blob=await fetchPrivateFile('/learning/library/'+row.resource_code+'/download','video/mp4',signal);
        if(!signal.aborted) setMedia({scope:selected,src:URL.createObjectURL(blob),embed:false,title:row.title});
      });
    }
  }
  const youtubeClip = (url?: string | null) => url?.match(/^https:\/\/(?:www\.youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})$/);
  const vimeoClip = (url?: string | null) => /^https:\/\/vimeo\.com\/[0-9]{1,16}$/.test(url??'');
  const manage = canManage ?? classes.find(row => row.class_code === selected)?.can_manage;
  const activeRooms = rooms?.filter(room => room.class_code === selected && (!subjectCode || room.subject_code===subjectCode) && room.ends_at * 1000 > Date.now()) ?? [];
  const normalizedQuery = resourceQuery.trim().toLowerCase();
  const visibleResources = resources.filter(resource =>
    resource.title.toLowerCase().includes(normalizedQuery)
    && (resourceType === 'all' || (resourceType === 'video' ? youtubeClip(resource.video_url) || vimeoClip(resource.video_url) || resource.file_name?.endsWith('.mp4') : resource.file_name?.endsWith('.pdf')))
  );
  return <div className={panel?"space-y-6":"mx-auto max-w-5xl space-y-6 p-4 sm:p-6"}>
    {!panel && <h1 className="text-3xl font-semibold">Classroom</h1>}
    {!classCode && <label className="block max-w-sm">{terms.classSingular}<select className={field} value={selected} disabled={busy || Boolean(ticket)} onChange={e => {setDraft(''); setMedia(undefined);setSelected(e.target.value);}}>
      <option value="" disabled>Choose a {terms.classSingular.toLowerCase()}</option>
      {classes.map(row => <option key={row.class_code} value={row.class_code}>{row.name}</option>)}
    </select></label>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {message && <p role="status">{message}</p>}
    {panel!=='content' && <section aria-labelledby="live-lessons-heading" className="space-y-4 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="live-lessons-heading" className="text-xl font-semibold">Live lessons</h2>
        {!lesson && <Button variant="outline" disabled={refreshingRooms || busy} onClick={() => void refreshRooms()}>
          {refreshingRooms ? 'Checking live lessons…' : 'Refresh classes'}
        </Button>}
      </div>
      {roomError && !lesson && <p role="status" className="text-sm text-muted-foreground">{roomError}</p>}
      {roomsAvailable && selected && !lesson && <>
        <label className="block max-w-sm">Microphone and camera when joining
          <select className={field} value={joinMode} disabled={busy} onChange={event => {
            const mode = event.target.value;
            if (mode === 'listen' || mode === 'audio' || mode === 'video') setJoinMode(mode);
          }}>
            <option value="listen">Microphone and camera off</option>
            <option value="audio">Microphone on, camera off</option>
            <option value="video">Microphone and camera on</option>
          </select>
        </label>
        {activeRooms.length > 0 ? <ul aria-label="Active live lessons" className="divide-y">
          {activeRooms.map(room => <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={room.room}>
            <div>
              <p className="font-medium">{room.title}</p>
              <p className="text-sm text-muted-foreground">
                Ends at {new Date(room.ends_at * 1000).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}
              </p>
            </div>
            {room.automatic_recording && <p className="text-sm text-muted-foreground">This test lesson is recorded.</p>}
            <Button variant="outline" disabled={busy} onClick={() => void action(signal => join(room.room, room.title, joinMode, signal))}>Join class</Button>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">
          No live lessons for this {terms.classSingular.toLowerCase()}.
        </p>}
        {manage && <form className="grid gap-3 border-t pt-4 sm:grid-cols-3" onSubmit={createRoom}>
          <label>Class title<input className={field} name="title" maxLength={120} required /></label>
          <label>Minutes<input className={field} name="minutes" type="number" min={5} max={120} defaultValue={45} required /></label>
          <Button className="self-end" disabled={busy}>Start live class</Button>
          {automaticRecording && <p className="text-sm text-muted-foreground sm:col-span-full">Recording starts when you enter the meeting. It appears in Content after the lesson ends and processing finishes.</p>}
        </form>}
      </>}
      {lesson && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">{lesson.title}</h3>
          <Button variant="outline" onClick={() => leave()}>Leave class</Button>
          {lesson.ticket.moderator && <Button variant="outline" disabled={busy} onClick={() => void action(async signal => {
            await api.post('/learning/classrooms/' + lesson.ticket.room + '/end', {}, {signal});
            if (!signal.aborted) leave('The live lesson has ended.');
          })}>End lesson for everyone</Button>}
        </div>
        <p className="text-sm text-muted-foreground">
          Check your devices on the meeting screen. Allow microphone and camera access when you want to use them.
          If the join screen expires, leave and join again.
        </p>
        {isJitsiTicket(lesson.ticket) && <p className="text-sm text-muted-foreground">This test lesson is recorded. The published recording is available to enrolled learners under Content.</p>}
        {!isJitsiTicket(lesson.ticket) && lesson.ticket.recording && <p className="text-sm text-muted-foreground">Tell participants before recording. Download the recording from the meeting, then publish it under Content.</p>}
        {lesson.ticket.moderator && <p className="text-sm text-muted-foreground">
          Use Share your screen to present a tab or window. Open Show Whiteboard from More actions to draw with the class.
        </p>}
        <iframe className="w-full rounded-md bg-black" style={{height: '65vh', minHeight: '20rem'}} title="Jitsi live classroom"
          src={lessonUrl(lesson)}
          allow={lesson.ticket.moderator
            ? 'camera; microphone; display-capture; fullscreen; autoplay'
            : "camera; microphone; display-capture 'none'; fullscreen; autoplay"}
          referrerPolicy="no-referrer" allowFullScreen />
        {lesson.ticket.moderator && !isJitsiTicket(lesson.ticket) && <section><h3 className="font-semibold">Learners in this session</h3>
          {!roster.length && <p>Waiting for learners to join.</p>}
          <ul className="space-y-2">{roster.map(learner => <li key={learner.provider_user} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
            <span>{learner.name} ({learner.blocked_at ? (learner.provider_banned_at ? 'Blocked' : 'Provider block pending') : (learner.connected ? 'Connected' : 'Disconnected')})</span>
            {(!learner.provider_banned_at || Boolean(learner.connected)) && <Button variant="destructive" size="sm" disabled={busy} onClick={() => setTarget(learner)}>
              {learner.blocked_at ? 'Retry removal' : 'Remove and block re-entry'}</Button>}
          </li>)}</ul>
        </section>}
      </>}
    </section>}
    {panel!=='live' && !testLessons && <section className="space-y-4 rounded-lg border bg-card p-5"><h2 className="text-xl font-semibold">Video and document library</h2>
      {selected && !resources.length && <p>No resources have been added for this {terms.classSingular.toLowerCase()}.</p>}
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
        {(youtubeClip(row.video_url) || row.file_name?.endsWith('.mp4')) &&
          <Button variant="outline" size="sm" disabled={busy} onClick={()=>watch(row)}>Play video</Button>}
        {row.video_url?.startsWith('https://') && !youtubeClip(row.video_url) &&
          <a className="underline" href={row.video_url} target="_blank" rel="noopener noreferrer">
            {vimeoClip(row.video_url)?'Watch on Vimeo':'Open external resource'}
          </a>}
        {row.file_name?.endsWith('.pdf') && <Button size="sm" variant="outline" disabled={busy} onClick={() => void action(signal =>
          downloadLearningPdf('/learning/library/' + row.resource_code + '/download', row.file_name!, signal))}>Download PDF</Button>}
      </li>)}</ul>
      {media?.scope===selected&&<div className="space-y-2 rounded-lg border p-3">
        <div className="flex justify-between"><p className="font-medium">{media.title}</p><Button type="button" variant="outline" size="sm" onClick={()=>setMedia(undefined)}>Close video</Button></div>
        {media.embed?<iframe className="aspect-video w-full" src={media.src} title={media.title}
          sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>
          :<video className="max-h-[55vh] w-full" controls src={media.src} aria-label={media.title}/>}
      </div>}
      {manage && <form onSubmit={addResource} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
        <label>Title<input className={field} name="title" maxLength={120} required /></label>
        <label>Resource type<select className={field} value={kind} onChange={e => setKind(e.target.value)}>
          <option value="video">Video link</option><option value="web-link">Web resource link</option><option value="upload-video">Upload an MP4</option><option value="pdf">PDF notes or textbook</option></select></label>
        {kind === 'video' ? <label>YouTube or Vimeo URL<input className={field} name="video_url" type="url" required /></label>
          : kind==='web-link'?<label>HTTPS resource URL<input className={field} name="resource_url" type="url" maxLength={500} required /></label>
          : kind==='upload-video'?<label>MP4 video (up to 5 MB)<input className={field} name="video_file" type="file" accept="video/mp4,.mp4" required /></label>
          : <label>PDF document<input className={field} name="document" type="file" accept="application/pdf" required /></label>}
        <Button className="self-end" disabled={busy}>Add to library</Button>
      </form>}
    </section>}
    {!panel && !testLessons && selected && canOpen(user,'/dashboard/assignments') && <section className="space-y-2 rounded-lg border bg-card p-5">
      <h2 className="text-xl font-semibold">Online assignments</h2>
      <p className="text-sm text-muted-foreground">Open assignments to {manage?'publish tasks, add rubrics and mark submissions.':'open published work and submit your answers.'}</p>
      <Button variant="outline" asChild><Link to={'/dashboard/assignments?'+new URLSearchParams({class_code:selected}).toString()}>Open assignments</Link></Button>
    </section>}
    {!panel && drafts && manage && <section className="space-y-4 rounded-lg border bg-card p-5">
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
    <AlertDialog open={Boolean(target)} onOpenChange={open => { if (!open) setTarget(undefined); }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove {target?.name}?</AlertDialogTitle>
        <AlertDialogDescription>This learner will be blocked from rejoining this live class.</AlertDialogDescription>
      </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={remove}>Remove and block re-entry</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
