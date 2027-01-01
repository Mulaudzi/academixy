import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

// Only preselect people returned by the current school and role. Never put a name or contact address in a URL.
export function useSchoolRecipient(contacts: {id:number}[]|undefined,select:(id:number,child?:string)=>void){
  const { user,currentSchoolId }=useAuth();
  const location=useLocation();
  const consumed=useRef('');
  useEffect(()=>{
    const hint=location.state as {school?:number;recipient?:number;child?:string}|null;
    if(!contacts||consumed.current===location.key||!hint?.recipient)return;
    consumed.current=location.key;
    if(Number(currentSchoolId??user?.school_id)!==Number(hint.school))return;
    const contact=contacts.find(x=>x.id===hint.recipient);
    if(contact)select(contact.id,typeof hint.child==='string'?hint.child:undefined);
  },[contacts,location.key,location.state,user?.school_id,currentSchoolId,select]);
}
