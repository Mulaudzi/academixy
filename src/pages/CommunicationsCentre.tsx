import { useSchoolRecipient } from '@/hooks/useSchoolRecipient';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Mail, MessageSquare, WalletCards } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen } from '@/config/navigationAccess';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, field, card, grid } from '@/components/operations/SchoolPanel';
import { Button } from '@/components/ui/button';
import { useConfirmAction } from '@/components/ui/confirm-action';

type Channel='internal'|'sms'|'email';
type Choice={available:boolean;permitted:boolean};
type Person={name:string;id:number;role:string};
type Item={estimate?:{rehearsal:boolean;tenths:number;expires:number}|null;dispatch_key:string;title:string;body:string;mine:boolean;incoming:boolean;state:string;revision:number;channel:Channel;
  created_at:string;first_name:string;last_name:string;seen_at:string|null;target_kind:string;review_note:string;opened:number;
  audience?:(Person & {included:boolean})[];totals?:{selected:number;included:number;duplicates:number;no_contact:number;no_consent:number}};
type Centre={email_sender?:{address:string;signature:string}|null;items:Item[];contacts:Person[];sender:string;internal:boolean;external:boolean;bulk:boolean;approve:boolean;writable:boolean;choices:Record<'sms'|'email',Choice>|null};
const states:Record<string,string>={draft:'Draft',review:'Awaiting review',approved:'Approved · delivery off',rejected:'Changes requested',cancelled:'Cancelled',published:'Published in school'};
const channels={internal:'In Academixy',sms:'SMS',email:'Email'};
const makeKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const visible:Record<string,(m:Item)=>boolean>={
  Received:m=>m.incoming,
  'My drafts':m=>m.mine&&m.state==='draft',
  'For approval':m=>!m.mine&&m.state==='review',
  History:m=>m.mine&&m.state!=='draft',
};

function CentreView(){
  const {user}=useAuth();
  const {data,busy,save,feedback,load}=useSchoolData<Centre>('communications');
  const confirm=useConfirmAction();
  const [tab,setTab]=useState('Received');
  const [selected,setSelected]=useState<number[]>([]);
  const [search,setSearch]=useState('');
  const [all,setAll]=useState(false);
  const [channel,setChannel]=useState<Channel>('internal');
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [draft,setDraft]=useState(makeKey);
  const [view,setView]=useState('');
  useSchoolRecipient(data?.internal?data.contacts:undefined,id=>{setSelected([id]);setTab('Compose');setAll(false);setChannel('internal');});
  if(!data)return feedback;
  const actual=channel==='internal'&&!data.internal?'email':channel;
  const enabled=data.internal||data.external;
  const canBuy=canOpen(user,'/dashboard/communication-credits');
  const items=data.items.filter(visible[tab]||(()=>false));
  const edit=()=>setDraft(makeKey());
  function copy(m:Item){
    setChannel(m.channel);setTitle(m.title);setBody(m.body);setSearch('');
    setAll(m.target_kind==='all');setSelected(m.audience?.map(x=>x.id)??[]);edit();setTab('Compose');
  }
  async function transition(m:Item,action:string,note?:string){
    if(action==='publish'&&!await confirm({title:'Publish to '+m.totals?.included+' people?',description:'They can read this message in Academixy. Publishing cannot be undone.',action:'Publish message'}))return;
    if(action==='cancel'&&!await confirm({title:'Cancel this draft?',description:'A cancelled draft stays in your history.',action:'Cancel draft',destructive:true}))return;
    const message=action==='publish'?'Published in Academixy.':action==='read'?'Marked as read.':'Draft updated. No external messages sent.';
    void save('communications',{action,dispatch_key:m.dispatch_key,revision:Number(m.revision),note},message,'post',()=>{
      if(m.mine)setTab('History');
    });
  }
  return <>
    <div className="flex flex-wrap gap-2 items-center">
      <Button asChild variant="outline"><Link to="/dashboard/school-inbox">Inbox</Link></Button>
      {enabled&&<Button onClick={()=>setTab('Compose')}>New message</Button>}
      {canBuy&&<Button asChild variant="outline"><Link to="/dashboard/communication-credits"><WalletCards className="mr-2 size-4"/>Buy communication credits</Link></Button>}
      <Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button>
    </div>
    {feedback}
    <nav aria-label="School communication" className="flex flex-wrap gap-2">
      {Object.keys(visible).filter(k=>k==='Received'||(k==='For approval'?data.approve:enabled||data.items.some(i=>i.mine))).map(k=><Button key={k} variant={tab===k?'default':'outline'} aria-pressed={tab===k} onClick={()=>setTab(k)}>{k} · {data.items.filter(visible[k]).length}</Button>)}
      {data.choices&&<Button variant={tab==='Preferences'?'default':'outline'} onClick={()=>setTab('Preferences')}>Contact choices</Button>}
    </nav>
    {tab==='Preferences'&&data.choices&&<form className={card} key={JSON.stringify(data.choices)} onSubmit={e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      void save('communications',{action:'preferences',sms:f.has('sms'),email:f.has('email')},'Saved for this school. External delivery stays off.');
    }}>
      <h2 className="font-semibold">My school contact choices</h2>
      <p>Choose how {data.sender} may contact you about school matters once delivery is enabled. You can withdraw permission here. If your contact details change, confirm them again.</p>
      {(['email','sms'] as const).map(k=><label key={k} className="flex items-center gap-2"><input type="checkbox" name={k} defaultChecked={data.choices?.[k].permitted}
        disabled={!data.writable||!data.choices?.[k].available}/>{channels[k]} {!data.choices?.[k].available&&(k==='sms'?'· Add a valid mobile number in your profile':'· Verify the email in your profile')}</label>)}
      {data.writable&&<Button disabled={busy}>Save contact choices</Button>}
    </form>}
    {enabled&&tab==='Compose'&&<form className={card} onSubmit={e=>{
      e.preventDefault();
      void save('communications',{action:'preview',dispatch_key:draft,title,body,channel:actual,target_kind:all?'all':'selected',recipients:all?[]:selected},
        'Review the recipients and message before confirming.','post',()=>{
          setView(draft);setTab('My drafts');setTitle('');setBody('');setSelected([]);setAll(false);setSearch('');edit();
        });
    }}>
      <h2 className="text-lg font-semibold">From {data.sender}</h2>
      <div className="flex flex-wrap gap-2">
        {(['internal','sms','email'] as const).filter(k=>k==='internal'?data.internal:data.external).map(k=>{
          const Icon={internal:Bell,sms:MessageSquare,email:Mail}[k];
          return <Button key={k} type="button" variant={actual===k?'default':'outline'} aria-pressed={actual===k} onClick={()=>{edit();setChannel(k);}}>
            <Icon className="size-4 mr-2"/>{channels[k]}</Button>;
        })}
      </div>
      {actual!=='internal'&&<aside className="rounded-lg border p-3 text-sm">External delivery is off. You can prepare and approve a draft. No credits will be used. Pricing needs a verified school quote.</aside>}
      <div className={grid}>
        <fieldset className="space-y-3 min-w-0"><legend className="font-medium">Recipients · {all?data.contacts.length:selected.length}</legend>
          {data.bulk&&<label className="flex items-center gap-2"><input type="checkbox" checked={all} onChange={e=>{edit();setAll(e.target.checked);}}/>Everyone I can contact</label>}
          {!all&&<>
            <input type="search" className={field} aria-label="Search recipients" placeholder="Find a name or role" value={search} onChange={e=>setSearch(e.target.value)}/>
            <div className="max-h-64 overflow-y-auto rounded-lg border p-2">
              {data.contacts.filter(c=>selected.includes(c.id)||(c.name+' '+c.role).toLowerCase().includes(search.trim().toLowerCase())).map(c=>
                <label className="flex items-center gap-2 p-2 text-sm" key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={e=>{edit();setSelected(e.target.checked?[...selected,c.id]:selected.filter(i=>i!==c.id));}}/>{c.name} · {c.role}</label>)}
            </div>
          </>}
          <p className="text-sm text-muted-foreground">Recipients cannot see each other’s names. Use the parent conversation for individual results.</p>
        </fieldset>
        <div className="space-y-3">
          <label className="block">{actual==='sms'?'Reference for the school':'Subject'}<input required className={field} maxLength={150} value={title} onChange={e=>{edit();setTitle(e.target.value);}}/></label>
          {actual==='email'&&<div className="rounded-lg border p-3 text-sm">
            <p>School members only · Email delivery off</p>
            <p>{data.email_sender?.address??'The school owner can reserve an address in School setup.'}</p>
            {data.email_sender?.signature&&<Button type="button" variant="outline" disabled={busy||body.endsWith(data.email_sender.signature)||body.length+2+data.email_sender.signature.length>5000}
              onClick={()=>{edit();setBody([body.trimEnd(),data.email_sender?.signature].filter(Boolean).join('\n\n'))}}>Insert school signature</Button>}
          </div>}
          <label className="block">Message<textarea required className={field} rows={7} maxLength={actual==='sms'?1400:5000} value={body} onChange={e=>{edit();setBody(e.target.value);}}/></label>
          <p className="text-sm text-muted-foreground">{body.length} characters</p>
          <Button disabled={busy||(!all&&!selected.length)||!title.trim()||!body.trim()}>Review draft</Button>
        </div>
      </div>
    </form>}
    {visible[tab]&&!items.length&&<div className={card}>No messages in this view.</div>}
    {items.map(m=><article key={m.dispatch_key} className={card+' break-words '+(view===m.dispatch_key?'border-primary':'')}>
      <div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-medium">{channels[m.channel]} · {m.mine?'You':m.first_name+' '+m.last_name} · {m.created_at} UTC</p>
        <span className="rounded-full bg-muted px-3 py-1 text-xs">{m.incoming?(m.seen_at?'Read':'New'):states[m.state]}</span></div>
      <h2 className="text-xl font-semibold">{m.title}</h2>
      <p className="whitespace-pre-wrap">{m.body}</p>
      {m.review_note&&<p className="rounded-md border p-3">Reviewer feedback · {m.review_note}</p>}
      {m.totals&&<div className="space-y-1 text-sm">
        <p><strong>{m.totals.included} of {m.totals.selected} included</strong>{m.state==='published'&&' · '+m.opened+' marked as read'}</p>
        {m.channel!=='internal'&&<p>{m.totals.no_consent} without permission · {m.totals.no_contact} missing contact details · {m.totals.duplicates} duplicates · Delivery off</p>}
        {m.channel!=='internal'&&<p className="font-medium">{m.estimate?
          (m.estimate.rehearsal?'Simulated estimate':'Estimated usage')+' · '+(m.estimate.tenths/10)+' credits · '+
          (m.estimate.expires*1000>Date.now()?'Valid until '+new Date(m.estimate.expires*1000).toLocaleString():'Estimate expired')
          :'School price unavailable'} · No charge</p>}
        {m.audience&&<details><summary className="cursor-pointer">Review selected recipients</summary>{m.audience.map(c=><p key={c.id}>{c.name} · {c.role} · {c.included?'Included':'Excluded'}</p>)}
          {m.audience.length<m.totals.selected&&<p>Some people are outside your current contact list.</p>}</details>}
      </div>}
      {data.writable&&<div className="flex flex-wrap gap-2">
        {m.incoming&&!m.seen_at&&<Button variant="outline" disabled={busy} onClick={()=>void transition(m,'read')}>Mark as read</Button>}
        {m.mine&&m.state==='draft'&&(m.channel==='internal'?data.internal:data.external)&&<>
          <Button disabled={busy||!m.totals?.included} onClick={()=>void transition(m,m.channel==='internal'?'publish':'submit')}>{m.channel==='internal'?'Publish in Academixy':'Submit for review'}</Button>
          <Button variant="outline" onClick={()=>copy(m)}>Revise as new draft</Button></>}
        {m.mine&&['draft','review','approved'].includes(m.state)&&<Button variant="outline" disabled={busy} onClick={()=>void transition(m,'cancel')}>Cancel draft</Button>}
        {!m.mine&&m.state==='review'&&data.approve&&<>
          <Button disabled={busy} onClick={()=>void transition(m,'approve')}>Approve draft</Button>
          <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void transition(m,'reject',String(new FormData(e.currentTarget).get('reason')));}}>
            <input className={field+' flex-1'} required maxLength={500} name="reason" aria-label="Reason for returning" placeholder="Reason for returning"/>
            <Button variant="outline" disabled={busy}>Request changes</Button></form>
        </>}
      </div>}
    </article>)}
  </>;
}

export default function CommunicationsCentre(){
  return <SchoolPanel title="School communication" subtitle="Share a message in Academixy or prepare an SMS or email for review."><CentreView/></SchoolPanel>;
}
