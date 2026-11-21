import type {UserRole} from '@/contexts/AuthContext';

export type TutorialStep={title:string;content:string;action:string;path:string};
export type Tutorial={id:number;title:string;description:string;icon:string;duration:string;roles:UserRole[];steps:TutorialStep[]};
const allRoles:UserRole[]=['developer','owner','master','admin','teacher','student','parent','staff','driver'];
const schoolLeaders:UserRole[]=['developer','owner','master','admin'];

export const tutorials:Tutorial[]=[
 {id:1,title:'Getting Started with Academixy',description:'Learn the basics and navigate through the system',icon:'🚀',duration:'8 min',roles:allRoles,steps:[
  {title:'Welcome to Academixy',content:'This is your school management platform. Manage people, academics, operations and communications from one workspace.',action:'Start Here',path:'/dashboard'},
  {title:'Dashboard Overview',content:'Your dashboard shows current school metrics and the actions available to your role.',action:'View Dashboard',path:'/dashboard'},
  {title:'Your Account',content:'Review your own account details and the settings available to your role.',action:'Open Account Settings',path:'/dashboard/settings'},
  {title:'Opportunity Hub',content:'See current opportunities, competitions, jobs, workshops and applications published for your role.',action:'View Opportunities',path:'/dashboard/opportunities'},
 ]},
 {id:2,title:'Communications Mastery',description:'Learn contacts, templates and campaigns',icon:'💬',duration:'5 min',roles:schoolLeaders,steps:[
  {title:'Adding Contacts',content:'Import contacts or add them individually, then organise them into school-scoped groups.',action:'Add Contacts',path:'/communications/contacts'},
  {title:'Creating Groups',content:'Groups target the right role, class, grade or department.',action:'Manage Groups',path:'/communications/contacts'},
  {title:'Building Campaigns',content:'Create a reviewed message, choose recipients and schedule delivery.',action:'Create Campaign',path:'/communications/campaigns'},
  {title:'Tracking Results',content:'Review delivery and engagement without exposing recipients across schools.',action:'View Campaigns',path:'/communications/campaigns'},
 ]},
 {id:3,title:'Library Management',description:'Set up and manage school resources',icon:'📚',duration:'6 min',roles:[...schoolLeaders,'staff'],steps:[
  {title:'Creating Sections',content:'Organise books and resources into meaningful school sections.',action:'Open Library',path:'/dashboard/library'},
  {title:'Uploading Resources',content:'Upload resources with the correct visibility and access level.',action:'Manage Resources',path:'/dashboard/library'},
  {title:'Managing Access',content:'Review who can view each private resource.',action:'Review Library',path:'/dashboard/library'},
 ]},
 {id:4,title:'Advanced Features',description:'Explore administrator workflows',icon:'⚡',duration:'10 min',roles:schoolLeaders,steps:[
  {title:'Student Enrollment',content:'Import or add learners, then connect them to classes and guardians.',action:'Add Students',path:'/dashboard/students'},
  {title:'Staff Management',content:'Manage teachers and staff without granting permissions through school type.',action:'Manage Staff',path:'/dashboard/staff'},
  {title:'Attendance Tracking',content:'Record daily attendance and review patterns.',action:'Record Attendance',path:'/dashboard/attendance'},
  {title:'Grade Management',content:'Create subjects, exams and verified marks.',action:'Manage Grades',path:'/dashboard/grades'},
 ]},
];

export const tutorialsForRole=(role:UserRole)=>tutorials.filter(tutorial=>tutorial.roles.includes(role));
