// Component boundary proof only. Controlled HTTP responses do not establish database acceptance.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Toaster} from 'sonner';
import {AuthContext,type AuthContextType,type UserRole} from '../../../src/contexts/auth-state';
import {ExportDropdown} from '../../../src/components/export/ExportDropdown';
import api from '../../../src/lib/api';

type Pending={resolve:()=>void;signal?:AbortSignal|null};
let mode='csv',holdBody=false,held:Pending[]=[],requests=0;
let change:(what:string)=>void=()=>{};
const downloads:{name:string;bytes:string}[]=[];
const blobs=new Map<string,Blob>();let counter=0,popups=0;
URL.createObjectURL=(blob:Blob)=>{const key='blob:controlled-'+(++counter);blobs.set(key,blob);return key;};
URL.revokeObjectURL=(key:string)=>{blobs.delete(key);};
HTMLAnchorElement.prototype.click=function(){const blob=blobs.get(this.href);if(blob)void blob.text().then(bytes=>downloads.push({name:this.download,bytes}));};
window.open=()=>{popups++;return null;};
window.fetch=(_input,options={})=>{
 requests++;
 if(mode==='network')return Promise.reject(new TypeError('Synthetic network unavailable'));
 const format=String(_input).includes('/pdf')?'pdf':'csv';
 const response=new Response(format==='pdf'?'%PDF-synthetic-authorized':'server,authorized\nrow,1',{
  status:/^\d+$/.test(mode)?Number(mode):200,headers:{'Content-Type':mode==='html'?'text/html':mode==='json'?'application/json':format==='pdf'?'application/pdf':'text/csv'},
 });
 if(mode==='body-error')response.blob=()=>Promise.reject(new Error('Synthetic body interrupted'));
 if(holdBody){
  const blob=response.blob.bind(response);response.blob=()=>new Promise(resolve=>{held.push({signal:options.signal,resolve:()=>{void blob().then(resolve);}});});
  holdBody=false;
 }
 if(mode==='held')return new Promise(resolve=>held.push({signal:options.signal,resolve:()=>resolve(response)}));
 return Promise.resolve(response);
};
api.setToken('synthetic-export-token');
export function Harness(){
 const[id,setId]=useState(1),[school,setSchool]=useState(1),[role,setRole]=useState<UserRole>('admin'),[module,setModule]=useState('students'),[filter,setFilter]=useState('A'),[filename,setFilename]=useState('students'),[shown,setShown]=useState(true),[tokenVersion,setTokenVersion]=useState(0);
 change=what=>{if(what==='logout'){api.clearToken();setId(0);}if(what==='user')setId(2);if(what==='school')setSchool(2);if(what==='role')setRole('parent');if(what==='module')setModule('teachers');if(what==='filter')setFilter('B');if(what==='filename')setFilename('changed');if(what==='unmount')setShown(false);if(what==='token'){api.setToken('changed-token');setTokenVersion(tokenVersion+1);}};
 const user=id?{id,role,school_id:school,first_name:'Synthetic',last_name:'Export',email:'export@synthetic.test'}:null;
 const ctx:AuthContextType={user,isAuthenticated:!!user,isLoading:false,isDeveloper:false,currentViewRole:role,currentSchoolId:school,availableSchools:[],login:async()=>false,logout:()=>change('logout'),switchRole:setRole,switchSchool:async n=>setSchool(n)};
 return <AuthContext.Provider value={ctx}>{shown&&<ExportDropdown module={module} filename={filename} filters={{class_id:filter}} data={[{secret:'CACHED PRIVATE ROW',html:'<script>cached()</script>'}]}/>}<Toaster/></AuthContext.Provider>;
}
Object.assign(window,{exportUnit:{get downloads(){return downloads;},get popups(){return popups;},get requests(){return requests;},get held(){return held.length;},get signalsAborted(){return held.map(x=>x.signal?.aborted);},mode:(value:string)=>{mode=value;},bodyHold:()=>{holdBody=true;},release:()=>{const pending=held;held=[];for(const p of pending)p.resolve();},scope:(what:string)=>change(what),tokenOnly:()=>api.setToken('changed-without-render')}});
createRoot(document.getElementById('root')!).render(<Harness/>);
