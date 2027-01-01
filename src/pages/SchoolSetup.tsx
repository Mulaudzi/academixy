import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, ArrowRight, UserPlus } from 'lucide-react';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, card, field, grid } from '@/components/operations/SchoolPanel';
import { Button } from '@/components/ui/button';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useAuth } from '@/contexts/AuthContext';

type Sender={local_part:string;address:string;signature:string;revision:string};
type Extra={code:string;name:string;type:string;permissions:string[]};
type Setup={sender?:Sender|null;sender_status?:string;school:string;ready:boolean;steps:{label:string;detail:string;done:boolean;path:string;optional:boolean}[]};
type Members={extras:Extra[];titles:string[];roles:string[];owner:boolean;staff:{id:number;name:string}[];pending:{request_key:string;email:string;confirmation_name:string;role_name:string;appointment_title:string|null;appointment_unit:string|null;expires_at:string}[]};
type Appointment={title:string;unit:string;supervisor:number|null;manager:string|null;defaults:string[];review:string|null};
type Preview={extras:Extra[];roles_review:string|null;extension:boolean;email:string;role:string;appointment:Appointment;choices:{id:number;first_name:string;last_name:string}[]};
const roles:Record<string,string>={
  teacher:'Teacher · assigned classes, resources and marking',
  staff:'Staff · own tasks and authorised services',
  driver:'Driver · own routes and trips',
  admin:'Administrator · school administration and academic records',
  parent:'Guardian · linked children only',
  student:'Learner · own studies',
};

function Checklist(){
  const {user}=useAuth();
  const {data,feedback,load,busy,save}=useSchoolData<Setup>('setup');
  if(!data) return feedback;
  const required=data.steps.filter(s=>!s.optional);
  const done=required.filter(s=>s.done).length;
  return <>{feedback}<section className={card}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{data.school}</h2><Button variant="outline" onClick={()=>void load()}>Check progress</Button></div>
    <p>{data.ready?'Ready for teaching':done+' of '+required.length+' essentials complete'}</p>
    <progress className="h-2 w-full accent-primary" value={done} max={required.length} aria-label="School setup progress"/>
    <div className="flex flex-wrap gap-2">{canOpen(user,'/dashboard/create-user')&&<Button asChild><Link to="/dashboard/create-user"><UserPlus className="mr-2 h-4 w-4"/>Create user</Link></Button>}
    {canOpen(user,'/dashboard/people-import')&&<Button variant="outline" asChild><Link to="/dashboard/people-import">Import school data</Link></Button>}</div>
  </section><ol className="divide-y rounded-2xl border bg-card">{data.steps.map((step,index)=>{
    const href='/dashboard'+step.path;
    const permitted=canOpen(user,href)
      && (!step.path.startsWith('/settings?tab=school') || (canAct(user,'settings:school') && canAct(user,'settings:write') && (!step.path.includes('focus=calendar') || ['admin','owner'].includes(user?.role??''))))
      && (step.path!=='/settings?tab=approvals' || user?.school_governance_owner);
    return <li key={step.label} className="flex flex-wrap items-center gap-3 p-4">
      {step.done?<CheckCircle2 className="text-primary" aria-label="Done"/>:<Circle className="text-muted-foreground" aria-label="Outstanding"/>}
      <div className="min-w-48 flex-1"><strong>{index+1}. {step.label}</strong>{step.optional&&' · Optional'}<p className="text-sm text-muted-foreground">{step.detail}</p></div>
      {permitted?<Button asChild variant={step.done?'ghost':'outline'}><Link to={href}>{step.done?'Review':'Open'}<ArrowRight className="ml-2 h-4 w-4"/></Link></Button>:<span className="text-sm">Ask the school owner</span>}
    </li>;
  })}</ol>
  {data.sender_status&&<form key={data.sender?.revision??data.school} className={card+' space-y-3'} onSubmit={e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    void save('sender',{local_part:f.get('local_part'),signature:f.get('signature'),revision:data.sender?.revision??''},'School sender saved. Delivery remains off.','put');
  }}>
    <h2 className="text-xl font-semibold">School email sender</h2>
    <p>Choose one school address for messages to school members. This is a sending identity only. It has no inbox or login.</p>
    <label className="block">School address<span className="flex items-center flex-wrap gap-1">
      <input className={field+' max-w-xs'} name="local_part" readOnly={!!data.sender} required maxLength={48} minLength={3}
        defaultValue={data.sender?.local_part??data.school.toLowerCase().replace(/[^a-z0-9]+/g,'.').slice(0,48).replace(/^\.|\.$/g,'')}/>@academixy.com</span></label>
    <label className="block">Default email signature<textarea className={field} name="signature" maxLength={600} rows={3} defaultValue={data.sender?.signature??data.school}/></label>
    {data.sender?<p>{data.ready?'Setup complete. Waiting for email service integration.':'Reserved. Complete the required steps above first.'} Sending is off.</p>:
      <label className="block"><input type="checkbox" required/> I have checked the spelling. The address will be locked after reservation.</label>}
    <Button disabled={busy}>{data.sender?'Save signature':'Reserve address'}</Button>
  </form>}</>;
}

type Membership={id:number;name:string;code:string;role:string;level:string;revision:string;paused:boolean;needs_record:boolean;can_resume:boolean;can_link:boolean};
function SchoolAccess({refreshInvitations}:{refreshInvitations:()=>Promise<void>}){
  const [term,setTerm]=useState('');
  const [search,setSearch]=useState('');
  const [review,setReview]=useState<Membership>();
  const [profile,setProfile]=useState<{id:number;revision:string;review:string;email:string;choices:Preview['choices']}>();
  const {data,feedback,busy,load,save}=useSchoolData<{people:Membership[];more:boolean}>('memberships?search='+encodeURIComponent(search));
  return <section className={card} id="memberships">
    <h2 className="text-lg font-semibold">School access</h2>
    <p className="text-sm text-muted-foreground">Manage existing members of this school. Owners and independently disabled accounts are protected. Use Organisation & access to change positions or reporting lines.</p>
    <form className="flex gap-2" onSubmit={event=>{
      event.preventDefault();setReview(undefined);setProfile(undefined);
      if(search===term.trim())void load();else setSearch(term.trim());
    }}>
      <input type="search" className={field} placeholder="Name or user code" aria-label="Find a school member" maxLength={100} value={term} onChange={e=>setTerm(e.target.value)}/>
      <Button variant="outline" disabled={busy}>Find member</Button>
    </form>
    {feedback}
    {data?.more&&<p>Showing the first 50 members. Search to narrow the list.</p>}
    {data&&!data.people.length&&<p>No matching school members.</p>}
    {data?.people.map(person=><article key={person.id} className="space-y-3 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-medium">{person.name}</h3>
          <p className="text-sm text-muted-foreground">{person.role} · {person.code} · {person.paused?'School access paused':person.level+' access'}</p></div>
        {person.can_link&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>{
          setReview(undefined);setProfile(undefined);
          void save('memberships/review',{person:person.id,revision:person.revision},'Check the record and membership together.','post',
            response=>setProfile({...response as Omit<NonNullable<typeof profile>,'id'|'revision'>,id:person.id,revision:person.revision}));
        }}>Link school record</Button>}
        {person.can_resume?<Button variant="outline" size="sm" disabled={busy} onClick={()=>{setReview(person);setProfile(undefined);}}>
          {person.paused?'Resume access':'Pause access'}
        </Button>:<p className="text-sm">{person.needs_record?'Restore the linked directory record before reviewing access.':'The underlying membership changed. Review the original appointment before resuming.'}</p>}
      </div>
      {profile?.id===person.id&&profile.revision===person.revision&&<form className="space-y-3 rounded-lg bg-muted p-4" onSubmit={event=>{
        event.preventDefault();
        void save('memberships/profile',{person:person.id,revision:person.revision,review:profile.review,
          record:Number(new FormData(event.currentTarget).get('record')),reviewed:true},'School record linked.','put',()=>setProfile(undefined));
      }}>
        <p className="break-words text-sm">Verified member · {person.name} · {profile.email}</p>
        {profile.choices.length?<><label>Choose the {person.role} record<select className={field} required name="record" defaultValue="">
          <option value="">Select a record</option>
          {profile.choices.map(row=><option key={row.id} value={row.id}>{row.first_name} {row.last_name} · #{row.id}</option>)}
        </select></label>
        <label className="flex gap-2 text-sm"><input type="checkbox" required/>I verified the person and the access this link gives them.</label>
        <Button disabled={busy}>Confirm link</Button></>:<p>No unlinked, active {person.role} record has this verified email address. Check the People directory.</p>}
        <Button variant="ghost" type="button" onClick={()=>setProfile(undefined)}>Close</Button>
      </form>}
      {review?.id===person.id&&review.revision===person.revision&&<div className="space-y-2 rounded-xl bg-muted p-4">
        <p>{person.paused?'Restore '+person.name+'’s existing role and appointment in this school? They will need a fresh sign-in. Check any additional permissions separately.':
          'Pause '+person.name+'’s access to this school? This ends their school sessions, cancels pending invitations they issued and removes individual grants and delegation rights. Their other schools, records and existing restrictions stay in place.'}</p>
        <div className="flex gap-2 flex-wrap"><Button disabled={busy} onClick={()=>void save('memberships',{
          person:person.id,revision:person.revision,pause:!person.paused,reviewed:true,
        },person.paused?'School access resumed.':'School access paused.','put',()=>{setReview(undefined);void refreshInvitations();})}>
          {person.paused?'Confirm resumption':'Confirm pause'}
        </Button><Button variant="outline" disabled={busy} onClick={()=>setReview(undefined)}>Cancel</Button></div>
      </div>}
    </article>)}
  </section>;
}

function Create(){
  const {data,feedback,busy,save,load}=useSchoolData<Members>('members');
  const [preview,setPreview]=useState<Preview>();
  const [role,setRole]=useState('teacher');
  const [extra,setExtra]=useState<string[]>([]);
  const [title,setTitle]=useState('');
  const [unit,setUnit]=useState('');
  const [supervisor,setSupervisor]=useState('');
  function resetPosition(){
    setTitle('');setUnit('');setSupervisor('');
  }
  const [name,setName]=useState('');
  const [email,setEmail]=useState('');
  const [result,setResult]=useState<{fragment:string;request_key:string;delivery:'submitted'|'held'|'unconfirmed'}>();
  const [cancel,setCancel]=useState('');
  const [copy,setCopy]=useState('');
  if(!data) return feedback;
  const url=result?window.location.origin+'/join-school#'+result.fragment:'';
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    if(!preview) {
      void save('members/review',{extra_roles:extra,email,role,title,unit,supervisor:Number(supervisor)||null},'Check the details below.','post',p=>setPreview(p as Preview));
    } else {
      void save('members/invite',{extra_roles:preview.extras.map(r=>r.code),roles_review:preview.roles_review,name,email:preview.email,role:preview.role,record:Number(form.get('record'))||null,
        title:preview.appointment.title,unit:preview.appointment.unit,supervisor:preview.appointment.supervisor,
        appointment_review:preview.appointment.review,reviewed:true},'Invitation created.','post',p=>{
          setResult(p as typeof result);setExtra([]);setPreview(undefined);setEmail('');setName('');setCopy('');resetPosition();
        });
    }
  }
  return <>{feedback}<div className={grid}>
    <section className={card}>
      {result?<><h2 className="font-semibold">Private invitation</h2>
        <p>{result.delivery==='submitted'?'Invitation submitted by email.':result.delivery==='unconfirmed'?'Email delivery could not be confirmed.':'Email delivery is on hold.'} You can share this link privately with the person you invited. It works once, expires in two days and requires their verified IEOSUIA account. You cannot retrieve it again after closing this screen.</p>
        <input aria-label="Invitation link" readOnly value={url} onFocus={e=>e.target.select()} className={field}/>
        <div className="flex flex-wrap gap-2"><Button onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopy('Copied');}catch{setCopy('Select the link and copy it manually.');}}}>Copy link</Button>
          <Button variant="outline" onClick={()=>setResult(undefined)}>Done</Button></div><p role="status">{copy}</p></>:
      <form className="space-y-4" onSubmit={submit}><h2 className="text-lg font-semibold">{preview?'Review school access':'Who is joining?'}</h2>
        <fieldset className="grid gap-3" disabled={!!preview||busy}>
          <label>Full name<input className={field} value={name} required maxLength={120} onChange={e=>setName(e.target.value)}/></label>
          <label>IEOSUIA email<input className={field} value={email} type="email" required maxLength={254} onChange={e=>setEmail(e.target.value)}/></label>
          <label>Account type<select className={field} value={role} onChange={e=>{setRole(e.target.value);setExtra([]);resetPosition();}}>{data.roles.map(r=><option key={r} value={r}>{roles[r]}</option>)}</select></label>
          <p className="text-sm">One verified IEOSUIA login can hold multiple school roles of the same account type. To add roles to an existing member, keep their current type and leave the initial position blank.</p>
          {!!data.extras?.some(r=>r.type===role)&&<fieldset className="space-y-2"><legend>Additional school roles</legend>
            {data.extras.filter(r=>r.type===role).map(r=><label className="block" key={r.code}>
              <input type="checkbox" checked={extra.includes(r.code)} onChange={e=>setExtra(e.target.checked?[...extra,r.code]:extra.filter(c=>c!==r.code))}/> {r.name}
              <small className="block break-words">{r.permissions.join(', ')}</small>
            </label>)}</fieldset>}
          {data.owner&&!['parent','student'].includes(role)&&<>
            <label>Initial position<select className={field} value={title} onChange={e=>{
              if(!e.target.value) resetPosition();else setTitle(e.target.value);
            }}><option value="">Assign after joining</option>
              {data.titles.map(t=><option key={t}>{t}</option>)}
            </select></label>
            {title&&<>
              <label>Department or grade<input className={field} value={unit} maxLength={100} placeholder="For example, Grade 6" onChange={e=>setUnit(e.target.value)}/></label>
              <label>Direct supervisor<select className={field} value={supervisor} onChange={e=>setSupervisor(e.target.value)}>
                <option value="">Assign later</option>{data.staff.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <p className="text-sm text-muted-foreground">Choose the person they report to, even if your school skips a level. You can add further positions under Organisation &amp; access.</p>
            </>}
          </>}
        </fieldset>
        {preview&&<><p>{name} · {preview.email}</p><p>{roles[preview.role]}</p>
          {preview.extension&&<strong>Add roles to this existing account</strong>}
          {preview.extras.map(r=><p key={r.code}>{r.name} · {r.permissions.join(', ')}</p>)}
          {preview.choices.length>0?<label>Existing record<select className={field} name="record"><option value="">Do not link a record</option>
            {preview.choices.map(p=><option key={p.id} value={p.id}>{p.first_name} {p.last_name} · #{p.id}</option>)}</select></label>:
            <p className="text-sm text-muted-foreground">No existing profile will be linked. Assign records and teaching responsibilities after the person joins.</p>}
          {preview.appointment.defaults.length>0&&<div className="space-y-2 rounded-xl bg-muted p-3 text-sm">
            <h3 className="font-semibold">School permissions at joining</h3>
            {preview.appointment.title&&<p>{[preview.appointment.title,preview.appointment.unit].filter(Boolean).join(' · ')}{preview.appointment.manager&&' · Reports to '+preview.appointment.manager}</p>}
            <ul className="list-disc space-y-1 pl-5">{preview.appointment.defaults.map(label=><li key={label}>{label}</li>)}</ul>
            <p>Account permissions and assigned records still apply. This invitation cannot grant audit or credit purchasing access.</p>
          </div>}
          <label className="flex gap-2"><input type="checkbox" required/>I checked the recipient and their access.</label></>}
        <div className="flex flex-wrap gap-2">{preview&&<Button type="button" variant="outline" onClick={()=>setPreview(undefined)}>Back</Button>}
          <Button disabled={busy}>{preview?'Create private invitation':'Review access'}</Button></div>
        <p className="text-sm text-muted-foreground">Use a verified IEOSUIA account. Email invitations are automatic when delivery is enabled. Learner accounts are optional. Add a learner under People to enrol them without an account.</p>
      </form>}
    </section>
    <section className={card}><h2 className="font-semibold">Pending invitations ({data.pending.length})</h2>
      {data.pending.length===0&&<p>There are no pending invitations.</p>}
      {data.pending.map(p=><article key={p.request_key} className="space-y-1 border-t pt-3">
        <strong>{p.confirmation_name}</strong> · {p.role_name}{p.appointment_title&&' · '+[p.appointment_title,p.appointment_unit].filter(Boolean).join(' · ')}<div className="break-all text-sm">{p.email}</div><p className="text-sm">Expires {p.expires_at}</p>
        {cancel===p.request_key?<div className="flex gap-2"><Button disabled={busy} variant="destructive" onClick={()=>void save('members/cancel',{request_key:p.request_key},'Invitation cancelled.','post',()=>{
          if(result?.request_key===p.request_key)setResult(undefined);setCancel('');
        })}>Confirm cancellation</Button><Button variant="ghost" onClick={()=>setCancel('')}>Keep</Button></div>:
        <Button variant="outline" size="sm" onClick={()=>setCancel(p.request_key)}>Cancel invitation</Button>}
      </article>)}
    </section></div>
    {data.owner&&<SchoolAccess refreshInvitations={load}/>}
  </>;
}

export default function SchoolSetup({create=false}:{create?:boolean}){
  return <SchoolPanel title={create?'Create user':'School setup'} subtitle={create?'Grant access to the selected school. Membership starts after verified sign-in.':'Progress comes from your saved school records. Return here at any time to continue.'}>
    {create?<Create/>:<Checklist/>}</SchoolPanel>;
}
