import type {UserRole} from '@/contexts/AuthContext';
import {schoolTerminology,type SchoolType} from '@/lib/schoolProfile';
import {workflowTutorials} from '@/lib/workflowTutorials';

export type TutorialStep={title:string;content:string;action:string;path:string};
export type Tutorial={id:number;key:string;title:string;description:string;icon:string;duration:string;roles:UserRole[];steps:TutorialStep[];videoSlides?:string[];category?:string};
const allRoles:UserRole[]=['developer','owner','master','admin','teacher','student','parent','staff','driver'];
const leaders:UserRole[]=['developer','owner','master','admin'];
const educators:UserRole[]=[...leaders,'teacher'];

const catalogue:Tutorial[]=[
 {id:1,key:'getting-started',title:'Getting Started with Academixy',description:'Learn the workspace and the actions available to your role',icon:'🚀',duration:'5 min',roles:allRoles,videoSlides:['Meet your role-aware dashboard','Use the sidebar to open authorized work','Open page help whenever you are unsure','Your tutorial progress follows your account'],steps:[
  {title:'Welcome to Academixy',content:'Academixy connects people, academics and school operations in one role-aware workspace.',action:'Start Here',path:'/dashboard'},
  {title:'Dashboard overview',content:'Your dashboard uses records that your account is allowed to see. It never invents school figures.',action:'View Dashboard',path:'/dashboard'},
  {title:'Your account',content:'Review your profile picture, personal details and account settings.',action:'Open Account Settings',path:'/dashboard/settings'},
  {title:'Help anywhere',content:'Use Help for this page in the top bar to see guidance without leaving your work.',action:'Open Support',path:'/help-center'},
 ]},
 {id:2,key:'student-quick-start',title:'My Simple Student Guide',description:'A short guide to the things learners use most',icon:'🎒',duration:'3 min',roles:['student'],videoSlides:['See today’s school overview','Check assignments and attendance','Review published grades','Find events and opportunities'],steps:[
  {title:'Your dashboard',content:'Start here to see the learner information connected to your account.',action:'My Dashboard',path:'/dashboard'},
  {title:'Your assignments',content:'Open assignments to see work shared with your class.',action:'View Assignments',path:'/dashboard/assignments'},
  {title:'Attendance and grades',content:'Review your own authorized attendance and published academic results.',action:'View Grades',path:'/dashboard/grades'},
  {title:'School opportunities',content:'Find competitions, workshops and applications selected for learners.',action:'View Opportunities',path:'/dashboard/opportunities'},
 ]},
 {id:3,key:'admissions',title:'Admissions and Enrollment',description:'Move applicants into accurate learner records',icon:'📝',duration:'7 min',roles:leaders,videoSlides:['Capture an application','Review before accepting','Create the learner record once','Connect class and guardian records'],steps:[
  {title:'Admissions list',content:'Review applications before creating permanent learner records.',action:'Open Admissions',path:'/dashboard/admissions'},
  {title:'Add or import learners',content:'Use a reviewed form or workbook so repeated data entry is reduced.',action:'Open Learners',path:'/dashboard/students'},
  {title:'Connect related records',content:'Assign the learner to a class and connect guardians instead of duplicating details.',action:'Open Classes',path:'/dashboard/classes'},
 ]},
 {id:4,key:'attendance',title:'Attendance Workflow',description:'Record and review attendance safely',icon:'✅',duration:'4 min',roles:educators,videoSlides:['Choose the correct date and class','Mark each learner once','Review absences before saving','Use reports to spot patterns'],steps:[
  {title:'Open attendance',content:'Confirm the date and class before marking learners.',action:'Record Attendance',path:'/dashboard/attendance'},
  {title:'Review patterns',content:'Use real attendance summaries rather than manually recalculating totals.',action:'View Reports',path:'/dashboard/reports'},
 ]},
 {id:5,key:'grades',title:'Grades and Results',description:'Create assessments, record marks and review results',icon:'📊',duration:'6 min',roles:educators,videoSlides:['Create the assessment context','Enter each result once','Review calculations and privacy','Publish only reviewed results'],steps:[
  {title:'Subjects and assessments',content:'Create subjects and exams before entering marks so every result has the right context.',action:'Open Exams',path:'/dashboard/exams'},
  {title:'Record marks',content:'Enter and review results. Duplicate assessment results are rejected by the database.',action:'Manage Grades',path:'/dashboard/grades'},
  {title:'Review reports',content:'Check academic summaries before sharing any result.',action:'View Reports',path:'/dashboard/reports'},
 ]},
 {id:6,key:'people-import',title:'Import People from Excel or CSV',description:'Add learners, parents, teachers and staff with less typing',icon:'📥',duration:'6 min',roles:leaders,videoSlides:['Download the template','Complete supported columns','Validate every sheet','Review then commit once'],steps:[
  {title:'Choose an import type',content:'Select the people directory you are importing and download its supported template.',action:'Open People Import',path:'/dashboard/people-import'},
  {title:'Validate first',content:'Academixy validates the full workbook before committing any rows.',action:'Review Import',path:'/dashboard/people-import'},
 ]},
 {id:7,key:'school-branding',title:'School Branding',description:'Place your logo and colours alongside Academixy',icon:'🎨',duration:'3 min',roles:leaders,videoSlides:['Open School settings','Upload a safe logo','Choose readable colours','Preview co-branding before saving'],steps:[
  {title:'Open school settings',content:'Branding changes presentation only and never grant permissions.',action:'Open Branding',path:'/dashboard/settings?tab=school'},
  {title:'Upload and preview',content:'Use a PNG, JPEG or WebP logo and check the co-branding preview.',action:'View Branding',path:'/dashboard/settings?tab=school'},
 ]},
 {id:8,key:'user-management',title:'Users and Access',description:'Add people and keep permissions intentional',icon:'👥',duration:'5 min',roles:leaders,videoSlides:['Create the person record','Use a unique email','Assign only the necessary role','Review access before inviting'],steps:[
  {title:'Add users',content:'Create accounts from School settings and use the least privileged role needed.',action:'Manage Users',path:'/dashboard/settings?tab=users'},
  {title:'People directories',content:'Keep person details in the matching directory so related workflows can reuse them.',action:'Open People',path:'/dashboard/students'},
 ]},
 {id:9,key:'communications',title:'Communications Mastery',description:'Learn contacts, templates and reviewed campaigns',icon:'💬',duration:'5 min',roles:leaders,videoSlides:['Organise contacts','Use approved placeholders','Review recipients','Send only through enabled providers'],steps:[
  {title:'Contacts',content:'Organise school-scoped contacts into clear groups.',action:'Open Contacts',path:'/communications/contacts'},
  {title:'Templates',content:'Use placeholders for recipient details and review the rendered message.',action:'Open Templates',path:'/dashboard/templates'},
  {title:'Campaigns',content:'Choose recipients carefully and review before scheduling.',action:'Open Campaigns',path:'/communications/campaigns'},
 ]},
 {id:10,key:'library',title:'Library Management',description:'Manage resources and circulation',icon:'📚',duration:'5 min',roles:[...leaders,'staff'],videoSlides:['Create the book record','Keep borrower scope private','Record issue and return','Review overdue items'],steps:[
  {title:'Library records',content:'Add resources with accurate identifiers and availability.',action:'Open Library',path:'/dashboard/library'},
  {title:'Circulation',content:'Record issue and return actions so stock stays accurate.',action:'Manage Library',path:'/dashboard/library'},
 ]},
 ...workflowTutorials,
];

const originalCategories:Record<string,string>={
 'getting-started':'Setup and access','student-quick-start':'My school',admissions:'People',attendance:'Academics',grades:'Academics',
 'people-import':'People','school-branding':'Setup and access','user-management':'Setup and access',communications:'Communications',library:'Campus life',
};

const schoolDescriptions:Record<SchoolType,string>={primary:'primary-school grades, classes and guardians',high_school:'high-school subjects, assessments and grades',combined:'primary and high-school phases',college:'college programmes, courses and cohorts',university:'university faculties, programmes and modules'};
function adaptCopy(text:string,schoolType?:SchoolType|null){
 if(!schoolType)return text;const terms=schoolTerminology(schoolType);const pairs:[RegExp,string][]=[
  [/Learners/g,terms.learnerPlural],[/learners/g,terms.learnerPlural.toLowerCase()],[/Learner/g,terms.learnerSingular],[/learner/g,terms.learnerSingular.toLowerCase()],
  [/\bClasses\b/g,terms.classPlural],[/\bclasses\b/g,terms.classPlural.toLowerCase()],[/\bClass\b/g,terms.classSingular],[/\bclass\b/g,terms.classSingular.toLowerCase()],
  [/Subjects/g,terms.subjectPlural],[/subjects/g,terms.subjectPlural.toLowerCase()],[/Subject/g,terms.subjectSingular],[/subject/g,terms.subjectSingular.toLowerCase()],
  [/Teachers/g,terms.educatorPlural],[/teachers/g,terms.educatorPlural.toLowerCase()],[/Teacher/g,terms.educatorSingular],[/teacher/g,terms.educatorSingular.toLowerCase()],
  [/Guardians/g,terms.guardianPlural],[/guardians/g,terms.guardianPlural.toLowerCase()],[/Parents/g,terms.guardianPlural],[/parents/g,terms.guardianPlural.toLowerCase()],
  [/Exams/g,terms.assessmentPlural],[/exams/g,terms.assessmentPlural.toLowerCase()],[/Grades/g,terms.gradePlural],[/grades/g,terms.gradePlural.toLowerCase()],
 ];return pairs.reduce((value,[pattern,replacement])=>value.replace(pattern,replacement),text);
}
export function tutorialsForRole(role:UserRole,schoolType?:SchoolType|null){
 const context=schoolType?schoolDescriptions[schoolType]:'your school structure';
 return catalogue.filter(item=>item.roles.includes(role)).map(item=>({...item,category:item.category??originalCategories[item.key],title:adaptCopy(item.title,schoolType),description:`${adaptCopy(item.description,schoolType)} · Adapted for ${context}`,videoSlides:item.videoSlides?.map(slide=>adaptCopy(slide,schoolType)),steps:item.steps.map(step=>({...step,title:adaptCopy(step.title,schoolType),content:adaptCopy(step.content,schoolType),action:adaptCopy(step.action,schoolType)}))}));
}
export const tutorialById=(id:number,role:UserRole,schoolType?:SchoolType|null)=>tutorialsForRole(role,schoolType).find(item=>item.id===id)??null;
export const tutorials=catalogue;
