import {createRoot} from 'react-dom/client';
import {AuthContext,type AuthContextType,type User} from '../../src/contexts/auth-state';
import {ResourcePage} from '../../src/components/core/ResourcePage';
import api from '../../src/lib/api';
localStorage.setItem('auth_token','synthetic-import-test-token');
const posts:{url:string;body:unknown;key:string|null}[]=[];
let failNextList=false;
let previewGate:Promise<void>|null=null,releasePreview:undefined|(()=>void);
window.fetch=async(input,options={})=>{
 const url=String(input);if(options.method==='POST')posts.push({url,body:JSON.parse(String(options.body)),key:new Headers(options.headers).get('Idempotency-Key')});
 if(url.includes('/imports/students/preview')&&previewGate)await previewGate;
 if((options.method??'GET')==='GET'&&failNextList){failNextList=false;return new Response(JSON.stringify({success:false,message:'Synthetic refresh failure',data:null}),{status:503,headers:{'Content-Type':'application/json'}});}
 const data=url.includes('/imports/students/preview')?{valid:true,token:'11111111-1111-4111-8111-111111111111',rows:[{row:2,values:{first_name:'Ada',last_name:'Lovelace',email:'ada@example.test',grade:'10'}},{row:3,values:{first_name:'Grace',last_name:'Hopper',email:'grace@example.test',grade:'11'}}],errors:[]}:url.includes('/imports/students/commit')?{token:'11111111-1111-4111-8111-111111111111',outcome:'COMMITTED',created:[{row:2,code:'studentcode01',record_id:'STU1'},{row:3,code:'studentcode02',record_id:'STU2'}],count:2}:{students:[]};
 return new Response(JSON.stringify({success:true,data,message:'Success'}),{status:url.includes('/commit')?201:200,headers:{'Content-Type':'application/json'}});
};
const user:User={id:1,school_id:1,role:'admin',first_name:'Import',last_name:'Test',email:'import@synthetic.test'};
const ctx:AuthContextType={user,currentViewRole:'admin',isAuthenticated:true,isDeveloper:false,isLoading:false,currentSchoolId:1,availableSchools:[],login:async()=>false,logout:()=>{},switchRole:()=>{},switchSchool:async()=>{}};
Object.assign(window,{importUnit:{posts,token:()=>api.getToken(),failNextList:()=>{failNextList=true;},holdPreview:()=>{previewGate=new Promise(resolve=>{releasePreview=resolve;});},releasePreview:()=>{releasePreview?.();previewGate=null;releasePreview=undefined;}}});
createRoot(document.getElementById('root')!).render(<AuthContext.Provider value={ctx}><ResourcePage importable title="Students" endpoint="/students" fields={[{key:'first_name',label:'First name',required:true},{key:'last_name',label:'Last name',required:true},{key:'email',label:'Email',type:'email'},{key:'password',label:'Password',type:'password',createOnly:true},{key:'grade',label:'Grade'}]} columns={[{key:'first_name',label:'First name'}]}/></AuthContext.Provider>);
