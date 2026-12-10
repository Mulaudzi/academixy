import {useEffect,useState} from 'react';
import {useParams,Link} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import api from '@/lib/api';
import type {Row} from '@/components/core/resourceRows';
import {PrivateDocuments} from '@/components/core/PrivateDocuments';
import {DriverIncidents} from '@/components/transportation/DriverIncidents';
import {useAuth} from '@/contexts/AuthContext';
import {canAct} from '@/config/navigationAccess';
import {useRequestLease} from '@/hooks/useRequestLease';
export default function DriverProfile(){
 const {id}=useParams();
 const {user}=useAuth();
 const scope=JSON.stringify([user?.id,user?.school_id,user?.role,user?.school_test_role_active,id]);
 const begin=useRequestLease(scope);
 const [result,setResult]=useState<{scope:string; driver?:Row; error?:string}>();
 const driver=result?.scope===scope ? result.driver : undefined;
 const error=result?.scope===scope ? result.error : undefined;
 useEffect(()=>{
   const lease=begin();
   const token=api.getToken();
   api.get<Row>('/drivers/'+id,{signal:lease.signal}).then(response=>{
     if(lease.current()&&api.getToken()===token) setResult({scope,driver:response.data});
   }).catch(problem=>{
     if(lease.current()&&api.getToken()===token) setResult({scope,error:problem instanceof Error?problem.message:'Unable to load driver'});
   }).finally(lease.finish);
   return lease.cancel;
 },[id,scope,begin]);
 const fields=[['first_name','First name'],['last_name','Last name'],['email','Email'],['phone','Phone'],['license_number','License number'],['license_expiry_date','License expiry'],['employment_status','Employment status'],['blood_type','Blood type'],['emergency_contact_name','Emergency contact'],['emergency_contact_phone','Emergency phone']];
 return <DashboardLayout><div className="space-y-6"><Link className="underline" to="/dashboard/drivers">Driver register</Link><h1 className="text-3xl font-bold">Driver profile</h1>{error&&<p role="alert" className="text-destructive">{error}</p>}{!driver&&!error&&<p role="status">Loading driver...</p>}{driver&&<><dl className="grid gap-4 sm:grid-cols-2 border rounded-lg p-4">{fields.map(([key,label])=><div key={key}><dt className="text-sm text-muted-foreground">{label}</dt><dd>{String(driver[key]??'Not recorded')}</dd></div>)}</dl>{canAct(user,'driver-incidents:view')&&<DriverIncidents key={scope} scope={scope} driverId={Number(driver.id)} canReport={canAct(user,'driver-incidents:report')}/>}<PrivateDocuments entityType="driver" entityId={Number(driver.id)}/></>}</div></DashboardLayout>;
}
