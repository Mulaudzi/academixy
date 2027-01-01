import { GovernanceOnboarding } from '@/components/settings/GovernanceOnboarding';
import {AcademicCalendar} from '@/components/academics/AcademicCalendar';
import {canOpen, canAct } from '@/config/navigationAccess';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {UserAccountSettings} from '@/components/settings/UserAccountSettings';
import {PdfOnboardingReview} from '@/components/settings/PdfOnboardingReview';
import {RoleManagementPanel} from '@/components/settings/RoleManagementPanel';
import {SchoolSmsSetupPanel} from '@/components/settings/SchoolSmsSetupPanel';
import {SchoolGovernancePanel} from '@/components/settings/SchoolGovernancePanel';
import {Link as SchoolLink} from 'react-router-dom';
import {DefaultSchoolSetting,SchoolInviteForm} from '@/components/settings/SchoolMembershipSettings';
import {useAuth} from '@/contexts/AuthContext';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {defaultSchoolCapabilities,isSchoolType,schoolCapabilityNames,schoolTypeLabels,schoolTypes} from '@/lib/schoolProfile';
import {rowsFrom,type Row} from '@/components/core/resourceRows';
import api from '@/lib/api';
import {useRequestLease} from '@/hooks/useRequestLease';
import {brandingMode,paletteFromLogoFile,paletteNeedsAdjustment,resolveLogoPalette,workspacePalette,type SchoolBranding,type BrandingMode} from '@/lib/branding';
import {Building2,Palette} from 'lucide-react';

function safeLogoUrl(value:string|undefined){
  if(!value)return null;
  try{const url=new URL(value,window.location.origin);if(!['http:','https:'].includes(url.protocol))return null;return url.origin===window.location.origin?`${url.pathname}${url.search}`:url.toString();}catch{return null;}
}

const schoolFields=[
  {key:'name',label:'School name',type:'text',required:true},
  {key:'registration_number',label:'Registration number',type:'text'},
  {key:'principal_name',label:'Principal / head',type:'text'},
  {key:'email',label:'School email',type:'email'},
  {key:'phone',label:'School phone',type:'tel'},
  {key:'website',label:'Website',type:'url'},
  {key:'year_founded',label:'Year founded',type:'number'},
  {key:'address',label:'Address',type:'text'},
  {key:'city',label:'City',type:'text'},
  {key:'province',label:'Province',type:'text'},
  {key:'postal_code',label:'Postal code',type:'text'},
] as const;
const brandFields=['brand_primary','brand_secondary','brand_accent'] as const;
const capabilityLabels={parents:'Parents / guardians',health:'Health records',discipline:'Discipline',transport:'Transport',alumni:'Alumni'} as const;

export default function Settings(){
  const {user,currentSchoolId}=useAuth();
  if (user?.school_test_role_active && user.role==='master') {
    return <DashboardLayout><h1 className="text-2xl font-semibold">Group settings</h1>
      <p className="mt-3">This preview includes only {user.school_name}. Group membership and settings are read-only in Test Role.</p>
      <a className="underline" href="/dashboard/reports">Compare schools</a></DashboardLayout>;
  }
  if (user?.school_test_role_active) {
    return <DashboardLayout><p role="status">Exit the read-only school test role to manage your school profile.</p></DashboardLayout>;
  }
  return <SettingsContent key={JSON.stringify([user?.id,user?.role,currentSchoolId,user?.school_access_level])}/>;
}

function SettingsContent(){
  const{user,currentSchoolId,refreshUser}=useAuth();
  const readOnly=user?.school_access_level==='view';
  const canEditSettings=canAct(user, 'settings:write');
  const canEditBranding=canEditSettings&&['admin','owner'].includes(user?.role??'');
  const canAddUser=canAct(user, 'settings:users-create');
  const canEditRoles=canAct(user, 'settings:roles-write');
  const admin=['admin','master','developer','owner'].includes(user?.role??'');
  const schoolLeadership=['admin','master','owner'].includes(user?.role??'');
  const[searchParams,setSearchParams]=useSearchParams();
  const requestedTab=searchParams.get('tab');
  const availableTabs=['account',
    ...(canAct(user, 'settings:school') ? ['school'] : []),
    ...(canAct(user, 'settings:users') ? ['users'] : []),
    ...(canAct(user, 'settings:roles') ? ['roles'] : []),
    ...(canAct(user, 'settings:sms-credits') ? ['integrations'] : []),
    ...(canAct(user, 'settings:security') ? ['security'] : []),
    ...(readOnly || user?.platform_owner_workspace ? [] : [
      ...(!admin || schoolLeadership ? ['approvals'] : []),
      ...(user?.school_governance_owner ? ['setup'] : []),
    ])];
  const tile:Record<string,string>={account:'meerkat',school:'subject-art',users:'elephant',roles:'subject-business',security:'no-access',integrations:'campus',approvals:'subject-writing',setup:'campus'}
  const tab=requestedTab&&availableTabs.includes(requestedTab)?requestedTab:'account';
  const[school,setSchool]=useState<Record<string,string>>({});
  const[security,setSecurity]=useState({session_timeout:1440,password_min_length:8});
  const[users,setUsers]=useState<Row[]>([]);
  const[readyTab,setReadyTab]=useState<string>();
  const[error,setError]=useState('');const[message,setMessage]=useState('');const[busy,setBusy]=useState(false);
  const activeSchool=useRef(currentSchoolId);activeSchool.current=currentSchoolId;
  const beginLoad=useRequestLease(String(currentSchoolId));
  const [logoDraft,setLogoDraft]=useState<File|null>();
  const [logoPalette,setLogoPalette]=useState<{source:File|string;palette:SchoolBranding|null}>();
  const [draftUrl,setDraftUrl]=useState<{file:File;url:string}>();
  const logoPreview=logoDraft===undefined?safeLogoUrl(school.logo):logoDraft&&draftUrl?.file===logoDraft?draftUrl.url:null;
  const paletteSource=logoDraft===undefined?school.logo:logoDraft;
  const detectedPalette=logoPalette?.source===paletteSource?logoPalette?.palette:undefined;
  const mode=brandingMode({mode:school.brand_mode as BrandingMode, logo:logoPreview??undefined,
    primary:school.brand_primary, secondary:school.brand_secondary, accent:school.brand_accent});
  const primary=(mode==='logo'?detectedPalette?.primary:mode==='school'?school.brand_primary:undefined)||'#1fb75e';
  const accent=(mode==='logo'?detectedPalette?.accent:mode==='school'?school.brand_accent:undefined)||primary;
  const [darkPreview,setDarkPreview]=useState(false);
  const palette=workspacePalette(primary,accent,darkPreview);

  useEffect(()=>{
    if(!logoDraft)return;
    const url=URL.createObjectURL(logoDraft);
    setDraftUrl({file:logoDraft,url});
    return ()=>URL.revokeObjectURL(url);
  },[logoDraft]);

  useEffect(()=>{
    if(!paletteSource)return;
    const controller=new AbortController();
    const pending=typeof paletteSource==='string'
      ?resolveLogoPalette(paletteSource,controller.signal)
      :paletteFromLogoFile(paletteSource,controller.signal);
    void pending.catch(():null=>null).then(palette=>{
      if(!controller.signal.aborted)setLogoPalette({source:paletteSource,palette});
    });
    return ()=>controller.abort();
  },[paletteSource]);
  const load=useCallback(async()=>{
    if(!admin||!currentSchoolId||!['school','security','users'].includes(tab))return;
    const lease=beginLoad('settings');
    setReadyTab(undefined);
    setError('');
    try {
      if(tab==='school'){
        const result=await api.getSchoolSettings(currentSchoolId,lease.signal);
        if(lease.current())setSchool(result.data as Record<string,string>);
      }else if(tab==='security'){
        const result=await api.getSecuritySettings(currentSchoolId,lease.signal);
        if(lease.current())setSecurity(result.data as typeof security);
      }else{
        const result=await api.get('/users?limit=100',{signal:lease.signal});
        if(lease.current())setUsers(rowsFrom(result));
      }
      if(lease.current())setReadyTab(tab);
    }catch(problem){
      if(lease.current())setError(problem instanceof Error?problem.message:'Unable to load settings');
    }finally{lease.finish();}
  },[admin,currentSchoolId,beginLoad,tab]);
  useEffect(()=>{void load();},[load]);

  async function save(e:React.FormEvent){
    e.preventDefault();
    if(busy)return;
    if(!canEditSettings||readyTab!==tab)return;
    const schoolId=currentSchoolId,submittedTab=tab,submittedSchool={...school},submittedSecurity={...security};
    setBusy(true);
    setError('');
    setMessage('');
    let logoSaved=false;
    try{
      if(submittedTab==='school'){
        if(canEditBranding&&logoDraft!==undefined){
          if(logoDraft)await api.uploadSchoolLogo(schoolId,logoDraft);
          else if(submittedSchool.logo)await api.deleteSchoolLogo(schoolId);
          logoSaved=true;
          if(activeSchool.current!==schoolId)return;
          setLogoDraft(undefined);
        }
        const keys=[...schoolFields.map(field=>field.key),'student_count','school_type',
          ...(canEditBranding?['checkin_low_mark','checkin_absences','brand_mode',...brandFields.filter(key=>submittedSchool[key])]:[]),
          ...schoolCapabilityNames.map(name=>`capability_${name}`).filter(key=>submittedSchool[key]!=null)];
        await api.updateSchoolSettings(schoolId,Object.fromEntries(keys.map(key=>[key,key==='brand_mode'?mode:submittedSchool[key]??''])));
        await refreshUser?.();
        if(activeSchool.current===schoolId)setMessage('School profile, branding and navigation defaults are now applied.');
      }else if(submittedTab==='security'){
        await api.updateSecuritySettings(schoolId,submittedSecurity);
        if(activeSchool.current===schoolId)setMessage('Security settings saved.');
      }
      if(activeSchool.current===schoolId)await load();
    }catch(problem){
      if(activeSchool.current===schoolId){
        if(logoSaved){
          await refreshUser?.();
          await load();
        }
        const detail=problem instanceof Error?problem.message:'Unable to save';
        setError(logoSaved?'The logo saved, but the school settings could not be saved. '+detail:detail);
      }
    }finally{setBusy(false);}
  }
  function stageLogo(file:File){
    if(busy||!canEditBranding||readyTab!=='school')return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)){setError('Upload a PNG, JPEG or WebP school logo.');return;}
    if(file.size>2*1024*1024){setError('School logo exceeds 2 MB.');return;}
    setError('');
    setMessage('');
    setLogoDraft(file);
    setSchool(current=>({...current,brand_mode:'logo'}));
  }

  const renderFields=(keys:string[])=>(keys.map(key=>schoolFields.find(field=>field.key===key)!).map(field=><div className={field.key==="address"?"sm:col-span-2":""} key={field.key}><Label htmlFor={'setting-'+field.key}>{field.label}</Label><Input id={'setting-'+field.key} value={school[field.key]??''} type={field.type} min={field.key==='year_founded'?1600:undefined} max={field.key==='year_founded'?new Date().getFullYear():undefined} required={'required' in field&&field.required} onChange={event=>setSchool(current=>({...current,[field.key]:event.target.value}))}/></div>));
  return <DashboardLayout><div className="space-y-6">
    <h1 className="text-3xl font-bold">Settings</h1>
    <nav data-tour="settings-content" className="flex flex-wrap gap-2 border-b pb-4">{availableTabs.map(item=><Button data-phase-action className="h-11 gap-2 rounded-xl px-3" key={item} disabled={busy} variant={tab===item?'default':'outline'} onClick={()=>{if(!busy){const next=new URLSearchParams(searchParams);next.set('tab',item);setSearchParams(next,{replace:true});setMessage('');setError('');}}}>
      <img alt="" className="h-6 w-6" src={'/online-campus/'+tile[item]+'.svg'}/>
      {item==='school'?'School':item[0].toUpperCase()+item.slice(1)}</Button>)}
      {canOpen(user,'/dashboard/subscriptions')&&<a href="/dashboard/subscriptions" className="flex items-center gap-2 rounded-xl border px-3 text-sm"><img className="h-6 w-6" src="/online-campus/subject-business.svg" alt=""/>Plan</a>}
      {availableTabs.includes('school')&&canEditSettings&&['admin','owner'].includes(user?.role??'')&&<Button variant="outline" className="h-11 gap-2 rounded-xl px-3" onClick={()=>setSearchParams({tab:'school',focus:'calendar'})}><img className="h-6 w-6" src="/online-campus/no-events.svg" alt=""/>Calendar</Button>}
    </nav>
    {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
    {tab==='account'&&<><DefaultSchoolSetting key={`${user?.id}:${currentSchoolId}`} schoolId={currentSchoolId} schoolName={user?.school_name}/><UserAccountSettings/></>}
    {tab==='school'&&readOnly&&<p role="status">Your membership in this school is read only. You can view the school profile.</p>}
    {['school','security','users'].includes(tab)&&readyTab!==tab&&!error&&<p role="status">Loading settings…</p>}
    {['school','security','users'].includes(tab)&&readyTab!==tab&&error&&
      <Button type="button" variant="outline" onClick={()=>void load()}>Retry loading settings</Button>}
    {tab==='school'&&readyTab===tab&&<form onSubmit={save}>
      <fieldset disabled={busy||!canEditSettings} className="grid min-w-0 gap-5 xl:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <section className="rounded-xl border bg-card p-5 shadow-sm">
            <h2 className="mb-4 font-semibold">School profile</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {renderFields(['name','registration_number'])}
      <div><Label htmlFor="setting-school-type">School type</Label><Select value={school.school_type??''} onValueChange={value=>setSchool(current=>({...current,school_type:value}))}><SelectTrigger id="setting-school-type"><SelectValue placeholder="Select school type"/></SelectTrigger><SelectContent>{schoolTypes.map(type=><SelectItem key={type} value={type}>{schoolTypeLabels[type]}</SelectItem>)}</SelectContent></Select><p className="mt-1 text-xs text-muted-foreground">Changes terminology and relevant defaults, never permissions.</p></div>      <div><Label htmlFor="setting-student-count">Approximate student count</Label><Select value={school.student_count??''} onValueChange={value=>setSchool(current=>({...current,student_count:value}))}><SelectTrigger id="setting-student-count"><SelectValue placeholder="Select a range"/></SelectTrigger><SelectContent>{['1-100','101-300','301-500','501-1000','1000+'].map(range=><SelectItem key={range} value={range}>{range}</SelectItem>)}</SelectContent></Select></div>
              {renderFields(['principal_name','year_founded'])}
            </div>
          </section>
          <section className="rounded-xl border bg-card p-5 shadow-sm">
            <h2 className="mb-4 font-semibold">Contact and location</h2>
            <div className="grid gap-4 sm:grid-cols-2">{renderFields(['email','phone','website','city','province','postal_code','address'])}</div>
          </section>
          <details className="rounded-xl border bg-card p-4" hidden={!canEditSettings}>
            <summary className="cursor-pointer font-medium">Fill in details from a school PDF</summary>
      {canEditSettings&&<PdfOnboardingReview onApply={draft=>{setSchool(current=>({...current,...draft}));setMessage('Suggestions applied to the form. Review them, then save when ready.');}}/>}
          </details>
        </div>
      <div className="min-w-0 space-y-5">
      <section className="min-w-0 space-y-4 rounded-xl border bg-card p-5 shadow-sm" aria-labelledby="school-branding-title"><div className="flex items-start gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Palette className="h-5 w-5"/></span><div><h2 id="school-branding-title" className="font-semibold">School branding</h2><p className="text-sm text-muted-foreground">Choose the colours everyone sees in this school workspace.</p></div></div>
        <label className="block space-y-2 text-sm"><span>Workspace colours</span><select className="block w-full rounded-md border bg-background p-2" value={mode} disabled={!canEditBranding} onChange={event=>setSchool(current=>({...current,brand_mode:event.target.value}))}>
          <option value="academixy">Academixy colours</option><option value="school">Custom school colours</option><option value="logo">Colours from school logo</option>
        </select></label>
        {mode!=='academixy'&&(paletteNeedsAdjustment(primary)||paletteNeedsAdjustment(accent))&&<p className="text-sm text-muted-foreground">Links and selected menu items use an adjusted shade for readable contrast.</p>}
        {mode==='logo'&&detectedPalette===null&&<p className="text-sm text-muted-foreground">This logo has no usable colours. The workspace will use Academixy green.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{brandFields.map(key=><div key={key}><Label htmlFor={'setting-'+key}>{key.replace('brand_','')} colour</Label><Input id={'setting-'+key} type="color" disabled={!canEditBranding||mode!=='school'} value={(mode==='logo'?detectedPalette?.[key.replace('brand_','') as 'primary'|'secondary'|'accent']:school[key])||'#1fb75e'} onChange={event=>setSchool(current=>({...current,[key]:event.target.value}))}/></div>)}</div>
        <div className="space-y-2">
          <Label htmlFor="setting-school-logo">School logo</Label>
          {canEditBranding&&<Input id="setting-school-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{const file=event.target.files?.[0];event.currentTarget.value='';if(file)stageLogo(file);}}/>}
          <p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 2 MB and 2048 × 2048 pixels. Save school settings to apply the preview.</p>
          {canEditBranding&&logoPreview&&<Button type="button" variant="outline" size="sm" onClick={()=>setLogoDraft(null)}>Remove school logo</Button>}
        </div>
        <div className="flex flex-wrap gap-2">
          {canEditBranding&&mode!=='academixy'&&primary!==accent&&<Button type="button" size="sm" variant="outline" onClick={()=>setSchool(current=>({...current,brand_mode:'school',brand_primary:accent,brand_accent:primary}))}>Swap main and accent</Button>}
          <Button type="button" size="sm" variant="outline" aria-pressed={darkPreview} onClick={()=>setDarkPreview(value=>!value)}>Preview dark mode</Button>
        </div>
        <div aria-label="School branding preview" className="grid overflow-hidden rounded-lg border sm:grid-cols-[7rem_1fr]" style={{backgroundColor:darkPreview?'#191919':'#fff',color:darkPreview?'#fff':'#191919'}}>
          <div className="space-y-3 bg-[#151515] p-3 text-white">
            <div className="flex min-w-0 items-center gap-2">{logoPreview?<img src={logoPreview} alt="School logo preview" className="h-8 w-8 rounded bg-white object-contain"/>:<Building2 className="h-6 w-6"/>}<span className="truncate text-xs">{school.name||'Your school'}</span></div>
            <span className="block rounded p-2 text-xs font-medium text-black" style={{backgroundColor:'hsl('+palette.menu+')'}}>Home</span>
          </div>
          <div className="space-y-3 p-3">
            <div className="space-y-2 rounded p-3" style={{backgroundColor:'hsl('+palette.banner+')'}}><p className="font-semibold">Welcome back</p><p className="text-sm">Next class at 09:00</p><span className="inline-block rounded px-2 py-1 text-sm" style={{backgroundColor:'hsl('+palette.button+')',color:'hsl('+palette['button-foreground']+')'}}>Open class</span></div>
            <div className="rounded p-3" style={{backgroundColor:'hsl('+palette.quiet+')'}}><p className="text-sm font-semibold">My timetable</p><p className="text-sm" style={{color:'hsl('+palette.link+')'}}>09:00 · Mathematics · Room 2</p></div>
          </div>
        </div>
      </section>
      {canEditBranding&&<fieldset className="min-w-0 space-y-3 rounded-xl border bg-card p-5">
        <legend>Teacher check-in alerts</legend>
        <p className="text-sm text-muted-foreground">Show a learner on their teacher’s home page when either threshold is reached. No messages are sent.</p>
        <Label className="block">Consecutive recorded absences<Input type="number" min={1} max={30} required value={school.checkin_absences??3} onChange={e=>setSchool({...school,checkin_absences:e.target.value})}/></Label>
        <Label className="block">Latest mark below (%)<Input type="number" min={0} max={100} required value={school.checkin_low_mark??40} onChange={e=>setSchool({...school,checkin_low_mark:e.target.value})}/></Label>
      </fieldset>}
      </div>
      <fieldset className="min-w-0 space-y-3 rounded-xl border bg-card p-5 xl:col-span-2"><legend className="px-1 font-medium">Show sections in the school menu</legend><p className="text-xs text-muted-foreground">Choose which sections appear in this school’s workspace. Save school settings to apply the changes to this school. Roles still control who can open each section.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{schoolCapabilityNames.map(name=>{const key=`capability_${name}`,type=isSchoolType(school.school_type)?school.school_type:null,defaults=defaultSchoolCapabilities(type),configured=school[key]===undefined?'':String(school[key]),checked=configured===''?defaults[name]:configured==='true'||configured==='1';return <label key={name} className="flex items-center gap-2"><input type="checkbox" checked={checked} onChange={event=>setSchool(current=>({...current,[key]:event.target.checked?'1':'0'}))}/>{capabilityLabels[name]}</label>;})}</div></fieldset>
      {canEditSettings&&<div className="flex justify-end xl:col-span-2"><Button disabled={busy||!school.school_type} type="submit">{busy?'Saving…':'Save school settings'}</Button></div>}
    </fieldset></form>}
    {tab==='school'&&readyTab===tab&&canEditSettings&&['admin','owner'].includes(user?.role??'')&&<div className="[&>section]:max-w-none" ref={node=>{if(node&&searchParams.get('focus')==='calendar')node.scrollIntoView({block:'start'})}}><AcademicCalendar key={String(currentSchoolId)}/></div>}
    {tab==='security'&&readyTab===tab&&<form className="space-y-4 max-w-xl" onSubmit={save}><fieldset disabled={busy||!canEditSettings} className="space-y-4"><div><Label htmlFor="session-timeout">Maximum session age (minutes)</Label><Input id="session-timeout" type="number" min={5} max={1440} value={security.session_timeout} onChange={event=>setSecurity(current=>({...current,session_timeout:Number(event.target.value)}))}/></div><div><Label htmlFor="password-length">Minimum new password length</Label><Input id="password-length" type="number" min={8} max={128} value={security.password_min_length} onChange={event=>setSecurity(current=>({...current,password_min_length:Number(event.target.value)}))}/></div>{canEditSettings&&<Button disabled={busy} type="submit">{busy?'Saving…':'Save security settings'}</Button>}</fieldset></form>}
    {tab==='roles'&&<RoleManagementPanel key={JSON.stringify([currentSchoolId,user?.id,user?.role,canEditRoles])} canManage={canEditRoles} canArchive={canAct(user,'settings:roles-archive')}/>}
    {tab==='integrations'&&!!currentSchoolId&&<SchoolSmsSetupPanel schoolId={Number(currentSchoolId)}/>}
    {tab==='approvals'&&<>{schoolLeadership && !user?.school_test_role_active && <GovernanceOnboarding/>}<SchoolGovernancePanel/></>}
    {tab==='setup'&&<SchoolGovernancePanel setup/>}
    {tab==='users'&&readyTab===tab&&<>{canEditRoles&&import.meta.env.VITE_SCHOOL_INVITATIONS_ENABLED==='true'&&<SchoolInviteForm key={`${user?.id}:${currentSchoolId}`}/>}{canAddUser&&<Button asChild><SchoolLink to="/dashboard/create-user">Create user</SchoolLink></Button>}<div className="overflow-x-auto"><table className="w-full"><thead><tr><th>Name</th><th>Email</th><th>Roles</th><th>Status</th><th>User code</th></tr></thead><tbody>{users.map(row=><tr key={String(row.id)}><td>{String(row.first_name)} {String(row.last_name)}</td><td>{String(row.email)}</td><td>{String(row.roles??'')}</td><td>{String(row.status)}</td><td>{String(row.user_code??'')}</td></tr>)}</tbody></table></div></>}
  </div></DashboardLayout>;
}
