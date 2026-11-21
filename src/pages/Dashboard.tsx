import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { rowsFrom, type Row } from '@/components/core/resourceRows';
import api from '@/lib/api';
import { useRequestLease } from '@/hooks/useRequestLease';
import {schoolTerminology} from '@/lib/schoolProfile';
export default function Dashboard(){
 const {user,currentSchoolId,currentViewRole}=useAuth();const token=api.getToken();
 const scope=JSON.stringify([user?.id,user?.role,currentSchoolId,currentViewRole,token]);
 return user&&token?<ScopedDashboard key={scope} scope={scope} token={token}/>:null;
}
function ScopedDashboard({scope,token}:{scope:string;token:string}){
 const{user,currentSchoolId,availableSchools,switchSchool}=useAuth();const[counts,setCounts]=useState<Record<string,number>>({});const[records,setRecords]=useState<Row[]>([]);const[error,setError]=useState('');const[loading,setLoading]=useState(true);
 const terms=schoolTerminology(user?.school_type);
 const begin=useRequestLease(scope);
 useEffect(()=>{
  const lease=begin();setCounts({});setRecords([]);setError('');setLoading(true);
  async function load(){try{
   if(['admin','master','developer','owner','teacher'].includes(user?.role??'')){
    const r=await api.get<{counts:Record<string,number>}>('/reports/core',{signal:lease.signal});
    if(lease.current()&&api.getToken()===token)setCounts(r.data.counts);
   }else{
    const path=user?.role==='staff'?'/tasks':user?.role==='driver'?'/drivers':'/students';
    const r=await api.get(path+'?limit=100',{signal:lease.signal});const rows=rowsFrom(r);
    if(lease.current()&&api.getToken()===token){setRecords(rows);setCounts({[user?.role==='staff'?'visible_tasks':user?.role==='driver'?'driver_profiles':'linked_students']:rows.length});}
   }
  }catch(e){if(lease.current()&&api.getToken()===token){setCounts({});setRecords([]);setError(e instanceof Error?e.message:'Unable to load dashboard');}}
  finally{if(lease.current())setLoading(false);lease.finish();}}
  void load();return()=>lease.cancel();
 },[begin,user?.role,token]);
 const links=user?.role==='driver'?[['My profile','driver-profile']]:user?.role==='staff'?[['My profile','staff-profile'],['Tasks','tasks'],['Library','library'],['Transport','transport'],['Settings','settings']]:[[terms.learnerPlural,'students'],[terms.classPlural,'classes'],['Assignments','assignments'],['Attendance','attendance'],['Grades','grades'],['Events','events'],['Library','library'],['Settings','settings']];
 const countLabel=(key:string)=>key==='students'||key==='linked_students'?terms.learnerPlural:key==='classes'?terms.classPlural:key==='subjects'?terms.subjectPlural:key.replace(/_/g,' ');
 return <DashboardLayout><div className="space-y-6"><div className="flex flex-wrap justify-between gap-4"><div><h1 className="text-3xl font-bold">Dashboard</h1><p>Welcome, {user?.first_name}. Current school: {availableSchools.find(s=>s.id===currentSchoolId)?.name??currentSchoolId}</p></div>{availableSchools.length>1&&<select aria-label="Current school" className="border rounded p-2 bg-background" value={currentSchoolId} onChange={e=>void switchSchool(Number(e.target.value))}>{availableSchools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}</div>{loading&&<p role="status">Loading school data…</p>}{error&&<p role="alert">{error}</p>}<div className="grid grid-cols-2 md:grid-cols-4 gap-4">{Object.entries(counts).map(([key,value])=><div className="p-5 border rounded-lg" key={key}><p className="capitalize">{countLabel(key)}</p><strong className="text-3xl">{value}</strong></div>)}</div><nav className="grid grid-cols-2 md:grid-cols-4 gap-3">{links.map(([title,path])=><Link key={path} className="p-4 rounded-lg border hover:bg-muted" to={'/dashboard/'+path}>{title}</Link>)}</nav>{records.length>0&&<ul className="space-y-2">{records.map(row=><li className="p-3 border rounded" key={String(row.id)}>{String(row.title??`${row.first_name??''} ${row.last_name??''}`)} {row.class_name?String(row.class_name):''}</li>)}</ul>}</div></DashboardLayout>;
}
