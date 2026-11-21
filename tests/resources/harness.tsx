// Controlled component reads/writes only. These are NOT database persistence tests.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AuthContext,type AuthContextType,type User} from '../../src/contexts/auth-state';
import {ResourcePage} from '../../src/components/core/ResourcePage';
import api from '../../src/lib/api';
type Pending={url:string;method:string;body?:string;signal?:AbortSignal;resolve:(r:Response)=>void};
const pending:Pending[]=[];
localStorage.setItem('auth_token','unit-only-not-a-real-token');
window.fetch=(input,options={})=>new Promise<Response>(resolve=>pending.push({url:String(input),method:options.method??'GET',body:options.body===undefined?undefined:String(options.body),signal:options.signal??undefined,resolve}));
let change:(id:number,school:number)=>void=()=>{},query:(q:string)=>void=()=>{},unmount:()=>void=()=>{},oldReload:()=>Promise<void>=async()=>{},savedReload:()=>Promise<void>=async()=>{};
export function Harness(){
 const[identity,setIdentity]=useState({id:1,school:1}),[filter,setFilter]=useState(''),[shown,setShown]=useState(true);
 change=(id,school)=>setIdentity({id,school});query=setFilter;unmount=()=>setShown(false);
 const user:User|null=identity.id?{id:identity.id,school_id:identity.school,role:'admin',first_name:'Unit',last_name:'Only',email:'unit@synthetic.test'}:null;
 const ctx:AuthContextType={user,currentViewRole:'admin',isAuthenticated:!!user,isDeveloper:false,isLoading:false,currentSchoolId:identity.school,availableSchools:[],login:async()=>false,logout:()=>change(0,identity.school),switchRole:()=>{},switchSchool:async s=>change(identity.id,s)};
 return <AuthContext.Provider value={ctx}>{shown&&<ResourcePage title="Records" endpoint="/admissions" query={filter} fields={[{key:'name',label:'Name',required:true},{key:'grade_id',label:'Grade',reference:'/subjects'},{key:'note',label:'Note',type:'textarea'},{key:'priority',label:'Priority',options:['low','high']},{key:'count',label:'Count',type:'number'}]} columns={[{key:'name',label:'Name'}]} actions={(_row,reload)=>{oldReload=reload;return null;}}/>}</AuthContext.Provider>;
}
Object.assign(window,{resourceUnit:{pending,token:(value:string)=>{api.setToken(value);return api.getToken();},scope:(id:number,school:number)=>change(id,school),query:(q:string)=>query(q),unmount:()=>unmount(),saveReload:()=>{savedReload=oldReload;},invokeSaved:()=>savedReload(),reply:(i:number,data:unknown,status=200)=>pending[i].resolve(new Response(JSON.stringify({success:status<400,data,message:status>=400?'Intentional controlled failure':undefined}),{status,headers:{'Content-Type':'application/json'}}))}});
createRoot(document.getElementById('root')!).render(<Harness/>);
