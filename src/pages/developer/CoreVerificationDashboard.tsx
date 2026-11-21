import {useCallback,useEffect,useState} from 'react';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Button} from '@/components/ui/button';
import api from '@/lib/api';
interface Evidence {environment:string;scope:string;suites:{name:string;recorded_at?:string;status?:string;results:{name:string;status:string}[]}[]}
export default function CoreVerificationDashboard(){
 const[data,setData]=useState<Evidence|null>(null);const[error,setError]=useState('');const[loading,setLoading]=useState(false);
 const load=useCallback(async()=>{setLoading(true);setError('');try{setData((await api.get<Evidence>('/test/core-verification')).data);}catch(e){setError(e instanceof Error?e.message:'Unable to load verification evidence');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 return <DashboardLayout><div className="space-y-6"><h1 className="text-3xl font-bold">Core verification</h1><p>Recorded results from the local API and browser checks. A recorded pass covers its named check at the displayed time. Accounting, communications and production acceptance are excluded.</p><p>Run <code>node scripts/local/verify-core.mjs</code> from the local project to produce fresh evidence.</p><Button disabled={loading} onClick={()=>void load()}>Refresh recorded results</Button>{error&&<p role="alert" className="text-destructive">{error}</p>}{data?.suites.map(suite=><section key={suite.name} className="border rounded-lg p-4 space-y-2"><h2 className="text-lg font-semibold">{suite.name}</h2><p>{suite.recorded_at?new Date(suite.recorded_at).toLocaleString():'No recorded run'}</p><p>{suite.results.filter(r=>r.status==='PASS').length} passed; {suite.results.filter(r=>r.status==='FAIL').length} failed</p><details><summary>Checks</summary><ul>{suite.results.map((r,i)=><li key={i} className={r.status==='FAIL'?'text-destructive':''}>{r.status}: {r.name}</li>)}</ul></details></section>)}</div></DashboardLayout>;
}
