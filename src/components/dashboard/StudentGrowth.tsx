import { useEffect, useState } from 'react';

export type Growth = {start:string; end:string; completed:number; total:number; grade:string|null};
const stages = ['1-seed','2-sprout','3-sapling','4-tree','5-bloom'];
const labels = ['Seed','Sprout','Sapling','Tree','Flowering baobab'];
function read(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function save(key:string, value:number) {
  try { localStorage.setItem(key,String(value)); return true } catch { return false }
}

export function StudentGrowth({growth,scope,type,date}:{growth:Growth;scope:string;type?:string;date:string}) {
  const {start,end,completed,total,grade}=growth;
  const percent=total ? Math.min(100,Math.floor(100*completed/total)) : 0;
  const key='academixy:tree:'+JSON.stringify([scope,start,end]);
  const current=[10,25,60,100].filter(threshold=>percent>=threshold).length;
  const previous=Number(read(key));
  const stage=Number.isInteger(previous)&&previous<=4 ? Math.max(previous,current) : current;
  useEffect(()=>{save(key,stage)},[key,stage]);
  const year=Number(grade?.match(/\d+/)?.[0]);
  const high=type==='high_school'||type==='secondary'||(type==='combined'&&year>=8);
  const monday=new Date(date+'T00:00:00Z');
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  const week=key+':goal:'+monday.toISOString().slice(0,10);
  const [error,setError]=useState(false);
  const format=(day:string)=>day.split('-').reverse().join('/');
  return <div className="student-growth min-w-0 max-w-sm rounded-xl bg-background p-4" data-level={high?'high':type==='combined'&&year<=7?'primary':type}>
    <div className="flex flex-wrap items-center gap-3">
      <img key={stage} alt={labels[stage]} className="h-24 w-24" src={import.meta.env.BASE_URL+'academixy-art/baobab-'+stages[stage]+'.svg'} />
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">My baobab</h3>
        <p>{completed} of {total} complete · {percent}%</p>
        <progress className="w-full" aria-label="My progress" value={percent} max={100}/>
      </div>
    </div>
    <details><summary className="cursor-pointer py-3">How my tree grows</summary>
      <p>{format(start)} – {format(end)}</p>
      <p>Open materials, submit assignments and attend classes. Your tree grows at 10%, 25%, 60% and 100%. This device remembers your highest stage for this period.</p>
    </details>
    {high && <label className="block">My goal this week
      <select key={week} className="block w-full rounded border bg-background" defaultValue={read(week)??'0'}
        onChange={e=>setError(!save(week,Number(e.target.value)))}>
        <option value="0">Choose a goal</option>
        {[1,2,3,5,10].map(n=><option key={n} value={n}>Complete {n} {n===1?'item':'items'}</option>)}
      </select>
      {error && <span role="alert">This browser could not save your goal.</span>}
    </label>}
  </div>;
}
