// Component lifecycle unit harness. Controlled read responses are never persistence evidence.
import {useCallback,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext,type AuthContextType,type User} from '../../src/contexts/auth-state';
import {AuthProvider} from '../../src/contexts/AuthProvider';
import {useAuth} from '../../src/contexts/AuthContext';
import {useRequestLease} from '../../src/hooks/useRequestLease';
import {useGPSWatch} from '../../src/hooks/useGPSWatch';
import {UserAccountSettings} from '../../src/components/settings/UserAccountSettings';
import AdminIncidentTracker from '../../src/components/transportation/AdminIncidentTracker';
import DriverDashboard from '../../src/components/transportation/DriverDashboard';
import ParentDashboard from '../../src/components/transportation/ParentDashboard';
import SystemStatusDashboard from '../../src/components/testing/SystemStatusDashboard';

type Pending={url:string;method:string;signal?:AbortSignal;resolve:(r:Response)=>void};
const pending:Pending[]=[],watches=new Map<number,{ok:PositionCallback;error?:PositionErrorCallback}>();
const cleared:number[]=[],commits:string[]=[];let watchId=0,releases=0;
localStorage.setItem('auth_token','unit-only-not-a-real-token');
Object.defineProperty(navigator,'geolocation',{value:{watchPosition(ok:PositionCallback,error?:PositionErrorCallback){watches.set(++watchId,{ok,error});return watchId;},clearWatch(id:number){cleared.push(id);}}});
const realRevoke=URL.revokeObjectURL.bind(URL);URL.revokeObjectURL=url=>{releases++;realRevoke(url);};
window.fetch=(input,options={})=>new Promise<Response>(resolve=>pending.push({url:String(input),method:options.method??'GET',signal:options.signal??undefined,resolve}));
const root=createRoot(document.getElementById('root')!);
let changeScope:(id:number,school:number)=>void=()=>{},unmount:()=>void=()=>{},start:(name:string)=>void=()=>{};
const replies=new Map<string,()=>void>(),starters=new Map<string,(name:string)=>void>();
export function Probe({scope}:{scope:string}){
 const begin=useRequestLease(scope),[text,setText]=useState('');
 useEffect(()=>{setText('');start=name=>{const lease=begin();replies.set(name,()=>{if(lease.current()){commits.push(name);setText(name);}lease.finish();});};starters.set(scope,start);},[begin,scope]);
 return <output data-testid="probe">{scope}:{text}</output>;
}
export function GPS({scope}:{scope:string}){const[text,setText]=useState('');const receive=useCallback((p:GeolocationPosition)=>setText(scope+':'+p.coords.latitude),[scope]);const error=useGPSWatch(true,scope,receive);return <output data-testid="gps">{text}{error}</output>;}
export function AuthProbe(){const ctx=useAuth();return <><output data-testid="auth">{ctx.user?.first_name??'anonymous'}:{ctx.availableSchools.map(s=>s.name).join(',')}</output><button onClick={ctx.logout}>Logout probe</button><button onClick={()=>void ctx.login('synthetic@hook.test','unit-only')}>Login probe</button></>;}
export function Environment(){
 const[identity,setIdentity]=useState({id:1,school:1}),[shown,setShown]=useState(true);
 changeScope=(id,school)=>setIdentity({id,school});unmount=()=>setShown(false);
 const scope=identity.id+':'+identity.school;
 const user:User|null=identity.id?{id:identity.id,school_id:identity.school,first_name:'Unit',last_name:'Only',email:'synthetic@hook.test',role:'admin'}:null;
 const ctx:AuthContextType={user,currentViewRole:'admin',isAuthenticated:!!user,isDeveloper:false,isLoading:false,currentSchoolId:identity.school,availableSchools:[],login:async()=>false,logout:()=>changeScope(0,identity.school),switchRole:()=>{},switchSchool:async school=>changeScope(identity.id,school)};
 const mode=location.hash.slice(1);
 return <MemoryRouter><AuthContext.Provider value={ctx}>{shown&&(mode==='lease'?<Probe scope={scope}/>:mode==='gps'?<GPS scope={scope}/>:mode==='profile'?<UserAccountSettings/>:mode==='incident'?<AdminIncidentTracker/>:mode==='driver'?<DriverDashboard/>:mode==='parent'?<ParentDashboard/>:mode==='status'?<SystemStatusDashboard/>:<AuthProvider><AuthProbe/></AuthProvider>)}</AuthContext.Provider></MemoryRouter>;
}
Object.assign(window,{lifecycle:{pending,watches,cleared,commits,get releases(){return releases;},scope:(id:number,school:number)=>changeScope(id,school),unmount:()=>unmount(),start:(name:string)=>start(name),oldStart:(name:string)=>starters.get('1:1')?.(name),finish:(name:string)=>replies.get(name)?.(),reply:(index:number,body:unknown,status=200)=>pending[index].resolve(new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})),position:(id:number,latitude:number)=>watches.get(id)?.ok({coords:{latitude,longitude:10,accuracy:1},timestamp:Date.now()} as GeolocationPosition)}});
root.render(<Environment/>);
