import { useEffect, useState } from 'react';
import { ModuleMaterials } from '@/components/academics/ModuleMaterials';
import { SchoolPanel, field, card } from '@/components/operations/SchoolPanel';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';

type Course={class_code:string;name:string;modules:{name:string;subject_code:string}[]};
function Books(){
  const begin=useRequestLease(api.getToken()||'');
  const [groups,setGroups]=useState<Course[]>();
  const [selection,choose]=useState('');
  const [error,setError]=useState(false);
  const [retry,refresh]=useState(0);
  useEffect(()=>{
    const slot=begin();
    setGroups(undefined);setError(false);
    void api.get<Course[]>('/academics/courses',{signal:slot.signal})
      .then(r=>{if(slot.current())setGroups(r.data);})
      .catch(()=>{if(slot.current())setError(true);});
    return slot.cancel;
  },[begin,retry]);
  if(error)return <div role="alert">Your classes could not load. <button className="underline" onClick={()=>refresh(n=>n+1)}>Retry</button></div>;
  if(!groups)return <p role="status">Finding your children’s classes…</p>;
  const options=groups.flatMap(c=>c.modules.map(m=>({id:c.class_code+'/'+m.subject_code,group:c.class_code,code:m.subject_code,label:c.name+' · '+m.name})));
  const active=options.find(x=>x.id===selection)??options[0];
  return active?<><label className="block max-w-md">Class and subject<select className={field} value={active.id} onChange={e=>choose(e.target.value)}>
    {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
    <ModuleMaterials key={active.id} endpoint={'/academics/courses/'+active.group+'/materials'} code={active.code} booksOnly/></>:<p className={card}>No subjects are linked yet. Ask the school to check your children’s classes.</p>;
}
export default function FamilyBooks(){
  return <SchoolPanel title="Class books" subtitle="View or download PDF textbooks released for the classes your children attend."><Books/></SchoolPanel>;
}
