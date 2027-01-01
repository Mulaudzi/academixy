import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {CreditCard, Mail, MessageSquare, RefreshCw, ShieldCheck} from 'lucide-react';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, field, grid, card } from '@/components/operations/SchoolPanel';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription} from '@/components/ui/dialog';
import {useConfirmAction} from '@/components/ui/confirm-action';

type Purpose='sms'|'email'|'both';
type Order={request_key:string;can_check:boolean;mine:boolean;current:boolean;state:string;created_at:string;purpose:Purpose;quantity:number;
  quoted_cents:number|null;pricing_version:string;receipt_ref:string|null;quote_expires:number|null};
type Billing={rehearsal:boolean;payer:string;bound:boolean;can_buy:boolean;review:string|null;policy:string;
  minimum:number;maximum:number;available_tenths:number;sms_per_credit:number;email_per_credit:number};
type History='all'|'paid'|'checkout';
const setupMessages={
  pending_consent:'The request is with SMS Portal. Review the school setup there. School billing still requires separate approval.',
  consented_pending_decisions:'SMS Portal has confirmed school setup consent. The school wallet and pricing are still pending.',
  declined:'The setup request was declined. Start again only if the school wants to reconsider.',
  authorization_stale:'School permissions have changed. Review who can request setup before starting again.',
  expired:'The setup request expired. You can start a new request.',
  revoked:'SMS Portal revoked access to this school workspace. Contact support before continuing.',
  unavailable:'We could not confirm the previous request. Refresh to check it without creating another request.',
};
type Page={setup_state?:keyof typeof setupMessages;setup_expires?:number;page:number;history:History;has_more:boolean;school:string;owner:boolean;available:boolean;can_prepare:boolean;last_prepared?:string|null;reason:string;billing?:Billing;orders:Order[]};
const money=(cents:number)=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(cents/100);
const purposes:Record<Purpose,string>={sms:'SMS',email:'Email',both:'SMS and email'};
const stages:Record<string,string>={requested:'Request saved · unpaid',quoted:'Quote ready',checkout:'Payment pending',paid:'Verified payment',expired:'Expired',failed:'Payment failed',cancelled:'Cancelled'};
const fresh=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');

function SchoolWallet(){
  const [page,setPage]=useState(1);
  const [history,setHistory]=useState<History>('all');
  const {data,feedback,save,load,busy}=useSchoolData<Page>('credits?page='+page+'&history='+history);
  const [returning,setReturning]=useState<{order:string;attempt:number}>();
  const [now,setNow]=useState(Date.now);
  const confirm=useConfirmAction();
  const [key,setKey]=useState('');
  const [creating,setCreating]=useState(false);
  const [setupRequest]=useState(fresh);
  const [checkout,setCheckout]=useState<{order:string;url:string}>();
  const [purpose,setPurpose]=useState<Purpose>('both');
  const [amount,setAmount]=useState('100');
  const [accepted,setAccepted]=useState(false);
  const [agreed,setAgreed]=useState(false);
  const billing=data?.billing;
  const canBuy=!!billing?.can_buy;
  const demo=billing?.rehearsal;
  const selected=data?.orders.find(o=>o.request_key===key);
  useEffect(()=>{setAccepted(false);},[billing?.review]);
  useEffect(()=>{setAgreed(false);},[key,selected?.quoted_cents,selected?.state,billing?.payer]);
  useEffect(()=>{
    const expiry=Number(selected?.quote_expires)*1000;
    if(selected?.state!=='quoted'||!expiry)return;
    setNow(Date.now());
    const timer=window.setTimeout(()=>setNow(Date.now()),Math.max(0,expiry-Date.now()+10));
    return ()=>window.clearTimeout(timer);
  },[selected?.state,selected?.quote_expires]);
  useEffect(()=>{
    if(!returning)return;
    if(!key||returning.order!==key||!canBuy||!selected?.current||selected.state!=='checkout'){
      setReturning(undefined);
      return;
    }
    if(busy)return;
    // A mobile browser or a new window can leave the original page visible and
    // never dispatch a focus event. Check the existing order at most three times.
    // Only the server's receipt can move a payment to the paid history.
    let active=true;
    const refresh=()=>{
      if(!active||document.hidden)return;
      active=false;
      setReturning(undefined);
      void save('credits',{action:'refresh',request_key:key},'Payment status checked with SMS Portal.','post',result=>{
        if((result as {state:string}).state==='checkout'&&returning.attempt<2){
          setReturning({order:key,attempt:returning.attempt+1});
        }
      });
    };
    const timer=window.setTimeout(refresh,[3500,7500,16000][returning.attempt]);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      active=false;
      window.clearTimeout(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[busy,key,canBuy,selected,save,returning]);
  if(!data)return feedback;
  const units=Number(amount);
  const start=()=>{
    setHistory('all');setPage(1);setCreating(true);
    setPurpose('both');setAmount(String(canBuy?Math.min(billing.maximum,Math.max(100,billing.minimum)):100));setKey(fresh());
  };
  const update=(o:Order,action:'refresh'|'cancel'|'confirm')=>{
    const reviewed=action==='confirm'?{confirmed:agreed,quoted_cents:o.quoted_cents,pricing_version:o.pricing_version}:{};
    setReturning(undefined);
    setCheckout(undefined);
    void save('credits',{action,request_key:o.request_key,...reviewed},'Checked purchase status. See the latest state below.','post',result=>{
      const reply=result as {checkout_url?:string;state:string;rehearsal?:boolean};
      if(reply.state!=='checkout'||!reply.checkout_url)return;
      const url=new URL(reply.checkout_url);
      const demoOnly=demo&&reply.rehearsal&&window.location.hostname==='127.0.0.1'&&url.hostname==='127.0.0.1'&&url.protocol==='http:';
      if(!url.username&&!url.password&&!url.search&&!url.hash&&(demoOnly||(!demo&&url.protocol==='https:')))
        setCheckout({order:o.request_key,url:url.href});
    });
  };
  function receipt(o:Order){
    const detail=[data?.school,'Communication credits',demo?'SIMULATION · NOT A TAX INVOICE':'Purchase record',
      'Reference '+o.request_key,'Recorded '+o.created_at+' UTC',purposes[o.purpose]+' · '+o.quantity+' credits',
      stages[o.state],o.quoted_cents!==null?'Quoted '+money(o.quoted_cents):'Awaiting a quote',
      o.receipt_ref?'Verified receipt '+o.receipt_ref:'No payment receipt'].join('\n');
    const href=URL.createObjectURL(new Blob([detail],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');link.href=href;link.download='purchase-'+o.request_key+'.txt';link.click();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
  }
  return <>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" asChild><Link to="/dashboard/communications-centre">School communication</Link></Button>
      <Button variant="outline" disabled={busy} onClick={()=>void load()}><RefreshCw className="mr-2 size-4"/>Refresh</Button>
      {data.owner&&<Button variant="outline" asChild><Link to="/dashboard/organisation?permission=credits.purchase">Manage buyers</Link></Button>}
    </div>
    {!key&&feedback}
    {demo&&<p role="status" className="rounded-xl border border-primary bg-primary/10 p-3 font-medium">Isolated payment rehearsal · No money or live credits are involved.</p>}
    <section className={card}>
      <div className="flex flex-wrap gap-4 justify-between">
        <div><p className="text-sm text-muted-foreground">School account</p><h2 className="text-xl font-semibold">{data.school}</h2>
          {billing&&<p className="flex items-center gap-2 text-sm"><ShieldCheck className="size-4"/>{billing.payer}</p>}</div>
        {canBuy&&<div><p className="text-sm text-muted-foreground">Available from SMS Portal</p><strong className="text-3xl">{billing.available_tenths/10}</strong> credits</div>}
      </div>
      {data.reason&&<p className="text-sm">{data.reason}</p>}
      {data.owner&&data.can_prepare&&<div className="space-y-2 border-t pt-4">
        <h3 className="font-medium">School billing setup</h3>
        <p className="text-sm">{data.setup_state?setupMessages[data.setup_state]:'Request a school workspace at SMS Portal. The Portal will need separate payer approval before it can accept purchases.'}</p>
        {data.last_prepared&&<p className="text-sm text-muted-foreground">Requested {data.last_prepared} UTC
          {data.setup_state==='pending_consent'&&data.setup_expires?' · Review by '+new Date(data.setup_expires*1000).toLocaleString('en-ZA'):''}</p>}
        {(!data.setup_state||['expired','declined','authorization_stale'].includes(data.setup_state))?
        <Button variant="outline" disabled={busy} onClick={async()=>{
          if(await confirm({title:'Request school billing setup?',description:'Share the verified school identifier and your IEOSUIA account identifier with SMS Portal for '+data.school+'. This does not authorise payment or sending.',action:'Request setup'}))
            void save('credits',{action:'prepare_school',request_key:setupRequest,reviewed:true},'Setup requested. Complete payer verification with SMS Portal.');
        }}>{data.last_prepared?'Request setup again':'Request school billing setup'}</Button>
          :<Button variant="outline" disabled={busy} onClick={()=>void load()}>Check setup status</Button>}
      </div>}
      {billing&&!billing.bound&&data.owner&&<form className="space-y-3" onSubmit={e=>{
        e.preventDefault();
        void save('credits',{action:'consent',accepted,review:billing.review},'Billing approval submitted. Review the returned account status.');
      }}>
        <p>Check the school and payer above. School funds must stay with the school if staff change.</p>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/>
          I am authorised to connect this school to this payer under {billing.policy}. This step does not purchase credits.</label>
        <Button disabled={busy||!accepted}>Confirm school payer</Button>
      </form>}
      {canBuy&&<div className={grid}>
        <div className="rounded-xl bg-muted p-4"><MessageSquare className="mb-2 size-5"/>{billing.sms_per_credit} billable SMS {billing.sms_per_credit===1?'segment':'segments'} per credit</div>
        <div className="rounded-xl bg-muted p-4"><Mail className="mb-2 size-5"/>{billing.email_per_credit} emails per credit</div>
      </div>}
      {(!billing||canBuy)&&<Button disabled={busy} onClick={start}><CreditCard className="mr-2 size-4"/>{canBuy?'Buy communication credits':'Prepare purchase request'}</Button>}
      <p className="text-sm text-muted-foreground">SMS and email delivery are off. Buying credits never sends waiting drafts.</p>
    </section>
    <section className={card}>
      <h2 className="text-lg font-semibold">{data.owner?'School purchases and requests':'My purchases and requests'}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <label>Show payments<select className={field} value={history} disabled={busy} onChange={event=>{setPage(1);setHistory(event.target.value as History)}}>
          <option value="all">All requests</option><option value="checkout">Pending payments</option><option value="paid">Paid orders</option>
        </select></label>
        {(page>1||data.has_more)&&<nav aria-label="Purchase history" className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={busy||page===1} onClick={()=>setPage(page-1)}>Previous</Button>
          <span>Page {page}</span><Button variant="outline" size="sm" disabled={busy||!data.has_more} onClick={()=>setPage(page+1)}>Next</Button>
        </nav>}
      </div>
      {!data.orders.length&&<p className="text-sm text-muted-foreground">There are no matching requests on this page.</p>}
      {data.orders.map(order=><article key={order.request_key} className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div><h3 className="font-medium">{order.quantity} credits · {purposes[order.purpose]}</h3>
          <p className="text-sm">{demo?'Simulation · ':''}{stages[order.state]} {order.quoted_cents!==null&&' · '+money(order.quoted_cents)}</p>
          <p className="text-xs text-muted-foreground">{order.created_at} UTC · {order.request_key.slice(0,10)} · {order.mine?'You':'Authorised buyer'}</p>
          {order.receipt_ref&&<p className="text-sm break-all">Receipt {order.receipt_ref}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {order.current&&['requested','quoted','checkout'].includes(order.state)&&<Button size="sm" onClick={()=>{setCreating(false);setKey(order.request_key);}}>Review</Button>}
          {order.can_check&&<Button size="sm" disabled={busy} onClick={()=>void save('credits',{action:'inspect',request_key:order.request_key},
            'Checked the original purchase with SMS Portal. No new payment was started.')}>Check original payment</Button>}
          <Button size="sm" variant="outline" onClick={()=>receipt(order)}>Download record</Button>
        </div>
      </article>)}
    </section>
    <Dialog open={!!key} onOpenChange={open=>{if(!open&&!busy){setKey('');setCheckout(undefined);}}}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{selected?stages[selected.state]:!creating?'Payment history':canBuy?'Buy communication credits':'New purchase request'}</DialogTitle>
          <DialogDescription>{data.school}{billing?' · '+billing.payer:''}{demo?' · Simulation only':''}</DialogDescription>
        </DialogHeader>
        {feedback}
        {!selected&&!creating?<div className="space-y-3">
          <p>This request no longer appears in the current list. Check the full history before creating another one.</p>
          <Button onClick={()=>{setKey('');setCheckout(undefined);setPage(1);setHistory('all');}}>View all requests</Button>
        </div>:!selected?<form className="space-y-4" onSubmit={e=>{
          e.preventDefault();
          void save('credits',{action:canBuy?'quote':'request',request_key:key,purpose,quantity:units},canBuy?'Quote received. Review the total before confirming.':'Saved in Academixy. No charge was made.','post',()=>setCreating(false));
        }}>
          <label className="block">Planned use<select className={field} value={purpose} onChange={e=>setPurpose(e.target.value as Purpose)}>
            {Object.entries(purposes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label className="block">Credits<input required className={field} type="number" step="1" min={canBuy?billing.minimum:1} max={canBuy?billing.maximum:10000000} value={amount} onChange={e=>setAmount(e.target.value)}/></label>
          {canBuy?<p className="text-sm">Choose {billing.minimum} to {billing.maximum} credits. {Number.isSafeInteger(units)&&units>0&&<>Use this amount for up to {units*billing.sms_per_credit} SMS segments or {units*billing.email_per_credit} emails. Mixed usage shares the same balance.</>}</p>
            :<p className="text-sm">Only a request will be recorded. No payment details or provider orders are created.</p>}
          <Button disabled={busy}>{canBuy?'Get exact quote':'Save request'}</Button>
        </form>:<div className="space-y-4">
          <p>{selected.quantity} credits · {purposes[selected.purpose]}</p>
          {selected.quoted_cents!==null&&<strong className="block text-2xl">{money(selected.quoted_cents)}</strong>}
          {selected.receipt_ref&&<p className="text-sm">Verified receipt <span className="block break-all font-mono">{selected.receipt_ref}</span></p>}
          {selected.state==='requested'&&canBuy&&selected.current&&(
            selected.quantity<billing.minimum||selected.quantity>billing.maximum?<p>Outside the current range of {billing.minimum} to {billing.maximum} credits. Create a new request for a different amount.</p>:
              <Button disabled={busy} onClick={()=>void save('credits',{action:'quote',request_key:selected.request_key,purpose:selected.purpose,quantity:Number(selected.quantity)},'Quote received. Review the total before confirming.')}>Get current quote</Button>
          )}
          {selected.state==='quoted'&&canBuy&&selected.current&&<>
            <p className="text-sm">Valid until {new Date(Number(selected.quote_expires)*1000).toLocaleString()} · {selected.pricing_version}</p>
            {Number(selected.quote_expires)*1000<=now&&<p role="alert">This quote has expired. Close it and request a new quote before paying.</p>}
            <label className="flex gap-2 items-start"><input type="checkbox" className="mt-1" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/>
              I have reviewed the school, payer, credits and total.</label>
            <Button disabled={busy||!agreed||Number(selected.quote_expires)*1000<=now} onClick={()=>update(selected,'confirm')}>{demo?'Simulate checkout':'Prepare secure checkout'}</Button>
          </>}
          {selected.state==='checkout'&&<>
            {canBuy&&selected.current&&checkout?.order===selected.request_key&&<><Button asChild>
              <a target="_blank" rel="noreferrer noopener" onClick={event=>{
                setReturning({order:selected.request_key,attempt:0});
                if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
                event.preventDefault();
                window.open(checkout.url,'_blank','popup,width=560,height=760,noopener,noreferrer');
              }} href={checkout.url}>{demo?'Open payment rehearsal':'Open SMS Portal checkout'}</a></Button>
              <p className="text-sm">Pop-up blocked? <a className="underline" href={checkout.url} target="_blank" rel="noreferrer noopener" onClick={()=>setReturning({order:selected.request_key,attempt:0})}>Continue in a new tab</a>. Payment is confirmed by SMS Portal.</p>
            </>}
            <p className="text-sm">Complete payment in the checkout window. We’ll check the status when you return. Choose Check status to resume or retry the check without starting another payment.</p>
          </>}
          {selected.current&&['quoted','checkout','requested'].includes(selected.state)&&<div className="flex flex-wrap gap-2">
            {selected.state!=='requested'&&<Button variant="outline" disabled={busy} onClick={()=>update(selected,'refresh')}>Check status</Button>}
            <Button variant="outline" disabled={busy} onClick={async()=>{if(await confirm({title:'Cancel this request?',description:'A completed payment cannot be cancelled here.',action:'Cancel request'}))update(selected,'cancel');}}>Cancel request</Button>
          </div>}
          <Button variant="outline" disabled={busy} onClick={()=>{setCheckout(undefined);setKey('');}}>Close</Button>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}
export default function CreditsPage(){
  return <SchoolPanel title="Communication credits" subtitle="Review the school payer and track SMS and email purchases."><SchoolWallet/></SchoolPanel>;
}
