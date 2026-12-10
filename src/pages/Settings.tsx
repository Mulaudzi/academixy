import { canAct } from '@/config/navigationAccess';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {UserAccountSettings} from '@/components/settings/UserAccountSettings';
import {PdfOnboardingReview} from '@/components/settings/PdfOnboardingReview';
import {RoleManagementPanel} from '@/components/settings/RoleManagementPanel';
import {SchoolGovernancePanel} from '@/components/settings/SchoolGovernancePanel';
import {InvoicesIntegrationPanel} from '@/components/settings/InvoicesIntegrationPanel';
import {AddUserModal} from '@/components/modals/AddUserModal';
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
import {foregroundForHex} from '@/lib/branding';
import {Building2,ImagePlus,Palette} from 'lucide-react';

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
  if (user?.school_test_role_active) {
    return <DashboardLayout><p role="status">Exit the read-only school test role to manage your school profile.</p></DashboardLayout>;
  }
  return <SettingsContent key={JSON.stringify([user?.id,user?.role,currentSchoolId,user?.school_access_level])}/>;
}

function SettingsContent(){
  const{user,currentSchoolId,refreshUser}=useAuth();
  const readOnly=user?.school_access_level==='view';
  const canEditSettings=canAct(user, 'settings:write');
  const canAddUser=canAct(user, 'settings:users-create');
  const canEditRoles=canAct(user, 'settings:roles-write');
  const admin=['admin','master','developer','owner'].includes(user?.role??'');
  const schoolLeadership=['admin','master','owner'].includes(user?.role??'');
  const invoicesIntegrationEnabled=import.meta.env.VITE_INVOICES_INTEGRATION_ENABLED==='true';
  const[searchParams,setSearchParams]=useSearchParams();
  const requestedTab=searchParams.get('tab');
  const availableTabs=['account',
    ...(canAct(user, 'settings:school') ? ['school'] : []),
    ...(canAct(user, 'settings:users') ? ['users'] : []),
    ...(canAct(user, 'settings:roles') ? ['roles'] : []),
    ...(canAct(user, 'settings:security') ? ['security'] : []),
    ...(readOnly ? [] : [
      ...(!admin || schoolLeadership ? ['approvals'] : []),
      ...(user?.role==='owner' ? ['setup'] : []),
      ...(schoolLeadership&&invoicesIntegrationEnabled ? ['integrations'] : []),
    ])];
  const tab=requestedTab&&availableTabs.includes(requestedTab)?requestedTab:'account';
  const[school,setSchool]=useState<Record<string,string>>({});
  const[security,setSecurity]=useState({session_timeout:1440,password_min_length:8});
  const[users,setUsers]=useState<Row[]>([]);
  const[readyTab,setReadyTab]=useState<string>();
  const[error,setError]=useState('');const[message,setMessage]=useState('');const[busy,setBusy]=useState(false);const[add,setAdd]=useState(false);
  const activeSchool=useRef(currentSchoolId);activeSchool.current=currentSchoolId;
  const beginLoad=useRequestLease(String(currentSchoolId));
  const logoPreview=safeLogoUrl(school.logo),primary=school.brand_primary||'#5520a8',primaryText=foregroundForHex(primary);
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
    try{
      if(submittedTab==='school'){
        const keys=[...schoolFields.map(field=>field.key),'student_count','school_type',
          ...brandFields.filter(key=>submittedSchool[key]),
          ...schoolCapabilityNames.map(name=>`capability_${name}`).filter(key=>submittedSchool[key]!=null)];
        await api.updateSchoolSettings(schoolId,Object.fromEntries(keys.map(key=>[key,submittedSchool[key]??''])));
        await refreshUser?.();
        if(activeSchool.current===schoolId)setMessage('School profile, branding and navigation defaults are now applied.');
      }else if(submittedTab==='security'){
        await api.updateSecuritySettings(schoolId,submittedSecurity);
        if(activeSchool.current===schoolId)setMessage('Security settings saved.');
      }
      if(activeSchool.current===schoolId)await load();
    }catch(problem){
      if(activeSchool.current===schoolId)setError(problem instanceof Error?problem.message:'Unable to save');
    }finally{setBusy(false);}
  }
  async function uploadLogo(file:File){if(busy||!canEditSettings||readyTab!=='school')return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)){setError('Upload a PNG, JPEG or WebP school logo.');return;}if(file.size>2*1024*1024){setError('School logo exceeds 2 MB.');return;}const schoolId=currentSchoolId;setBusy(true);setError('');setMessage('');try{await api.uploadSchoolLogo(schoolId,file);if(activeSchool.current===schoolId){await refreshUser?.();setMessage('School logo uploaded.');await load();}}catch(problem){if(activeSchool.current===schoolId)setError(problem instanceof Error?problem.message:'Unable to upload school logo');}finally{setBusy(false);}}
  async function removeLogo(){if(busy||!canEditSettings||readyTab!=='school'||!school.logo)return;const schoolId=currentSchoolId;setBusy(true);setError('');setMessage('');try{await api.deleteSchoolLogo(schoolId);if(activeSchool.current===schoolId){await refreshUser?.();setMessage('School logo removed.');await load();}}catch(problem){if(activeSchool.current===schoolId)setError(problem instanceof Error?problem.message:'Unable to remove school logo');}finally{setBusy(false);}}

  return <DashboardLayout><div className="space-y-6">
    <h1 className="text-3xl font-bold">Settings</h1>
    <nav data-tour="settings-content" className="flex flex-wrap gap-2">{availableTabs.map(item=><Button key={item} disabled={busy} variant={tab===item?'default':'outline'} onClick={()=>{if(!busy){const next=new URLSearchParams(searchParams);next.set('tab',item);setSearchParams(next,{replace:true});setMessage('');setError('');}}}>{item[0].toUpperCase()+item.slice(1)}</Button>)}</nav>
    {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
    {tab==='account'&&<><DefaultSchoolSetting key={`${user?.id}:${currentSchoolId}`} schoolId={currentSchoolId} schoolName={user?.school_name}/><UserAccountSettings/></>}
    {tab==='school'&&readOnly&&<p role="status">Your membership in this school is read only. You can view the school profile.</p>}
    {['school','security','users'].includes(tab)&&readyTab!==tab&&!error&&<p role="status">Loading settings…</p>}
    {['school','security','users'].includes(tab)&&readyTab!==tab&&error&&
      <Button type="button" variant="outline" onClick={()=>void load()}>Retry loading settings</Button>}
    {tab==='school'&&readyTab===tab&&<form className="space-y-4 max-w-xl" onSubmit={save}><fieldset disabled={busy||!canEditSettings} className="space-y-4">
      {canEditSettings&&<PdfOnboardingReview onApply={draft=>{setSchool(current=>({...current,...draft}));setMessage('Suggestions applied to the form. Review them, then save when ready.');}}/>}
      <div><Label htmlFor="setting-school-type">School type</Label><Select value={school.school_type??''} onValueChange={value=>setSchool(current=>({...current,school_type:value}))}><SelectTrigger id="setting-school-type"><SelectValue placeholder="Select school type"/></SelectTrigger><SelectContent>{schoolTypes.map(type=><SelectItem key={type} value={type}>{schoolTypeLabels[type]}</SelectItem>)}</SelectContent></Select><p className="mt-1 text-xs text-muted-foreground">Changes terminology and relevant defaults, never permissions.</p></div>
      {schoolFields.map(field=><div key={field.key}><Label htmlFor={'setting-'+field.key}>{field.label}</Label><Input id={'setting-'+field.key} value={school[field.key]??''} type={field.type} min={field.key==='year_founded'?1600:undefined} max={field.key==='year_founded'?new Date().getFullYear():undefined} required={'required' in field&&field.required} onChange={event=>setSchool(current=>({...current,[field.key]:event.target.value}))}/></div>)}
      <div><Label htmlFor="setting-student-count">Approximate student count</Label><Select value={school.student_count??''} onValueChange={value=>setSchool(current=>({...current,student_count:value}))}><SelectTrigger id="setting-student-count"><SelectValue placeholder="Select a range"/></SelectTrigger><SelectContent>{['1-100','101-300','301-500','501-1000','1000+'].map(range=><SelectItem key={range} value={range}>{range}</SelectItem>)}</SelectContent></Select></div>
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm" aria-labelledby="school-branding-title"><div className="flex items-start gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Palette className="h-5 w-5"/></span><div><h2 id="school-branding-title" className="font-semibold">School branding</h2><p className="text-sm text-muted-foreground">Place your school logo and colours alongside Academixy throughout the workspace.</p></div></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{brandFields.map(key=><div key={key}><Label htmlFor={'setting-'+key}>{key.replace('brand_','')} colour</Label><Input id={'setting-'+key} type="color" value={school[key]||'#5520a8'} onChange={event=>setSchool(current=>({...current,[key]:event.target.value}))}/></div>)}</div>
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center"><div className="space-y-2"><Label htmlFor="setting-school-logo">School logo</Label>{canEditSettings&&<Input id="setting-school-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{const file=event.target.files?.[0];event.currentTarget.value='';if(file)void uploadLogo(file);}}/>}<p className="text-xs text-muted-foreground">PNG, JPEG or WebP; maximum 2 MB and 2048 × 2048 pixels. The uploaded image is normalized and stored outside the public web root.</p>{canEditSettings&&school.logo&&<Button type="button" variant="outline" size="sm" onClick={()=>void removeLogo()}>Remove school logo</Button>}</div><div className="flex h-28 w-36 items-center justify-center overflow-hidden rounded-xl border border-dashed bg-muted/40">{logoPreview?<img key={logoPreview} src={logoPreview} alt="School logo preview" referrerPolicy="no-referrer" className="h-full w-full object-contain p-3" onError={event=>{event.currentTarget.hidden=true;}}/>:<div className="text-center text-muted-foreground"><ImagePlus className="mx-auto mb-1 h-7 w-7"/><span className="text-xs">Add logo</span></div>}</div></div>
        <div aria-label="Co-branding preview" className="overflow-hidden rounded-lg border"><div className="flex items-center gap-3 p-4" style={{backgroundColor:primary,color:primaryText?`hsl(${primaryText})`:undefined}}>{logoPreview?<img key={logoPreview} src={logoPreview} alt="School logo preview" referrerPolicy="no-referrer" className="h-12 w-12 rounded bg-white object-contain" onError={event=>{event.currentTarget.hidden=true;}}/>:<span className="rounded bg-white/90 p-2 text-primary"><Building2 className="h-7 w-7"/></span>}<div><p className="font-semibold">Academixy</p><p className="text-sm">{school.name||'Your school'} co-branding preview</p></div></div>{school.logo&&!logoPreview&&<p role="alert" className="p-3 text-sm text-destructive">The saved logo is unavailable. Upload a replacement.</p>}</div>
      </section>
      <fieldset className="space-y-2 rounded border p-4"><legend className="px-1 font-medium">Visible workflow areas</legend><p className="text-xs text-muted-foreground">School type chooses sensible defaults. These switches only personalize navigation; they never grant or remove permission.</p>{schoolCapabilityNames.map(name=>{const key=`capability_${name}`,type=isSchoolType(school.school_type)?school.school_type:null,defaults=defaultSchoolCapabilities(type),configured=school[key]===undefined?'':String(school[key]),checked=configured===''?defaults[name]:configured==='true'||configured==='1';return <label key={name} className="flex items-center gap-2"><input type="checkbox" checked={checked} onChange={event=>setSchool(current=>({...current,[key]:event.target.checked?'1':'0'}))}/>{capabilityLabels[name]}</label>;})}</fieldset>
      <p className="text-xs text-muted-foreground">Academixy remains co-branded. Custom CSS is not accepted.</p>{canEditSettings&&<Button disabled={busy||!school.school_type} type="submit">{busy?'Saving…':'Save school settings'}</Button>}
    </fieldset></form>}
    {tab==='security'&&readyTab===tab&&<form className="space-y-4 max-w-xl" onSubmit={save}><fieldset disabled={busy||!canEditSettings} className="space-y-4"><div><Label htmlFor="session-timeout">Maximum session age (minutes)</Label><Input id="session-timeout" type="number" min={5} max={1440} value={security.session_timeout} onChange={event=>setSecurity(current=>({...current,session_timeout:Number(event.target.value)}))}/></div><div><Label htmlFor="password-length">Minimum new password length</Label><Input id="password-length" type="number" min={8} max={128} value={security.password_min_length} onChange={event=>setSecurity(current=>({...current,password_min_length:Number(event.target.value)}))}/></div>{canEditSettings&&<Button disabled={busy} type="submit">{busy?'Saving…':'Save security settings'}</Button>}</fieldset></form>}
    {tab==='roles'&&<RoleManagementPanel canManage={canEditRoles}/>}
    {tab==='approvals'&&<SchoolGovernancePanel/>}
    {tab==='setup'&&<SchoolGovernancePanel setup/>}
    {tab==='integrations'&&schoolLeadership&&invoicesIntegrationEnabled&&<InvoicesIntegrationPanel key={`${currentSchoolId}:${user?.id??0}`}/>}
    {tab==='users'&&readyTab===tab&&<>{canEditRoles&&import.meta.env.VITE_SCHOOL_INVITATIONS_ENABLED==='true'&&<SchoolInviteForm key={`${user?.id}:${currentSchoolId}`}/>}{canAddUser&&<Button onClick={()=>setAdd(true)}>Add user</Button>}<table className="w-full"><thead><tr><th>Name</th><th>Email</th><th>Roles</th><th>Status</th><th>User code</th></tr></thead><tbody>{users.map(row=><tr key={String(row.id)}><td>{String(row.first_name)} {String(row.last_name)}</td><td>{String(row.email)}</td><td>{String(row.roles??'')}</td><td>{String(row.status)}</td><td>{String(row.user_code??'')}</td></tr>)}</tbody></table>{canAddUser&&<AddUserModal isOpen={add} onClose={()=>setAdd(false)} onSuccess={()=>void load()}/>}</>}
  </div></DashboardLayout>;
}
