import {Face} from './CampusPictures'
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { downloadLearningPdf, fetchPrivateFile } from '@/lib/api';
import { acceptsSchoolPdf } from '@/lib/schoolPdf';
import { PrivatePdfDialog, type PrivatePdf } from '@/components/core/PrivatePdfDialog';
import { schoolDateLabel } from '@/lib/schoolNotices';

type Audience = 'school' | 'grade' | 'group' | 'role' | 'people' | 'class' | 'module';
type Saved = {id:number;kind:'draft'|'template';title:string;details:string;updated:string};
type Reply = { from_recipient: number; body: string; sent_at: string };
type Announcement = {
  mine: boolean;
  reply_mode: 'confirm' | 'quick' | 'none' | 'open';
  reply_options: string[];
  reply_by: string | null;
  choice: string | null;
  thread: Reply[];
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
  choices?: Record<string,{id:string|number;name:string}[]>;
  saved?: Saved[];
  can_publish: boolean;
  grades?: string[];
  groups?: { id: number | string; name: string }[];
  notices: Announcement[];
};

type Report = {
  summary?:{counts:Record<string,number>;waiting:number|null;faces?:number[]} | null;
  recipients: { user_id?: number; choice?: string; thread?: Reply[]; first_name: string; last_name: string; acknowledged_at: string }[];
  has_more: boolean;
};

const field = 'block w-full rounded-md border bg-background p-2';
const endpoint = '/school-announcements';
const closed = (notice: Announcement) => !!notice.reply_by && Date.parse(notice.reply_by.replace(' ', 'T') + 'Z') <= Date.now();
const newCode = () => crypto.randomUUID().replace(/-/g, '');
const dateTimeLabel = (utc: string) =>
  new Date(utc.replace(' ', 'T') + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function SchoolAnnouncements({ scope,focus='',compose='' }: { scope: string;focus?:string;compose?:string }) {
  const begin = useRequestLease(scope);
  const [pdf, setPdf] = useState<PrivatePdf>();
  useEffect(()=>{setPdf(undefined);},[scope]);
  const [section,show] = useState(compose?'Compose':'Inbox');
  const [text,write] = useState({title:'',details:''});
  const [target,choose] = useState<string[]>([]);
  const [count,preview] = useState<number>();
  const [faces,setFaces]=useState<number[]>([])
  const [preset,setPreset]=useState(compose==='quick'?1:0)
  const [mode, setMode] = useState(compose||'confirm');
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
      const { data } = await api.get<Feed>(endpoint+(focus?'?focus='+encodeURIComponent(focus):''), { signal: lease.signal });
      if (lease.current()) setFeed(data);
    } catch {
      if (lease.current()) setError('Could not load announcements. Try refreshing.');
    } finally {
      lease.finish();
    }
  }, [begin,focus]);

  useEffect(() => { void refresh(); }, [refresh]);

  const selected=target[0];
  const selection=JSON.stringify({audience,...(audience==='grade'?{grade:selected}:audience==='group'?{group_id:Number(selected)}:
    audience==='school'?{}:{target:audience==='people'?target:selected})});
  useEffect(()=>{
    preview(undefined);
    if(!audience || (audience!=='school' && !selected))return;
    const lease=begin('preview');
    void api.post<{count:number;faces?:number[]}>(endpoint+'/tools',{action:'preview',...JSON.parse(selection)},{signal:lease.signal})
      .then(result=>{if(lease.current()){preview(result.data.count);setFaces(result.data.faces??[])}})
      .catch(()=>{if(lease.current())setError('Could not verify the audience. Select it again.');});
    return ()=>lease.finish();
  },[begin,audience,selection,selected]);

  async function tool(body:object){
    const lease=begin('tools');
    setBusy(true);setError('');setMessage('');
    try {
      const result=await api.post<{count?:number}>(endpoint+'/tools',body,{signal:lease.signal});
      if(lease.current()){
        setMessage(result.data.count===undefined?'Saved list updated.':'In-app reminders sent · '+result.data.count);
        await refresh();
      }
    } catch(e){if(lease.current())setError(e instanceof Error?e.message:'Action unavailable');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !audience || !count) return;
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
      if (attachment instanceof File && attachment.name && !acceptsSchoolPdf(attachment)) {
        throw new Error('Choose a PDF no larger than 2 MB.');
      }
      const content = {
        ...JSON.parse(selection),
        reply_mode: mode,
        reply_options: mode === 'quick' ? String(fields.get('choices')).trim().split(/\r?\n/) : [],
        reply_by: fields.get('deadline') ? new Date(String(fields.get('deadline'))).toISOString().replace('.000Z','Z') : null,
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
      form.reset();write({title:'',details:''});choose([]);show('Inbox');
      setMode('confirm');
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

  async function interact(notice: Announcement, action: 'attachment' | 'acknowledge' | 'view', payload: { answer?: string; recipient_id?: number } = {}, form?: HTMLFormElement) {
    if (interaction || (!notice.can_interact && !payload.recipient_id)) return;
    const lease = begin('interact');
    const path = endpoint + '/' + notice.notice_code + '/' + (action==='view'?'attachment':action);
    setError('');
    setInteraction(notice.notice_code);
    try {
      if (action==='view' && notice.file_name) {
        const file=await fetchPrivateFile(path,'application/pdf',lease.signal);
        if(lease.current())setPdf({file,title:notice.file_name});
      } else if (action === 'attachment' && notice.file_name) {
        await downloadLearningPdf(path, notice.file_name, lease.signal);
      } else if (action === 'acknowledge') {
        await api.post(path, payload, { signal: lease.signal });
        if (lease.current()) form?.reset();
        if (lease.current() && payload.recipient_id) await loadReport(notice.notice_code, report?.page);
        if (lease.current()) await refresh();
      }
    } catch (problem) {
      if (lease.current()) setError(problem instanceof Error ? problem.message : 'Could not complete the request.');
    } finally {
      if (lease.current()) setInteraction(undefined);
      lease.finish();
    }
  }

  function conversation(notice: Announcement, messages: Reply[], recipient?: number) {
    return <div className="w-full space-y-2">
      {messages.map((item, i) => <p key={i} className="whitespace-pre-wrap break-words rounded border p-2">
        <strong>{Number(item.from_recipient) ? 'Recipient' : 'Publisher'}</strong> · {dateTimeLabel(item.sent_at)}<br/>{item.body}
      </p>)}
      {closed(notice) ? <span>Replies closed</span> : <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        void interact(notice, 'acknowledge', {answer: String(new FormData(form).get('answer')), recipient_id: recipient}, form);
      }}>
        <label className="grow">Private reply<textarea name="answer" className={field} required maxLength={2000}/></label>
        <Button disabled={!!interaction}>Send privately</Button>
      </form>}
    </div>;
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
    <PrivatePdfDialog value={pdf} close={()=>setPdf(undefined)}/>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="school-announcements-title" className="text-xl font-semibold">Announcements</h2>
      <Button type="button" variant="outline" onClick={() => { setError(''); void refresh(); if (report) void loadReport(report.code, report.page); }}>Refresh announcements</Button>
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!feed && !error && <p role="status">Loading announcements...</p>}
    {!focus && feed?.choices && <nav className="flex flex-wrap gap-2" aria-label="Announcement folders">
      {['Inbox','Compose','Sent','Drafts','Templates'].map(name=><Button key={name} variant={section===name?'default':'outline'}
        onClick={()=>show(name)}>{name}</Button>)}
    </nav>}
    {feed?.saved && ['Drafts','Templates'].includes(section) && <div className="space-y-2">
      <p>Saved message text is private to you. Select the audience and delivery options when composing.</p>
      {feed.saved.filter(s=>s.kind===(section==='Drafts'?'draft':'template')).map(s=><div key={s.id} className="flex flex-wrap gap-2 rounded border p-3">
        <span className="grow">{s.title} · {dateTimeLabel(s.updated)}</span>
        <Button onClick={()=>{write({title:s.title,details:s.details});show('Compose');}}>Use text</Button>
        <Button variant="outline" disabled={busy} onClick={()=>void tool({action:'remove',id:s.id})}>Remove</Button>
      </div>)}
    </div>}
    {!focus && feed?.choices && <form hidden={!['Inbox','Compose'].includes(section)} onSubmit={publish} className={['Inbox','Compose'].includes(section)?'grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2':'hidden'}>
      <h3 className="text-lg font-semibold sm:col-span-2">Publish an announcement</h3>
      <label htmlFor="announcement-audience">Audience
        <select id="announcement-audience" required value={audience} className={field} onChange={event => {
          const selection = event.target.value;
          setAudience(selection as Audience);choose([]);preview(undefined);
        }}>
          <option value="" disabled>Select an audience</option>
          {feed.can_publish && <><option value="school">Whole school</option><option value="grade">Grade</option><option value="group">Contact group</option>
            <option value="role">Role</option><option value="people">Named people</option></>}
          <option value="class">Class</option><option value="module">Subject</option>
        </select>
      </label>
      {audience && feed.choices[audience] && <label>Choose recipients
        <select multiple={audience==='people'} className={field} value={audience==='people'?target:selected??''} required
          onChange={e=>{preview(undefined);choose(Array.from(e.target.selectedOptions,o=>o.value));}}>
          {audience!=='people' && <option value="" disabled>Select one</option>}
          {feed.choices[audience].map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>}
      {audience === 'grade' && <label htmlFor="announcement-grade">Grade
        <select id="announcement-grade" name="grade" onChange={e=>{preview(undefined);choose([e.target.value]);}} className={field} required defaultValue="">
          <option value="" disabled>Choose a grade</option>
          {feed.grades?.map(grade => <option key={grade}>{grade}</option>)}
        </select>
      </label>}
      {audience === 'group' && <label htmlFor="announcement-group">Contact group
        <select id="announcement-group" name="group_id" onChange={e=>{preview(undefined);choose([e.target.value]);}} className={field} required defaultValue="">
          <option value="" disabled>Choose a group</option>
          {feed.groups?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>}
      <label className="sm:col-span-2">Title<input name="title" value={text.title} onChange={e=>write({...text,title:e.target.value})} className={field} maxLength={120} required /></label>
      <label className="sm:col-span-2">Message<textarea name="details" value={text.details} onChange={e=>write({...text,details:e.target.value})} className={field} rows={4} maxLength={4000} required /></label>
      <label>Replies<select value={mode} className={field} onChange={event => setMode(event.target.value)}>
        <option value="confirm">Confirm reading</option><option value="none">No replies</option>
        <option value="quick">Quick answers</option><option value="open">Private conversation</option>
      </select></label>
      {mode === 'quick' && <label>Enter 2–5 choices, one per line<textarea key={preset} defaultValue={preset?'Yes\nNo':''} name="choices" required className={field}/></label>}
      {mode !== 'none' && <label>Reply by (local time)<input name="deadline" type="datetime-local" className={field}/></label>}
      <label>Publish later (local time)<input name="scheduled_at" type="datetime-local" className={field} /></label>
      <label>PDF attachment (up to 2 MB)<input name="document" type="file" accept=".pdf,application/pdf" className={field} /></label>
      {audience && <p className="text-sm text-muted-foreground sm:col-span-2">
        {audience === 'school' ? 'Visible in Academixy to members of this school.' :
          audience === 'grade' ? 'Visible to learners in this grade and their linked guardians.' :
            audience==='group'?'Visible to linked members and guardians.':'Visible to selected school accounts.'}
        {count!==undefined && <span className="flex flex-wrap items-center gap-1 [&_img]:w-8">{faces.map((id,i)=><Face key={i} id={id}/>)}<strong>{count} recipients</strong></span>}
      </p>}
      <div className="flex flex-wrap gap-2">{(['draft','template'] as const).map(kind=><Button type="button" key={kind} variant="outline"
        disabled={busy||!text.title.trim()} onClick={()=>void tool({action:'save',kind,...text})}>Save text as {kind}</Button>)}</div>
      <Button disabled={busy || !audience || !count} className="justify-self-start">Publish announcement</Button>
      {busy&&<div role="status">Checking the announcement…<progress className="block w-full"/></div>}
    </form>}
    {feed?.notices.length === 0 && <p>No announcements for your account yet.</p>}
    {feed?.notices.filter(n=>section==='Inbox'||(section==='Sent'&&n.mine)).map(notice => <article key={notice.notice_code} className="space-y-2 rounded-lg border bg-card p-4">
      <h3 className="break-words text-lg font-semibold">{notice.title}</h3>
      <p className="break-words text-sm text-muted-foreground">{feed.can_publish && <>{notice.audience_label} · </>}
        {notice.scheduled_at ? (notice.released ? 'Published ' : 'Scheduled for ') + dateTimeLabel(notice.scheduled_at)
          : schoolDateLabel(notice.published_at.slice(0, 10))}</p>
      <p className="whitespace-pre-wrap break-words">{notice.details}</p>
      {notice.reply_by && <p>Reply by {dateTimeLabel(notice.reply_by)}</p>}
      {(feed.can_publish || notice.mine) && notice.reply_mode !== 'none' && notice.released && <>
        {notice.mine && !closed(notice) && <Button variant="outline" disabled={busy} onClick={()=>void tool({action:'remind',notice_code:notice.notice_code})}>Remind the rest</Button>}
        <p className="text-sm">Acknowledged by {notice.acknowledgement_count} {notice.acknowledgement_count === 1 ? 'recipient' : 'recipients'}</p>
        {(!!notice.acknowledgement_count||notice.reply_mode==='quick'&&notice.mine) && <Button type="button" variant="outline"
          onClick={() => void loadReport(notice.notice_code)}>View acknowledgements</Button>}
        {report?.code === notice.notice_code && <section className="space-y-2" aria-label="Acknowledgement report">
          {report.data.summary&&<AnswerRing options={notice.reply_options} summary={report.data.summary}/>}
          <ul className="list-disc pl-5 text-sm">
            {report.data.recipients.map((recipient, index) => <li key={index}>
              {recipient.first_name} {recipient.last_name} · {dateTimeLabel(recipient.acknowledged_at)}
              {recipient.choice && <strong> · {recipient.choice}</strong>}
              {recipient.thread && conversation(notice, recipient.thread, Number(recipient.user_id))}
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
        {notice.file_name && <Button type="button" variant="outline" disabled={!!interaction} onClick={()=>void interact(notice,'view')}>View attachment</Button>}
        {notice.file_name && <Button type="button" variant="outline" disabled={!!interaction}
          onClick={() => void interact(notice, 'attachment')}>Download attachment</Button>}
        {notice.reply_mode === 'none' ? <span>Replies off</span>
          : notice.reply_mode === 'open' ? conversation(notice, notice.thread)
          : notice.choice ? <strong>Your answer · {notice.choice}</strong>
          : closed(notice) && !notice.acknowledged_at ? <span>Replies closed</span>
          : notice.reply_mode === 'quick' ? notice.reply_options.map(answer => <Button type="button" variant="outline"
              key={answer} disabled={!!interaction} onClick={() => void interact(notice, 'acknowledge', {answer})}>{answer}</Button>)
          : notice.acknowledged_at
          ? <span className="text-sm">Acknowledged {dateTimeLabel(notice.acknowledged_at)}</span>
          : <Button type="button" variant="outline" disabled={!!interaction}
            onClick={() => void interact(notice, 'acknowledge')} aria-label="Acknowledge">I have read this</Button>}
      </div>}
    </article>)}
  </section>;
}


function AnswerRing({options,summary}:{options:string[],summary:NonNullable<Report['summary']>}){
  const colors=['#0e956a','#da506a','#8066bd','#d8832e','#4277bd','#94a3b8']
  const items=options.map((label,i)=>({label,count:Number(summary.counts[label]??0),color:colors[i]}))
  if(summary.waiting!==null)items.push({label:'Waiting',count:summary.waiting,color:colors[5]})
  const total=items.reduce((n,item)=>n+item.count,0)
  let end=0
  const stops=items.map(item=>{
    const start=end
    end+=item.count*100/(total||1)
    return item.color+' '+start+'% '+end+'%'
  })
  return <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-muted p-4">
    <div aria-hidden className="grid h-24 w-24 place-items-center rounded-full" style={{background:total?'conic-gradient('+stops.join(',')+')':'#ddd'}}>
      <strong className="grid h-16 w-16 place-items-center rounded-full bg-card">{total}</strong></div>
    <div><div aria-label="Waiting" className="flex flex-wrap [&_img]:w-8">{summary.faces?.map((id,i)=><Face id={id} key={i}/>)}</div>{items.map(({label,count,color},i)=><p key={i}><span className="mr-2 inline-block h-3 w-3 rounded-full" style={{background:color}}/>{label} <strong>{count}</strong></p>)}</div>
  </div>
}
