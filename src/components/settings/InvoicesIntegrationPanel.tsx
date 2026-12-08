import { useConfirmAction } from "@/components/ui/confirm-action";
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Alert,AlertDescription,AlertTitle} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '@/components/ui/card';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import api,{ApiError} from '@/lib/api';
import {AlertCircle,CheckCircle2,FileText,Link2,RefreshCw,Unlink} from 'lucide-react';

type ConnectionStatus='DISABLED'|'DISCONNECTED'|'ACTIVE'|'EXPIRED'|'REVOKED'|'ERROR';
type Status={status:ConnectionStatus;connection_id?:string;external_organization?:string;company?:{reference:string;name:string;currency:string};expires_epoch?:number;last_verified_at?:string|null};
type InvoiceDocument={id:string;invoice_number:string;document_type:string;date:string;due_date:string|null;status:string;currency:string;total:string};
type Documents={data:InvoiceDocument[];limit:number;next_cursor:string|null};

const statusCopy:Record<ConnectionStatus,string>={
  DISABLED:'The Invoices connector is disabled for this environment.',
  DISCONNECTED:'This school has not connected an Invoices workspace.',
  ACTIVE:'The selected Invoices workspace is connected for this short session.',
  EXPIRED:'The five-minute connection expired. Reconnect to view selected documents.',
  REVOKED:'The connection was revoked. Reconnect only if the school still needs access.',
  ERROR:'The connection failed authority verification and must be reconnected.',
};

function idempotencyKey(){const bytes=crypto.getRandomValues(new Uint8Array(24));return `AcademixyInvoices_${Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('')}`;}

export function InvoicesIntegrationPanel(){
  const confirmAction = useConfirmAction();
  const{user,currentSchoolId}=useAuth();
  const leadership=['owner','admin','master'].includes(user?.role??'');
  const begin=useRequestLease(`invoices:${currentSchoolId}:${user?.id??0}`);
  const[status,setStatus]=useState<Status|null>(null),[documents,setDocuments]=useState<InvoiceDocument[]>([]),[cursor,setCursor]=useState<string|null>(null);
  const[loading,setLoading]=useState(true),[working,setWorking]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const mutation=useRef(false);
  const volatileIdempotency=useRef<string|null>(null);
  const volatileExpectedRequest=useRef<string|null>(null);
  const livePanel=useRef(false);
  const storageKey=useMemo(()=>`academixy:invoices-connect:${currentSchoolId}:${user?.id??0}:connect-v1`,[currentSchoolId,user?.id]);
  const expectedRequestKey=`${storageKey}:expected-request`;
  useLayoutEffect(()=>{livePanel.current=true;return()=>{livePanel.current=false;};},[]);

  const readPendingKey=useCallback(()=>{try{return sessionStorage.getItem(storageKey)??volatileIdempotency.current;}catch{return volatileIdempotency.current;}},[storageKey]);
  const savePendingKey=useCallback((key:string)=>{volatileIdempotency.current=key;try{sessionStorage.setItem(storageKey,key);}catch{/* Volatile same-page retry remains available. */}},[storageKey]);
  const clearPendingKey=useCallback(()=>{volatileIdempotency.current=null;try{sessionStorage.removeItem(storageKey);}catch{/* Storage may be disabled. */}},[storageKey]);
  const saveExpectedRequest=useCallback((requestId:string)=>{volatileExpectedRequest.current=requestId;try{sessionStorage.setItem(expectedRequestKey,requestId);}catch{/* Callback cleanup can safely fall back to a later terminal retry. */}},[expectedRequestKey]);
  const clearExpectedRequest=useCallback(()=>{volatileExpectedRequest.current=null;try{sessionStorage.removeItem(expectedRequestKey);}catch{/* Storage may be disabled. */}},[expectedRequestKey]);
  useLayoutEffect(()=>{const url=new URL(window.location.href),result=url.searchParams.get('invoices'),requestId=url.searchParams.get('invoice_request');if(!result)return;let expected=volatileExpectedRequest.current;try{expected=sessionStorage.getItem(expectedRequestKey)??expected;}catch{/* A blocked store cannot prove callback ownership. */}if(requestId&&expected===requestId){clearPendingKey();clearExpectedRequest();}url.searchParams.delete('invoices');url.searchParams.delete('invoice_request');window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);},[clearExpectedRequest,clearPendingKey,expectedRequestKey]);

  const load=useCallback(async()=>{if(!leadership){setLoading(false);return;}const lease=begin('status'),token=api.getToken(),current=()=>livePanel.current&&lease.current()&&api.getToken()===token;setLoading(true);setError('');try{const response=await api.get<Status>('/integrations/invoices/status',{signal:lease.signal});if(!current())return;setStatus(response.data);if(response.data.status==='ACTIVE'){const result=await api.get<Documents>('/integrations/invoices/documents?limit=50',{signal:lease.signal});if(!current())return;setDocuments(result.data.data);setCursor(result.data.next_cursor);}else{setDocuments([]);setCursor(null);}}catch(problem){if(current()){setStatus(null);setDocuments([]);setCursor(null);setError(problem instanceof ApiError&&problem.status===503?'Invoices could not be verified right now. Nothing was treated as connected; try again when the service is available.':problem instanceof Error?problem.message:'Unable to load the Invoices connection.');}}finally{if(current())setLoading(false);lease.finish();}},[begin,leadership]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{if(status?.status!=='ACTIVE'||!status.expires_epoch)return;const expire=()=>{setStatus(current=>current?.status==='ACTIVE'?{...current,status:'EXPIRED'}:current);setDocuments([]);setCursor(null);};const remaining=status.expires_epoch*1000-Date.now();if(remaining<=0){expire();return;}const timer=window.setTimeout(expire,Math.min(remaining,2_147_000_000));return()=>window.clearTimeout(timer);},[status?.expires_epoch,status?.status]);

  async function connect(){if(mutation.current||!leadership)return;mutation.current=true;const lease=begin('connect'),token=api.getToken(),current=()=>livePanel.current&&lease.current()&&api.getToken()===token;setWorking(true);setError('');setNotice('');let key=readPendingKey();if(!key){key=idempotencyKey();savePendingKey(key);}try{const response=await api.post<{request_id:string;authorization_url:string;expires_in:number}>('/integrations/invoices/start',{return_path:'/dashboard/settings?tab=integrations'},{headers:{'Idempotency-Key':key},signal:lease.signal});if(!current())return;const target=new URL(response.data.authorization_url);const configured=(import.meta.env.VITE_INVOICES_AUTHORIZATION_ORIGIN as string|undefined)?.replace(/\/$/,'')||'https://invoices.ieosuia.com';if(target.origin!==configured)throw new Error('Invoices returned an untrusted authorization address. Nothing was connected.');saveExpectedRequest(response.data.request_id);if(current())window.location.assign(target.toString());}catch(problem){if(current()){if(problem instanceof ApiError&&[409,410,422].includes(problem.status)){clearPendingKey();clearExpectedRequest();}setError(problem instanceof ApiError&&[429,503].includes(problem.status)?'Invoices could not confirm whether authorization started. Retry Connect; Academixy will reuse the same safe request instead of creating another.':problem instanceof Error?problem.message:'Unable to start Invoices authorization.');}}finally{mutation.current=false;if(current())setWorking(false);lease.finish();}}

  async function loadMore(){
    if(!cursor||mutation.current)return;
    mutation.current=true;
    const lease=begin('documents'),token=api.getToken(),current=()=>livePanel.current&&lease.current()&&api.getToken()===token;
    setWorking(true);setError('');
    try{
      const result=await api.get<Documents>(`/integrations/invoices/documents?limit=50&cursor=${encodeURIComponent(cursor)}`,{signal:lease.signal});
      if(current()){
        setDocuments(existing=>[...existing,...result.data.data.filter(next=>!existing.some(item=>item.id===next.id))]);
        setCursor(result.data.next_cursor);
      }
    }catch(problem){
      if(current()){
        setStatus(null);setDocuments([]);setCursor(null);
        setError(problem instanceof ApiError&&problem.status===503
          ? 'Selected documents are temporarily unavailable. Refresh status to check access again.'
          : 'Selected documents could not be verified. Refresh status to check access again.');
      }
    }finally{mutation.current=false;if(current())setWorking(false);lease.finish();}
  }

  async function revoke(){const token=api.getToken();if(mutation.current||!leadership||!await confirmAction({ title: 'Disconnect IEOSUIA Invoices?', description: 'This school will lose access to documents shared through this connection.', action: 'Disconnect', destructive: true })||mutation.current||!livePanel.current||api.getToken()!==token)return;mutation.current=true;const lease=begin('revoke'),current=()=>livePanel.current&&lease.current()&&api.getToken()===token;setWorking(true);setError('');setNotice('');try{const response=await api.post<{revoked:boolean;provider_revocation:string}>('/integrations/invoices/revoke',{}, {signal:lease.signal});if(!current())return;clearPendingKey();clearExpectedRequest();setNotice(response.data.provider_revocation==='PENDING_CALLBACK_TERMINATION'?'Pending authorization was cancelled. Any in-flight callback must terminate before access can exist.':'Invoices access was revoked for this school.');await load();}catch(problem){if(current())setError(problem instanceof Error?problem.message:'Unable to revoke the Invoices connection.');}finally{mutation.current=false;if(current())setWorking(false);lease.finish();}}

  if(!leadership)return <Alert variant="destructive"><AlertCircle className="h-4 w-4"/><AlertTitle>School leadership only</AlertTitle><AlertDescription>Only the current school owner or administrator can manage this connection.</AlertDescription></Alert>;
  const canDisconnect=status ? !['DISABLED','DISCONNECTED','REVOKED'].includes(status.status) : !loading&&Boolean(error);
  return <section className="space-y-4" aria-labelledby="invoices-integration-title">
    <Card><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle id="invoices-integration-title" className="flex items-center gap-2"><Link2 className="h-5 w-5"/>IEOSUIA Invoices</CardTitle><CardDescription>Connect one explicitly approved Invoices company and view only the documents its owner selected.</CardDescription></div>{status&&<span className="rounded-full border px-3 py-1 text-xs font-semibold" data-testid="invoice-connection-status">{status.status}</span>}</div></CardHeader><CardContent className="space-y-4">
      {error&&<Alert variant="destructive"><AlertCircle className="h-4 w-4"/><AlertTitle>Connection unavailable</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {notice&&<Alert><CheckCircle2 className="h-4 w-4"/><AlertTitle>Connection updated</AlertTitle><AlertDescription>{notice}</AlertDescription></Alert>}
      <div className="rounded-lg border bg-muted/30 p-4"><p className="font-medium">{loading?'Checking the current connection…':status?statusCopy[status.status]:'Current connection status could not be verified.'}</p>{status?.company&&<p className="mt-1 text-sm text-muted-foreground">{status.company.name} · {status.company.currency} · reference {status.company.reference}</p>}{status?.expires_epoch&&<p className="mt-1 text-xs text-muted-foreground">Short-lived access expires {new Date(status.expires_epoch*1000).toLocaleString()}. Reconnect after expiry; Academixy never stores a refresh token.</p>}</div>
      <div className="flex flex-wrap gap-2"><Button type="button" disabled={loading||working||status?.status==='DISABLED'} onClick={()=>void connect()}>{working?'Working…':status?.status==='ACTIVE'?'Reconnect Invoices':'Connect Invoices'}</Button><Button type="button" variant="outline" disabled={loading||working} onClick={()=>void load()}><RefreshCw className="mr-2 h-4 w-4"/>Refresh status</Button>{canDisconnect&&<Button type="button" variant="destructive" disabled={loading||working} onClick={()=>void revoke()}><Unlink className="mr-2 h-4 w-4"/>Disconnect</Button>}</div>
      <p className="text-xs text-muted-foreground">Your Academixy login is never sent to Invoices. The Invoices owner approves the company and document list there. Teachers, learners, parents, staff and drivers receive no finance access.</p>
    </CardContent></Card>
    {status?.status==='ACTIVE'&&<Card><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5"/>Selected documents</CardTitle><CardDescription>Read-only documents explicitly shared with this school. Amounts are shown exactly as supplied by Invoices.</CardDescription></CardHeader><CardContent>{documents.length===0?<p className="text-sm text-muted-foreground">No documents were selected in Invoices.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-2">Document</th><th className="p-2">Date</th><th className="p-2">Status</th><th className="p-2 text-right">Total</th></tr></thead><tbody>{documents.map(document=><tr key={document.id} className="border-b last:border-0"><td className="p-2"><span className="font-medium">{document.invoice_number}</span><span className="block text-xs text-muted-foreground">{document.document_type}</span></td><td className="p-2">{document.date}</td><td className="p-2">{document.status}</td><td className="p-2 text-right font-mono">{document.currency} {document.total}</td></tr>)}</tbody></table></div>}{cursor&&<Button className="mt-4" type="button" variant="outline" disabled={working} onClick={()=>void loadMore()}>Load more selected documents</Button>}</CardContent></Card>}
  </section>;
}
