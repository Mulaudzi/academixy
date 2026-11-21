import {createRoot} from 'react-dom/client';
import {AuthContext,type AuthContextType,type User} from '../../src/contexts/auth-state';
import {ResourcePage} from '../../src/components/core/ResourcePage';
import api from '../../src/lib/api';
localStorage.setItem('auth_token','synthetic-import-test-token');
const posts:unknown[]=[];
window.fetch=async(_input,options={})=>{
 if(options.method==='POST')posts.push(JSON.parse(String(options.body)));
 return new Response(JSON.stringify({success:true,data:options.method==='POST'?{id:posts.length}:{students:[]}}),{status:options.method==='POST'?201:200,headers:{'Content-Type':'application/json'}});
};
const user:User={id:1,school_id:1,role:'admin',first_name:'Import',last_name:'Test',email:'import@synthetic.test'};
const ctx:AuthContextType={user,currentViewRole:'admin',isAuthenticated:true,isDeveloper:false,isLoading:false,currentSchoolId:1,availableSchools:[],login:async()=>false,logout:()=>{},switchRole:()=>{},switchSchool:async()=>{}};
Object.assign(window,{importUnit:{posts,token:()=>api.getToken()}});
createRoot(document.getElementById('root')!).render(<AuthContext.Provider value={ctx}><ResourcePage importable title="Students" endpoint="/students" fields={[{key:'first_name',label:'First name',required:true},{key:'last_name',label:'Last name',required:true},{key:'email',label:'Email',type:'email'},{key:'password',label:'Password',type:'password',createOnly:true},{key:'grade',label:'Grade'}]} columns={[{key:'first_name',label:'First name'}]}/></AuthContext.Provider>);
