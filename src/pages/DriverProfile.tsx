import {useEffect,useState} from 'react';
import {useParams,Link} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import api from '@/lib/api';
import type {Row} from '@/components/core/ResourcePage';
import {PrivateDocuments} from '@/components/core/PrivateDocuments';
export default function DriverProfile(){
 const{id}=useParams();const[driver,setDriver]=useState<Row|null>(null);const[error,setError]=useState('');
 useEffect(()=>{setError('');setDriver(null);api.get<Row>('/drivers/'+id).then(r=>setDriver(r.data)).catch(e=>setError(e instanceof Error?e.message:'Unable to load driver'));},[id]);
 const fields=[['first_name','First name'],['last_name','Last name'],['email','Email'],['phone','Phone'],['license_number','License number'],['license_expiry_date','License expiry'],['employment_status','Employment status'],['blood_type','Blood type'],['emergency_contact_name','Emergency contact'],['emergency_contact_phone','Emergency phone']];
 return <DashboardLayout><div className="space-y-6"><Link className="underline" to="/dashboard/drivers">Driver register</Link><h1 className="text-3xl font-bold">Driver profile</h1>{error&&<p role="alert" className="text-destructive">{error}</p>}{!driver&&!error&&<p role="status">Loading driver...</p>}{driver&&<><dl className="grid gap-4 sm:grid-cols-2 border rounded-lg p-4">{fields.map(([key,label])=><div key={key}><dt className="text-sm text-muted-foreground">{label}</dt><dd>{String(driver[key]??'Not recorded')}</dd></div>)}</dl><PrivateDocuments entityType="driver" entityId={Number(driver.id)}/></>}</div></DashboardLayout>;
}
