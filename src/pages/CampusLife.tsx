import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {useAuth} from '@/contexts/AuthContext';
import {canOpen} from '@/config/navigationAccess';
import api from '@/lib/api';

const sections=[
  ['My library loans','library','library/issues','title','due_date'],
  ['Events','events','events','title','start_date'],
  ['My transport','transport','transport/routes','route_name',''],
  ['Opportunities','opportunities','opportunities','title','closes_at'],
];
type Item=Record<string,string>;
function List({section}:{section:string[]}) {
  const [title,page,endpoint,name,date]=section;
  const [rows,setRows]=useState<Item[]>();
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const request=new AbortController();
    api.get<Item[]|Record<string,Item[]>>('/'+endpoint,{signal:request.signal}).then(({data})=>{
      const items=Array.isArray(data)?data:data[page]??data.routes??data.items;
      if(!Array.isArray(items)) throw Error('Missing list');
      if(!request.signal.aborted) setRows(items);
    }).catch(()=>{if(!request.signal.aborted)setFailed(true);});
    return ()=>request.abort();
  },[endpoint,page,attempt]);
  return <section className="rounded-xl border bg-card p-5">
    <h2 className="text-xl font-semibold"><Link className="underline" to={'/dashboard/'+page}>{title}</Link></h2>
    {failed?<button onClick={()=>{setFailed(false);retry(attempt+1);}}>Try again</button>:!rows?<p>Loading…</p>:!rows.length?
      <p className="mt-3">Nothing listed yet.</p>:<ul className="mt-3 divide-y">{rows.slice(0,6).map(row=>
        <li className="py-2" key={row.id}>{row[name]??row.event_name} <span className="text-muted-foreground">{date&&row[date]}</span></li>)}</ul>}
  </section>;
}
export default function CampusLife(){
  const {user}=useAuth();
  return <DashboardLayout><h1 className="mb-4 text-3xl font-bold">Campus life</h1>
    <div className="grid gap-4 md:grid-cols-2" key={[user?.id,user?.role,user?.school_id].join(':')}>
      {sections.filter(([,page])=>canOpen(user,'/dashboard/'+page)).map(section=><List key={section[1]} section={section}/>)}
      {canOpen(user,'/communications/library')&&<Link className="rounded-xl border bg-card p-5 underline" to="/communications/library">Digital Library</Link>}
    </div>
  </DashboardLayout>;
}
