// Controlled malformed/late transport evidence only; real persistence is tested separately.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AuthContext,type AuthContextType,type User} from '../../src/contexts/auth-state';
import api from '../../src/lib/api';
import {ResourcePage,type Field} from '../../src/components/core/ResourcePage';
type Pending={url:string;method:string;body?:BodyInit|null;signal?:AbortSignal;resolve:(r:Response)=>void;reject:(e:Error)=>void};
const pending:Pending[]=[];
localStorage.setItem('auth_token','controlled-session-1');
window.fetch=(input,options={})=>new Promise<Response>((resolve,reject)=>pending.push({url:String(input),method:options.method??'GET',body:options.body,signal:options.signal??undefined,resolve,reject}));
let scope:(id:number,school:number,role?:string,token?:string)=>void=()=>{},configure:(mode:string)=>void=()=>{};
export function Harness(){
 const[identity,setIdentity]=useState({id:1,school:1,role:'admin'}),[mode,setMode]=useState('classes');
 scope=(id,school,role='admin',token='controlled-session-'+school)=>{if(id)api.setToken(token);else api.clearToken();setIdentity({id,school,role});};configure=setMode;
 const user:User|null=identity.id?{id:identity.id,school_id:identity.school,role:identity.role as User['role'],first_name:'Controlled',last_name:'Only',email:'controlled@synthetic.test'}:null;
 const ctx:AuthContextType={user,currentViewRole:identity.role as User['role'],isAuthenticated:!!user,isDeveloper:false,isLoading:false,currentSchoolId:identity.school,availableSchools:[],login:async()=>false,logout:()=>scope(0,identity.school),switchRole:()=>{},switchSchool:async s=>scope(identity.id,s)};
 const fields:Field[]=[{key:'name',label:'Name',required:true},{key:'class_id',label:'Class',reference:mode==='subjects'?'/subjects':'/classes',required:true}];
 if(mode==='shared')fields.push({key:'other_class_id',label:'Other class',reference:'/classes'});
 if(mode==='hidden')fields[1].createOnly=true;
 return <AuthContext.Provider value={ctx}><ResourcePage title="Records" endpoint="/admissions" fields={fields} columns={[{key:'name',label:'Name'}]}/></AuthContext.Provider>;
}
Object.assign(window,{refUnit:{pending,scope:(...args:Parameters<typeof scope>)=>scope(...args),configure:(mode:string)=>configure(mode),reply:(i:number,body:unknown,status=200)=>pending[i].resolve(new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})),fail:(i:number)=>pending[i].reject(new TypeError('Controlled network disconnect'))}});
createRoot(document.getElementById('root')!).render(<Harness/>);
