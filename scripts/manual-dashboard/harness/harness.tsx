import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import Dashboard from '@test-dashboard-source';
import {state} from './runner-control';
import '@/index.css';
let visible:(show:boolean)=>void=()=>{},remount:(count:number)=>void=()=>{};
const originalInterval=window.setInterval.bind(window),originalClear=window.clearInterval.bind(window);
window.setInterval=((...args:Parameters<typeof window.setInterval>)=>{const id=originalInterval(...args);state.intervals.add(id);return id;})as typeof window.setInterval;
window.clearInterval=(id?:number)=>{if(id!==undefined)state.intervals.delete(id);originalClear(id);};
window.fetch=(input)=>{state.networkAttempts.push(String(input));return Promise.reject(Error('Actual API/provider requests forbidden in controlled dashboard tests'));};
export function Harness(){const[shown,setShown]=useState(true),[epoch,setEpoch]=useState(0);visible=setShown;remount=count=>{state.catalogCount=count;setEpoch(e=>e+1);setShown(true);};return <><div id="unit-boundary">Controlled callbacks only — no database or business acceptance</div>{shown&&<Dashboard key={epoch}/>}</>;}
Object.assign(window,{manualRunner:{state,show:(value:boolean)=>visible(value),remount:(count=3)=>remount(count),resolve:(i:number,status:'pass'|'fail'|'warn'='pass',name?:string)=>state.pending[i].resolve({name:name??state.pending[i].name,status,error:status==='pass'?undefined:'Controlled '+status}),reject:(i:number,message='Controlled rejection')=>state.pending[i].reject(Error(message))}});
createRoot(document.getElementById('root')!).render(<Harness/>);
