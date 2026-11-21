import {useCallback,useEffect,useRef,useState,type KeyboardEvent} from 'react';
import api from '@/lib/api';

type Draft=Record<string,unknown>;
type Apply=(field:string,value:string)=>void;
const allowed=new Set(['title','description','eligibility','notes','remarks','subject','content']);

export function useSuggestionShortcut(resource:string,draft:Draft,apply:Apply,active=true){
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const request=useRef<AbortController|null>(null);
 const activeRef=useRef(active);activeRef.current=active;
 const draftRef=useRef(draft);draftRef.current=draft;
 useEffect(()=>()=>request.current?.abort(),[]);
 useEffect(()=>{if(!active){request.current?.abort();request.current=null;setBusy(false);setMessage('');}},[active]);
 const suggest=useCallback(async(field:string)=>{
  if(!active||!allowed.has(field))return;
  const submittedValue=draft[field];
  request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setMessage('Preparing a school-aware suggestion…');
  try{
   const response=await api.post<{field:string;suggestion:string;saved:false}>('/assist/suggestions',{resource,field,draft},{signal:controller.signal});
   if(!controller.signal.aborted&&activeRef.current&&response.data.field===field){
    if(!Object.is(draftRef.current[field],submittedValue)){setMessage('The field changed while the suggestion was prepared, so it was not applied.');return;}
    apply(field,response.data.suggestion);setMessage('Suggestion applied to this draft only. Review it before saving.');
   }
  }catch(error){if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:'Suggestion unavailable');}
  finally{if(request.current===controller){request.current=null;setBusy(false);}}
 },[active,apply,draft,resource]);
 const onKeyDown=useCallback((event:KeyboardEvent<HTMLElement>)=>{
  if(!(event.ctrlKey&&event.code==='Space'))return;
  const target=event.target;if(!(target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement))return;
  const field=target.dataset.suggestionField;if(!field||!allowed.has(field))return;
  event.preventDefault();void suggest(field);
 },[suggest]);
 return{onKeyDown,message,busy};
}
