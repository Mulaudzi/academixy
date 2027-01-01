import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { canAct } from '@/config/navigationAccess';
import { useRequestLease } from '@/hooks/useRequestLease';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

type Props = {
  kind:'quiz'|'assignment'|'exam';record:string|number;studentCode?:string;item?:number;
  prompt?:string;rubric?:string;answer?:string;maximum:number;
};
type Suggestion={maximum:number;marks:number|null;feedback:string};
const box='block w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm';

export function MarkingAssistant({kind,record,studentCode,item,prompt='',rubric='',answer='',maximum}:Props){
  const {user}=useAuth();
  const [question,setQuestion]=useState(prompt.slice(0,1500));
  const [guide,setGuide]=useState(rubric.slice(0,1500));
  const [response,setResponse]=useState(answer.slice(0,3000));
  const [reviewed,setReviewed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [suggestion,setSuggestion]=useState<Suggestion>();
  const begin=useRequestLease(JSON.stringify([kind,record,studentCode,item,user?.id,user?.school_id]));
  if(!canAct(user,'assessment:mark')||!maximum)return null;
  function clear(){setSuggestion(undefined);setReviewed(false);setError('');}
  async function suggest(){
    if(!reviewed||busy)return;
    const request=begin();
    setBusy(true);setSuggestion(undefined);setError('');
    try{
      const {data}=await api.post<Suggestion>('/operations/marking',{
        kind,record,student_code:studentCode,item,question,rubric:guide,answer:response,reviewed:true
      },{signal:request.signal});
      if(request.current())setSuggestion(data);
    }catch(e){if(request.current())setError(e instanceof Error?e.message:'Review the answer manually.');}
    finally {if(request.current())setBusy(false);request.finish();}
  }
  return <details className="my-2 rounded-xl border bg-muted/30 p-3 text-sm">
    <summary className="cursor-pointer font-medium"><Sparkles className="mr-2 inline size-4"/>Ask Lufuno for a marking suggestion</summary>
    <fieldset disabled={busy} className="mt-3 min-w-0 space-y-3">
      <p>Review the excerpt below. Remove names, identifiers, contact details and private information. Only these three texts and the maximum of {maximum} marks go to the AI service.</p>
      <label className="block">Question or task<textarea className={box} value={question} maxLength={1500} onChange={e=>{clear();setQuestion(e.target.value);}}/></label>
      <label className="block">Marking guide<textarea className={box} value={guide} maxLength={1500} onChange={e=>{clear();setGuide(e.target.value);}}/></label>
      <label className="block">Anonymous response<textarea className={box} value={response} rows={3} maxLength={3000} onChange={e=>{clear();setResponse(e.target.value);}}/></label>
      {answer.length>3000&&<p>Only the first 3,000 characters are shown. Review the complete answer before awarding marks.</p>}
      <label className="flex items-start gap-2"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>I checked the excerpt and can share it for AI review.</label>
      <Button type="button" size="sm" variant="outline" disabled={busy||!reviewed||![guide,question,response].every(t=>t.trim())} onClick={()=>void suggest()}>{busy?'Checking…':'Suggest marks and feedback'}</Button>
    </fieldset>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {suggestion&&<div className="mt-2 space-y-1 rounded-lg border bg-card p-3" role="status">
      <strong>{suggestion.marks===null?'Needs teacher judgement':'Suggested '+suggestion.marks+' / '+suggestion.maximum}</strong>
      <p>{suggestion.feedback}</p><p>Compare this with the full response. You decide what to enter and release.</p>
    </div>}
  </details>;
}
