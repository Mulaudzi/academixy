// Component-state proof only: controlled promises are never database acceptance.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AuthContext,type AuthContextType,type User,type UserRole} from '../../src/contexts/auth-state';
import {AdmissionActions} from '../../src/components/core/AdmissionActions';
import {ExamMarks} from '../../src/components/core/ExamMarks';
import type {Row} from '../../src/components/core/ResourcePage';
type Request={url:string;method:string;body:Record<string,unknown>;resolve:()=>void};
const requests:Request[]=[];let held:Request[]=[];let pattern='',failPattern='',reloads=0;
let admission:Row={id:1,school_id:1,status:'pending',updated_at:'original'};
let exam:Row={id:10,school_id:1,class_id:11,name:'Unit Exam',total_marks:100,marks_context:'a'.repeat(64),results:[{student_id:1,marks_obtained:60,revision:1}]};
let students:Row[]=[{id:1,school_id:1,class_id:11,first_name:'Alpha',last_name:'Unit'}];
let change:(id:number,school:number,role:UserRole)=>void=()=>{},changeRecord:(row:Row)=>void=()=>{},changeExam:(row:Row)=>void=()=>{},unmount:()=>void=()=>{};
localStorage.setItem('auth_token','unit-only-not-real');
window.fetch=(input,options={})=>{
 const url=String(input),method=options.method??'GET',path=new URL(url,location.href),body=JSON.parse(String(options.body??'{}')) as Record<string,unknown>;
 let data:unknown={},meta:unknown;
 if(method==='GET'&&path.pathname.startsWith('/api/admissions/'))data={...admission};
 if(method==='GET'&&path.pathname.startsWith('/api/exams/'))data={...exam,results:(exam.results as Row[]).map(r=>({...r}))};
 if(method==='GET'&&path.pathname==='/api/students'){
  const page=Number(path.searchParams.get('page')??1);data=students.slice((page-1)*100,page*100).map(r=>({...r}));meta={total:students.length,page,limit:100,pages:Math.ceil(students.length/100)};
 }
 if(method==='PUT'&&path.pathname.endsWith('/status'))admission={...admission,status:body.status};
 if(method==='POST'&&path.pathname.endsWith('/enroll'))admission={...admission,status:'enrolled'};
 if(method==='POST'&&path.pathname.endsWith('/marks')){
  const saved=new Map((exam.results as Row[]).map(r=>[Number(r.student_id),r]));
  for(const r of body.marks as Row[])saved.set(Number(r.student_id),{...r,revision:Number(saved.get(Number(r.student_id))?.revision??0)+1});exam={...exam,results:[...saved.values()]};
 }
 const failed=failPattern&&url.includes(failPattern);if(failed)failPattern='';
 const response=new Response(JSON.stringify({success:!failed,data,meta,message:failed?'Intentional controlled failure':undefined}),{status:failed?503:200,headers:{'Content-Type':'application/json'}});
 return new Promise<Response>(resolve=>{const request={url,method,body,resolve:()=>resolve(response)};requests.push(request);if(pattern&&url.includes(pattern)){pattern='';held.push(request);}else request.resolve();});
};
export function Harness(){
 const[identity,setIdentity]=useState<{id:number;school:number;role:UserRole}>({id:1,school:1,role:'admin'}),[record,setRecord]=useState({...admission}),[shownExam,setExam]=useState({...exam}),[shown,setShown]=useState(true);
 change=(id,school,role)=>setIdentity({id,school,role});changeRecord=setRecord;changeExam=setExam;unmount=()=>setShown(false);
 const user:User|null=identity.id?{id:identity.id,school_id:identity.school,role:identity.role,first_name:'Unit',last_name:'Only',email:'unit@synthetic.test'}:null;
 const ctx:AuthContextType={user,currentViewRole:identity.role,isAuthenticated:!!user,isDeveloper:false,isLoading:false,currentSchoolId:identity.school,availableSchools:[],login:async()=>false,logout:()=>change(0,1,'admin'),switchRole:()=>{},switchSchool:async school=>change(identity.id,school,identity.role)};
 const reload=async()=>{reloads++;setRecord({...admission});};
 return <AuthContext.Provider value={ctx}>{shown&&(location.hash==='#admission'?<AdmissionActions record={record} reload={reload}/>:<ExamMarks exam={shownExam}/>)}</AuthContext.Provider>;
}
Object.assign(window,{modalUnit:{requests,get held(){return held.length;},get reloads(){return reloads;},hold:(p:string)=>{pattern=p;},fail:(p:string)=>{failPattern=p;},release:()=>{const list=held;held=[];for(const r of list)r.resolve();},serverAdmission:(status:string)=>{admission={...admission,status};},record:(status:string)=>{admission={...admission,status};changeRecord({...admission});},scope:(id:number,school:number,role:UserRole='admin')=>change(id,school,role),exam:()=>{exam={...exam,id:20,class_id:12,name:'Changed Exam',results:[]};changeExam({...exam});},roster:(count:number)=>{students=Array.from({length:count},(_,i)=>({id:i+1,school_id:1,class_id:11,first_name:'Student'+(i+1),last_name:'Unit'}));},beta:()=>{students=[{id:2,school_id:1,class_id:11,first_name:'Beta',last_name:'Unit'}];exam={...exam,results:[{student_id:2,marks_obtained:25,revision:1}]};},duplicates:()=>{exam={...exam,results:[{student_id:1,marks_obtained:60,revision:1},{student_id:1,marks_obtained:70,revision:1}]};},unmount:()=>unmount()}});
createRoot(document.getElementById('root')!).render(<Harness/>);
