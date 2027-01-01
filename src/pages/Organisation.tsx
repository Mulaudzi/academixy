import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmploymentFiles } from '@/components/operations/TaskEvidence';
import { Button } from '@/components/ui/button';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, card, field, grid } from '@/components/operations/SchoolPanel';

type Person={id:number;name:string;role:string};
type Position={titles:string[];unit:string;starts_on:string;ends_on:string|null;active:boolean;supervisor_id:number|null};
type Employee=Person & {read_only:boolean;unavailable:string[];position:Position|null;decisions:Record<string,string>;blockedBy:Record<string,string>;rules:Record<string,{effect:string;expires:string|null;unit:string;protected:boolean}>};
type DefaultRule={title:string;unit:string;ability:string;effect:'allow'|'review'|'deny'|'reset';expires_on:string|null};
type Impact={review:string;impact:(Person & {direct:boolean;read_only:boolean;before:string;after:string})[]};
type OrganisationData={units:string[];auditReview:{id:number;view:boolean;previous:boolean;export:boolean}[];defaults:DefaultRule[];revision:number;owner:boolean;people:Employee[];today:string;titles:string[];abilities:Record<string,string>;restrictions:string[];delegable:string[]};
type Change={path:string;description:string;body:Record<string,unknown>};

function EmploymentRecord({id}:{id:number}){
  const {data,feedback}=useSchoolData<{record:Record<string,string|number|null>|null}>('employment/profile?employee='+id);
  const names:Record<string,string>={employee_id:'Employee number',hire_date:'Start date',qualification:'Qualification',
    specialization:'Specialisation',experience_years:'Years of experience',department:'Department',position:'Job title',
    contract_type:'Contract',license_class:'Licence class',license_expiry_date:'Licence expiry'};
  return <div className="text-sm">{feedback}{data&&(data.record?<dl className="space-y-2">
    {Object.entries(data.record).map(([key,value])=><div key={key}>
      <dt className="text-muted-foreground">{names[key]}</dt><dd className="break-words font-medium">{value??'Not recorded'}</dd></div>)}
  </dl>:<p>No active employment record is linked to this account.</p>)}</div>;
}

function matchesStaff(fields:(string|undefined|null)[],query:string){
  const tokens=(text:string)=>text.toLocaleLowerCase().split(/[\s.'’/-]+/).filter(Boolean);
  const words=tokens(fields.join(' '));
  return tokens(query).every(term=>words.some(word=>word.startsWith(term)));
}

function Directory(){
  const [profile,openProfile]=useState<number>();
  const [folder,openFolder]=useState<number>();
  const {data,feedback}=useSchoolData<{documents:boolean;people:(Person & Position & {supervisor:number|null})[]}>('employment');
  const [query,setQuery]=useState('');
  return <>{feedback}<input className={field} type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by name, position or department" aria-label="Find staff"/>
    <div className={grid}>{data?.people.filter(p=>matchesStaff([p.name,p.role,p.unit,...p.titles],query)).map(p=>
      <section className={card} key={p.id} aria-labelledby={'staff-name-'+p.id}><h2 id={'staff-name-'+p.id} className="font-semibold">{p.name}</h2>
        <p>{p.titles.join(' · ')||p.role} {!p.active&&' · Appointment outside active dates'}</p>
        <p className="text-sm text-muted-foreground">{p.unit||'No department'} · Reports to {data.people.find(s=>s.id===p.supervisor)?.name||'—'}</p>
        {['teacher','staff','driver'].includes(p.role)&&<div className="space-y-3">
          <Button type="button" variant="outline" aria-expanded={profile===p.id} onClick={()=>openProfile(profile===p.id?undefined:p.id)}>
            {profile===p.id?'Close work profile':'View work profile'}
          </Button>
          {profile===p.id&&<EmploymentRecord key={p.id} id={p.id}/>}
        </div>}
        {data.documents&&<Button type="button" variant="outline" aria-expanded={folder===p.id} onClick={()=>openFolder(folder===p.id?undefined:p.id)}>
          {folder===p.id?'Close documents':'Employment documents'}
        </Button>}
        {data.documents&&folder===p.id&&<EmploymentFiles key={p.id} employee={p.id}/>}
      </section>)}</div></>;
}

function FamilyPermission({id}:{id:number}){
  const {data,busy,save,feedback}=useSchoolData<{link?:{ticket:string;accepted:number;expires_on:string};choices:{id:number;first_name:string;last_name:string;learners:number}[]}>('family-links?person='+id);
  const [checked,check]=useState(false);
  return <div className="mt-3 space-y-3 text-sm">
    {feedback}
    <p>Choose a separate guardian record after checking the staff member’s identity and relationship to the learners. Their teaching assignments stay the same.</p>
    {data?.link?<form onSubmit={e=>{
      e.preventDefault();void save('family-links',{action:'remove',person:id,ticket:data.link?.ticket},'Removed family access.','post',()=>check(false));
    }} className="space-y-2">
      <p>{data.link.accepted?'Family access is active.':'Awaiting confirmation through '+data.link.expires_on}</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/>Remove this link and keep the guardian record</label>
      <Button variant="outline" disabled={busy||!checked}>Remove family link</Button></form>:
      data?.choices.length?<form className="space-y-2" onSubmit={e=>{
        e.preventDefault();const guardian=Number(new FormData(e.currentTarget).get('guardian'));
        void save('family-links',{action:'offer',person:id,guardian,checked},'Review requested in My family.','post',()=>check(false));
      }}>
        <label>Matching guardian record<select name="guardian" className={field} required defaultValue="">
          <option value="">Select a verified match</option>
          {data.choices.map(p=><option key={p.id} value={p.id}>{p.first_name} {p.last_name} · #{p.id} · {p.learners} linked</option>)}
        </select></label>
        <label className="flex items-center gap-2"><input required type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/>I verified this person and their guardian record.</label>
        <Button disabled={busy||!checked}>Request in-app confirmation</Button>
      </form>:data&&<p>No unlinked guardian records match this verified school email. Check the guardian’s learner links and contact details in People.</p>}
  </div>;
}

function FamilySettings({id}:{id:number}){
  const [open,setOpen]=useState(false);
  return <section className={card}><Button variant="outline" onClick={()=>setOpen(x=>!x)} aria-expanded={open}>Staff member is also a guardian</Button>
    {open&&<FamilyPermission id={id}/>}</section>;
}

type Rule={key:string;label:string;base:string;mode:string;choices:string[]};
const options:Record<string,string>={default:'Use existing rules',deny:'Block',allow:'Allow within existing access',own:'My records only',reports:'Me and direct reports',department:'Same department only',campus:'Current campus only',assigned:'Assigned classes only'};
function RoleDefaults({refresh}:{refresh:()=>void}){
  const {data,busy,save,feedback,load}=useSchoolData<{revision:string;items:Record<string,Rule[]>}>('role-policy');
  const [role,setRole]=useState('teacher');
  const [search,setSearch]=useState('');
  const [changed,setChanged]=useState(false);
  const [draft,setDraft]=useState<{rule:Rule;value:string;revision:string}>();
  const rules=(data?.items[role]??[]).filter(r=>(!changed||r.mode!=='default')&&
    (r.key+' '+r.label).toLowerCase().includes(search.trim().toLowerCase()));
  return <details className={card}>
    <summary className="cursor-pointer font-semibold">Role permissions and access scopes</summary>
    <p className="my-3 text-sm">Changes apply to everyone with this role at this school. Block overrides individual grants. Existing class assignments, family links, approvals and read-only limits still apply. Sensitive permissions such as purchasing need a named grant. Use the person checker below to verify effective access.</p>
    {feedback}
    {data&&<><fieldset disabled={busy||!!draft} className="flex flex-wrap items-end gap-3 py-3">
      <label>School role<select className={field} value={role} onChange={e=>setRole(e.target.value)}>
        {Object.keys(data.items).map(r=><option key={r} value={r}>{r}</option>)}</select></label>
      <label>Find action<input className={field} type="search" placeholder="Attendance, import, report…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <label><input type="checkbox" checked={changed} onChange={e=>setChanged(e.target.checked)}/> Overrides only</label>
    </fieldset>
    {draft?<div className="space-y-3 rounded-xl border p-4">
      <strong>Review change for {role} · {draft.rule.label}</strong>
      <p>{options[draft.rule.mode]} → {options[draft.value]}</p>
      <Button disabled={busy||draft.revision!==data.revision} onClick={()=>void save('role-policy',{role,key:draft.rule.key,mode:draft.value,revision:draft.revision},'School rule saved. Refresh open workspaces to update their menus.','put',()=>{setDraft(undefined);refresh()})}>Save role rule</Button>
      <Button disabled={busy} variant="outline" onClick={()=>{setDraft(undefined);void load()}}>Cancel</Button>
    </div>:<div className="max-h-96 overflow-auto divide-y">
      <p className="text-sm">{rules.length} actions</p>
      {rules.map(r=><label className="flex flex-wrap items-center justify-between gap-2 py-3" key={r.key}>
        <span>{r.label}<small className="block text-muted-foreground">{r.key} · {r.base}</small></span>
        <select className={field+' max-w-64'} aria-label={r.key} disabled={busy} value={r.mode} onChange={e=>setDraft({rule:r,value:e.target.value,revision:data.revision})}>
          {r.choices.map(c=><option value={c} key={c}>{options[c]}</option>)}
        </select></label>)}
    </div>}</>}
  </details>;
}

function AuditChanges({data,choose}:{data:OrganisationData;choose:(id:number)=>void}){
  return <details className={card}><summary className="cursor-pointer font-semibold">Audit access review</summary>
    <p className="text-sm">Compare the previous administrator and master defaults with individual decisions in this school. The owner keeps access. Exporting also requires permission to read the audit trail.</p>
    <div className="divide-y">{data.auditReview.map(row=>{
      const person=data.people.find(p=>p.id===row.id);
      return person&&<div key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
        <span><strong>{person.name}</strong> · {person.role}<br/>{row.previous?'Previously automatic':'No previous default'} → {row.view?(row.export?'View and export':'View only'):'No audit access'}</span>
        <Button variant="outline" size="sm" onClick={e=>{choose(row.id);e.currentTarget.closest('details')?.removeAttribute('open');}}>Review {person.name}</Button>
      </div>;
    })}{!data.auditReview.length&&<p>No other people to review.</p>}</div></details>;
}

const effects={allow:'Allow within existing access',review:'Require individual approval',deny:'Block for this group',reset:'Remove this rule'};
function PositionRules({data,busy,save}:{data:OrganisationData;busy:boolean;save:ReturnType<typeof useSchoolData<OrganisationData>>['save']}){
  const [rule,edit]=useState<DefaultRule>({title:'Teacher',unit:'',ability:'attendance.create',effect:'review',expires_on:null});
  const [preview,show]=useState<Impact>();
  const set=(delta:Partial<DefaultRule>)=>{show(undefined);edit(current=>({...current,...delta}));};
  const payload={title:rule.title,unit:rule.unit,ability:rule.ability,effect:rule.effect,expires:rule.expires_on,revision:data.revision};
  return <details className={card}><summary className="cursor-pointer font-semibold">Position rules</summary>
    <p className="text-sm">Apply a rule to current and future appointments. A block always wins. If you require approval, a named grant from the owner or an authorised supervisor is needed. The school’s permission limits, class assignments and read-only restrictions always apply.</p>
    {data.defaults.length>0&&<div className="space-y-2"><h3 className="font-medium">Active position rules</h3>
      {data.defaults.map(d=><div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3 text-sm" key={JSON.stringify([d.title,d.unit,d.ability])}>
        <div><strong>{d.title} · {d.unit||'All departments'}</strong><p>{data.abilities[d.ability]} · {effects[d.effect]} {d.expires_on&&' through '+d.expires_on}</p></div>
        <Button size="sm" variant="outline" onClick={()=>set(d)}>Change rule</Button>
      </div>)}</div>}
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();show(undefined);void save('position-rule/review',payload,'Review the current impact below.','post',x=>show(x as Impact));}}>
      <fieldset disabled={busy} className={grid}>
        <label>Position for this rule<select className={field} value={rule.title} onChange={e=>set({title:e.target.value})}>{data.titles.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Department or grade<select className={field} value={rule.unit} onChange={e=>set({unit:e.target.value})}><option value="">All departments</option>
          {data.units.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Responsibility<select className={field} value={rule.ability} onChange={e=>set({ability:e.target.value})}>
          {data.delegable.map(t=><option key={t} value={t}>{data.abilities[t]}</option>)}</select></label>
        <label>Decision<select className={field} value={rule.effect} onChange={e=>set({effect:e.target.value as DefaultRule['effect']})}>
          {Object.entries(effects).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
        {rule.effect!=='reset'&&<label>Optional end date<input type="date" className={field} value={rule.expires_on??''} min={data.today} onChange={e=>set({expires_on:e.target.value||null})}/></label>}
      </fieldset>
      <Button variant="outline" disabled={busy}>Preview affected people</Button>
    </form>
    {preview&&<section className="space-y-3 border-t pt-4" aria-live="polite"><h3 className="font-semibold">Review affected people ({preview.impact.length})</h3>
      <p className="break-words text-sm">{rule.title} · {rule.unit||'All departments'} · {data.abilities[rule.ability]} · {effects[rule.effect]}{rule.expires_on&&rule.effect!=='reset'&&' through '+rule.expires_on}</p>
      {!preview.impact.length&&<p>No current matches. The rule can still apply to future appointments.</p>}
      <div className="max-h-64 divide-y overflow-auto">{preview.impact.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-1 py-2 text-sm">
        <span>{p.name} · {p.role}{p.read_only?' · Read only':''}{!p.direct?' · Delegated':''}</span>
        <strong>{p.before} → {p.after}</strong></div>)}</div>
      <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void save('position-rule',{...payload,review:preview.review},'Position rule saved.','put',()=>show(undefined))}>Confirm position rule</Button>
        <Button disabled={busy} variant="ghost" onClick={()=>show(undefined)}>Cancel</Button></div>
    </section>}
  </details>;
}

function ruleLabel(key:string){
  const [area,action]=key.split('.');
  const labels:Record<string,string>={students:'Learners',parents:'Guardians',chat:'Chat',assist:'Lufuno',uploads:'File uploads',users:'User accounts',staff:'Staff records'};
  const verbs:Record<string,string>={enroll:'enrol',delete:'remove or deactivate',grade:'mark'};
  return (labels[area]??area[0].toUpperCase()+area.slice(1))+' · '+(verbs[action]??action);
}

function Access(){
  const {data,feedback,save,busy,load:reloadOrganisation}=useSchoolData<OrganisationData>('organisation');
  const [id,setId]=useState(0);
  const [change,setChange]=useState<Change>();
  const [expiry,setExpiry]=useState('');
  const [unitScope,selectScope]=useState('');
  const [params]=useSearchParams();
  const buyerView=params.get('permission')==='credits.purchase';
  const [search,setSearch]=useState(buyerView?'credits':'');
  const [show,setShow]=useState('all');
  const [query,filter]=useState('');
  if(!data) return feedback;
  const target=data.people.find(p=>p.id===id);
  const name=(manager?:number|null)=>data.people.find(p=>p.id===Number(manager))?.name||'Unassigned';
  const preview=(path:string,description:string,body:Record<string,unknown>)=>setChange({path,description,body:{...body,revision:data.revision,person:id}});
  const choose=(next:number)=>{setId(next);setChange(undefined);setExpiry('');selectScope('');filter('');setSearch(buyerView?'credits':'');setShow('all');};
  const keys=[...Object.keys(data.abilities),...data.restrictions].filter(key=>{
    if(!target||target.unavailable.includes(key)&&!target.rules[key]&&!target.rules['delegate.'+key])return false;
    if(show==='custom'&&!target.rules[key]&&!target.rules['delegate.'+key])return false;
    if(show==='blocked'&&target.decisions[key]!=='Blocked'&&target.rules[key]?.effect!=='deny')return false;
    if(show==='responsibilities'&&!data.abilities[key]||show==='actions'&&data.abilities[key])return false;
    const searchable=[key,data.abilities[key]||ruleLabel(key),target.decisions[key]].join(' ').toLowerCase();
    return search.trim().toLowerCase().split(/\s+/).every(word=>searchable.includes(word));
  });
  return <>{feedback}
    {data.owner&&buyerView&&<section className={card}>
      <h2 className="font-semibold">Manage communication buyers</h2>
      <p className="text-sm">Select a team member to review their purchase permission. Only the school owner can grant it. The buyer must also sign in through IEOSUIA and have SMS Portal approval. This permission never enables sending.</p>
      <Button variant="outline" asChild><Link to="/dashboard/communication-credits">Back to communication credits</Link></Button>
    </section>}
    {data.owner&&<><RoleDefaults refresh={reloadOrganisation}/><AuditChanges data={data} choose={choose}/><PositionRules key={data.revision} data={data} busy={busy} save={save}/></>}
    <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
    <aside className={card}><h2 className="font-semibold">{data.owner?'School team':'My direct reports'}</h2>
      <p className="text-sm text-muted-foreground">{data.people.length} people · {data.people.filter(p=>p.role!=='owner'&&!p.position?.supervisor_id).length} without a supervisor</p>
      <input type="search" className={field} aria-label="Find a team member" placeholder="Search the team" value={query} onChange={e=>filter(e.target.value)}/>
      <div className="max-h-64 space-y-1 overflow-auto lg:max-h-[65vh]">{data.people.filter(p=>matchesStaff([p.name,p.role,p.position?.unit,...(p.position?.titles??[])],query)).map(p=>
        <button type="button" key={p.id} aria-pressed={p.id===id} onClick={()=>choose(p.id)} className={'block w-full rounded-xl p-3 text-left '+(p.id===id?'bg-primary text-primary-foreground':'hover:bg-muted')}>
          <strong className="block">{p.name}</strong><span className="text-xs">{p.position?.titles.join(', ')||p.role}</span>
        </button>)}</div></aside>
    {!target?<section className={card}><h2 className="font-semibold">Choose someone to review their access</h2>
      <p>Assign a supervisor for tasks and requests. A position can give default responsibilities. Class and learner access still follows teaching assignments.</p>
      <p className="text-sm text-muted-foreground">A typical reporting line is Owner → Principal → Deputy → Department head → Teacher. Skip any position your school does not use.</p></section>:
    <section key={id+'-'+data.revision} className="min-w-0 space-y-4">
      <div className={card}><h2 className="text-xl font-semibold">{target.name}</h2><p className="text-sm">{target.role}{target.read_only&&' · Read only'} · Reports to {name(target.position?.supervisor_id)}</p>
        {data.owner&&target.role!=='owner'&&<form className="space-y-3" onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget); const supervisor=Number(f.get('supervisor'))||null;
          const titles=String(f.get('titles')).split(',').map(t=>t.trim()).filter(Boolean);
          preview('position',(titles.join(' · ')||'Clear positions')+' · Supervisor — '+name(supervisor)+'. Saving clears any rules from a delegated manager.',{titles,unit:f.get('unit'),supervisor,starts:f.get('starts'),ends:f.get('ends')});
        }}>
          <div className={grid}><label>Positions<input name="titles" list="positions" defaultValue={target.position?.titles.join(', ')} placeholder="Teacher, Grade head" className={field}/></label>
          <datalist id="positions">{data.titles.map(t=><option key={t}>{t}</option>)}</datalist>
          <label>Department or grade<input name="unit" list="school-units" maxLength={100} defaultValue={target.position?.unit} className={field}/></label>
          <datalist id="school-units">{data.units.map(t=><option key={t}>{t}</option>)}</datalist>
          <label>Reports to<select name="supervisor" className={field} defaultValue={target.position?.supervisor_id??''}><option value="">Unassigned</option>
            {data.people.filter(p=>p.id!==id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <div className="flex flex-wrap gap-2"><label>From<input type="date" name="starts" required defaultValue={target.position?.starts_on||data.today} className={field}/></label>
            <label>Through<input type="date" name="ends" defaultValue={target.position?.ends_on||''} className={field}/></label></div></div>
          <p className="text-sm text-muted-foreground">Separate positions with commas. HR manager and HR officer include employment profiles. Principal includes whole-school notices and delivery summaries. Custom titles start without extra powers.</p>
          <Button variant="outline" disabled={busy}>Review appointment</Button></form>}
      </div>
      {data.owner&&target.role!=='owner'&&<FamilySettings id={id}/>}
      {target.role!=='owner'&&<section className={card}><h3 className="font-semibold">Access checker</h3>
        <p className="text-sm text-muted-foreground">Review school operations below. A grant cannot override a school restriction, class boundary or consent requirement. Delegation applies only to direct reports and requires an end date.</p>
        {target.read_only&&<p className="rounded-lg border p-3 text-sm">Read-only membership. The rules below cannot enable changes, purchases or approvals while this membership is read only.</p>}
        <div className={grid}>
          <label>Find a permission<input type="search" className={field} placeholder="Try credits, meetings or attendance" value={search} onChange={e=>setSearch(e.target.value)}/></label>
          <label>Show rules<select className={field} value={show} onChange={e=>setShow(e.target.value)}>
            <option value="all">All rules</option><option value="custom">Individual rules and delegations</option>
            <option value="blocked">Blocked actions</option><option value="responsibilities">Responsibilities</option>
            {data.owner&&<option value="actions">Standard actions</option>}
          </select></label>
        </div>
        {data.owner&&<p className="text-sm text-muted-foreground">For standard actions you can block a specific operation or reset it to the existing role rules. Resetting a block grants no extra access.</p>}
        <p className="text-sm" aria-live="polite">{keys.length===0?'No matching rules. Try a different search or filter.':keys.length+' matching '+(keys.length===1?'rule':'rules')}</p>
        <label>End date for new rules<input type="date" className={field} value={expiry} min={data.today} onChange={e=>setExpiry(e.target.value)}/></label>
        {data.owner&&<label className="block">Limit new delegations to<select value={unitScope} className={field} onChange={e=>selectScope(e.target.value)}>
          <option value="">All direct reports</option>{data.units.map(t=><option value={t} key={t}>Direct reports in {t}</option>)}</select></label>}
        {keys.map(key=>{
          const rule=target.rules[key], delegation=target.rules['delegate.'+key], title=data.abilities[key]||ruleLabel(key);
          const action=(effect:string,delegation=false)=>preview('rule',effect+' '+title+(delegation?' (direct reports'+(unitScope&&effect==='delegate'?' in '+unitScope:'')+')':'')+(expiry?' through '+expiry:''),{ability:key,effect,delegation,expires:expiry,unit_scope:delegation&&effect==='delegate'?unitScope:''});
          return <div role="group" aria-label={title} key={key} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <div><div className="text-sm font-medium">{title}</div><div className="text-xs text-muted-foreground">{target.decisions[key]||(rule?'Blocked':'Standard role rules')}{rule?.expires&&' through '+rule.expires}{delegation&&' · Can delegate through '+delegation.expires+(delegation.unit?' in '+delegation.unit:'')}{rule?.protected&&' · Protected rule'}</div>
              {target.blockedBy[key]&&<p className="mt-1 text-xs text-muted-foreground">{target.blockedBy[key]}</p>}
            </div>
            {!rule?.protected&&<div className="flex flex-wrap gap-1">
              {data.abilities[key]&&!target.unavailable.includes(key)&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>action('allow')}>Allow</Button>}
              <Button variant="outline" size="sm" disabled={busy} onClick={()=>action('deny')}>Block</Button>
              {rule&&<Button variant="ghost" size="sm" disabled={busy} onClick={()=>action('reset')}>Reset</Button>}
              {data.delegable.includes(key)&&(!target.unavailable.includes(key)||delegation)&&<Button variant="secondary" size="sm" disabled={busy||(!expiry&&!delegation)} onClick={()=>action(delegation?'reset':'delegate',true)}>{delegation?'End delegation':'Delegate'}</Button>}
            </div>}</div>;
        })}</section>}
      {change&&<section aria-live="polite" className="sticky bottom-20 z-10 space-y-2 rounded-xl border border-primary bg-card p-4 shadow-lg">
        <strong>Review for {target.name}</strong><p>{change.description}</p><div className="flex gap-2">
          <Button disabled={busy} onClick={()=>void save(change.path,change.body,'School access updated.','put',()=>setChange(undefined))}>Confirm change</Button>
          <Button variant="outline" disabled={busy} onClick={()=>setChange(undefined)}>Cancel</Button></div></section>}
    </section>}
  </div></>;
}

export default function Organisation({employment=false,personal=false}:{employment?:boolean;personal?:boolean}){
  if(personal)return <SchoolPanel title="My work documents" subtitle="Share qualifications and employment letters securely with your school.">
    <section className={card}><EmploymentFiles/></section>
  </SchoolPanel>;
  return <SchoolPanel title={employment?'Employment profiles':'Organisation & access'} subtitle={employment?'Staff positions and reporting lines for this school.':'Set reporting lines, review permissions and appoint delegates.'}>
    {employment?<Directory/>:<Access/>}</SchoolPanel>;
}
