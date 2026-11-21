import {useCallback,useEffect,useMemo,useState} from 'react';
import {CheckCircle2,Circle,FileSpreadsheet,FileText,GraduationCap,Palette,RefreshCw,School,Users} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Progress} from '@/components/ui/progress';
import {PageErrorBoundary} from '@/components/errors/PageErrorBoundary';
import {PageLoadingFallback} from '@/components/errors/PageLoadingFallback';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import api from '@/lib/api';

type Settings=Record<string,string>;
type ChecklistItem={title:string;description:string;complete:boolean;action:string;href:string;icon:typeof School};
const present=(value:string|undefined)=>Boolean(value?.trim());
const colour=(value:string|undefined)=>/^#[0-9a-f]{6}$/i.test(value??'');

export default function ProfileSetup(){
 const{user,currentSchoolId}=useAuth(),navigate=useNavigate(),beginLoad=useRequestLease(String(currentSchoolId));
 const[settings,setSettings]=useState<Settings>({}),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const leadership=['admin','master','developer','owner'].includes(user?.role??'');
 const load=useCallback(async()=>{if(!leadership){setLoading(false);return;}const lease=beginLoad('profile-setup');setLoading(true);setError('');try{const response=await api.getSchoolSettings(currentSchoolId,lease.signal);if(lease.current())setSettings(response.data as Settings);}catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Unable to load school setup');}finally{if(lease.current())setLoading(false);lease.finish();}},[beginLoad,currentSchoolId,leadership]);
 useEffect(()=>{void load();},[load]);
 const items=useMemo<ChecklistItem[]>(()=>[
  {title:'Choose the school type',description:'Personalises terminology and recommended workflow areas without changing permissions.',complete:present(settings.school_type),action:'Review school type',href:'/dashboard/settings?tab=school',icon:GraduationCap},
  {title:'Complete school identity',description:'Add the registered name, registration number and principal or institutional head.',complete:['name','registration_number','principal_name'].every(key=>present(settings[key])),action:'Complete identity',href:'/dashboard/settings?tab=school',icon:School},
  {title:'Complete contact details',description:'Add an email, phone number and physical address for the institution.',complete:['email','phone','address'].every(key=>present(settings[key])),action:'Complete contacts',href:'/dashboard/settings?tab=school',icon:Users},
  {title:'Apply co-branding',description:'Add the school logo and choose primary, secondary and accent colours. Academixy branding remains visible.',complete:present(settings.logo)&&['brand_primary','brand_secondary','brand_accent'].every(key=>colour(settings[key])),action:'Configure branding',href:'/dashboard/settings?tab=school',icon:Palette},
 ],[settings]);
 const completed=items.filter(item=>item.complete).length,progress=Math.round(completed/items.length*100);
 if(loading)return <PageLoadingFallback title="School setup"/>;
 return <PageErrorBoundary pageName="Profile Setup"><DashboardLayout><div className="space-y-6">
  <div><h1 className="text-3xl font-bold">School setup</h1><p className="mt-1 text-muted-foreground">A live checklist based on saved information for the active school.</p></div>
  {!leadership&&<Card><CardContent className="p-6"><p role="alert">Only school leadership can review or change institutional setup.</p></CardContent></Card>}
  {leadership&&<>
   {error&&<div role="alert" className="flex items-center justify-between gap-4 rounded border border-destructive/40 p-4"><span>{error}</span><Button variant="outline" onClick={()=>void load()}><RefreshCw className="mr-2 h-4 w-4"/>Retry</Button></div>}
   <Card><CardContent className="space-y-3 p-6"><div className="flex items-end justify-between"><div><p className="text-sm text-muted-foreground">Saved profile completion</p><p className="text-3xl font-bold">{progress}%</p></div><p className="text-sm text-muted-foreground">{completed} of {items.length} required areas</p></div><Progress value={progress}/><p className="text-xs text-muted-foreground">This score reflects saved profile data only. It does not unlock permissions, billing or premium features.</p></CardContent></Card>
   <div className="grid gap-4 md:grid-cols-2">{items.map(item=><Card key={item.title}><CardContent className="flex h-full gap-4 p-5">{item.complete?<CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-success"/>:<Circle className="mt-1 h-6 w-6 shrink-0 text-muted-foreground"/>}<div className="flex flex-1 flex-col"><div className="mb-2 flex items-center gap-2"><item.icon className="h-4 w-4"/><h2 className="font-semibold">{item.title}</h2></div><p className="mb-4 text-sm text-muted-foreground">{item.description}</p><Button className="mt-auto self-start" variant={item.complete?'outline':'default'} onClick={()=>navigate(item.href)}>{item.complete?'Review':item.action}</Button></div></CardContent></Card>)}</div>
   <section className="space-y-3"><h2 className="text-xl font-semibold">Reduce setup work</h2><div className="grid gap-4 md:grid-cols-3"><Card><CardContent className="space-y-3 p-5"><FileText className="h-6 w-6"/><h3 className="font-semibold">Prefill from a PDF</h3><p className="text-sm text-muted-foreground">Extract supported school-profile suggestions in the browser, review every field, then save explicitly.</p><Button variant="outline" onClick={()=>navigate('/dashboard/settings?tab=school')}>Review a school PDF</Button></CardContent></Card><Card><CardContent className="space-y-3 p-5"><FileSpreadsheet className="h-6 w-6"/><h3 className="font-semibold">Import school records</h3><p className="text-sm text-muted-foreground">Preview and validate CSV, Excel or structured PDF directories before any records are committed.</p><Button variant="outline" onClick={()=>navigate('/dashboard/people-import')}>Open data import</Button></CardContent></Card><Card><CardContent className="space-y-3 p-5"><GraduationCap className="h-6 w-6"/><h3 className="font-semibold">Follow guided tutorials</h3><p className="text-sm text-muted-foreground">Start an interactive guide that keeps its context while you move through the application.</p><Button variant="outline" onClick={()=>navigate('/communications/onboarding')}>Open tutorials</Button></CardContent></Card></div></section>
  </>}
 </div></DashboardLayout></PageErrorBoundary>;
}
