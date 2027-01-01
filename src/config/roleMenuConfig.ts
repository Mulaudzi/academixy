import {
  Activity, Award, BarChart3, BookOpen, Building2, CalendarDays, ClipboardList, Code2, CreditCard,
  FileText, GraduationCap, HelpCircle, LayoutDashboard, MessageSquare, Settings, Shield,
  Truck, User, UserPlus, Users, type LucideIcon,
} from 'lucide-react';
import type { User as WorkspaceUser } from '@/contexts/auth-state';
import { canAct, canOpen } from '@/config/navigationAccess';
import { schoolTerminology } from '@/lib/schoolProfile';

export interface MenuItem {
  divider?:boolean;
  icon?: LucideIcon;
  label: string;
  href?: string;
  children?: MenuItem[];
}

const page = (label: string, href: string, icon?: LucideIcon): MenuItem => ({ label, href, icon });
const workspace = (label: string, path: string, icon?: LucideIcon): MenuItem => page(label, '/dashboard' + path, icon);
const group = (label: string, icon: LucideIcon, children: MenuItem[]): MenuItem => ({ label, icon, children });

export function filterMenu(items: readonly MenuItem[], allowed: (href: string) => boolean): MenuItem[] {
  return items.flatMap(item => {
    const children = filterMenu(item.children ?? [], allowed);
    const href = item.href && allowed(item.href) ? item.href : undefined;
    return href || children.length ? [{ ...item, href, children }] : [];
  });
}

export function menuForSession(user: WorkspaceUser | null): MenuItem[] {
  if (!user) return [];
  const terms = schoolTerminology(user.school_type);
  const home = (label:string) => workspace(label,'',LayoutDashboard);
  const support = page('Help','/help-center',HelpCircle);
  const profile = workspace('My profile','/'+user.role+'-profile',User);
  const activity = workspace('Activity','/activity/full',Shield);
  const register = workspace('Register','/attendance',ClipboardList);
  const events = workspace('Events','/events',CalendarDays);
  const admissions = workspace('Admissions','/admissions',UserPlus);
  const links = (entries:string[][]) => entries.map(([name,path])=>workspace(name,path));
  const messages = workspace('Messages','/school-inbox',MessageSquare);
  const people = group('People',Users,links([[terms.learnerPlural,'/students'],[terms.educatorPlural,'/teachers'],
    [terms.guardianPlural,'/parents'],['Staff',canOpen(user,'/dashboard/staff')?'/staff':'/drivers'],['Import school data','/people-import'],['Roster onboarding','/roster-onboarding']]));
  const life = [workspace('Library','/library'),page('Digital Library','/communications/library'),workspace('Transport','/transport'),workspace('Opportunities','/opportunities')];
  const tests = links([['Assignments','/assignments'],[terms.assessmentPlural,'/exams'],[terms.gradePlural,'/grades']]);
  const settings = workspace('Settings','/settings',Settings);
  const menus: Record<WorkspaceUser['role'],MenuItem[]> = {
    student:[home('My day'),workspace('My '+terms.subjectPlural.toLowerCase(),'/classes',BookOpen),workspace('Campus life','/campus-life',Award),messages,profile,support],
    parent:[home('My children'),workspace('Class books','/family-books',BookOpen),group('Reports',BarChart3,[workspace('My children','/students'),workspace('Results','/grades'),register]),
      group('Health',Shield,links([['Health records','/health'],['Discipline','/discipline']])),messages,group('School life',Award,[...life,events]),profile,support],
    teacher:[home('My day'),workspace('My '+terms.subjectPlural.toLowerCase(),'/classes',BookOpen),register,group('Marking',ClipboardList,[...tests,workspace('Class reports','/reports')]),
      workspace('My timetable','/timetable',CalendarDays),workspace('My '+terms.learnerPlural.toLowerCase(),'/students',Users),messages,
      group('Campus life',Award,[workspace('Classroom','/classroom',GraduationCap),...life,events]),profile,support],
    admin:[home('Campus today'),admissions,people,group('Academics',BookOpen,links([[terms.classPlural,'/classes'],[terms.subjectPlural,'/subjects'],['Classroom','/classroom']])),
      workspace('Timetable','/timetable',CalendarDays),register,group('Tests and marks',ClipboardList,tests),events,messages,
      group('Services',Award,[...life,...links([['Health','/health'],['Discipline','/discipline'],['Alumni','/alumni']])]),
      workspace('Reports','/reports',BarChart3),group('Settings',Settings,[workspace('School settings','/settings?tab=school'),activity]),support],
    staff:[home('My tasks'),workspace('Library desk','/library',BookOpen),workspace('Transport desk','/transport',Truck),events,messages,profile,support],
    driver:[workspace('My route','',Truck),workspace('Passengers','/passengers',Users),workspace('My vehicle','/transport?view=vehicles',Truck),messages,profile,support],
    master:[home('My schools'),workspace('Compare','/reports',BarChart3),admissions,people,group('Calendars',CalendarDays,[events,workspace('Timetable','/timetable')]),
      messages,activity,group('Settings',Settings,[workspace('School groups','/school-groups'),workspace('Group settings','/settings')]),support],
    owner:[home('My schools'),workspace('Customers','/customers',Users),group('Business',BarChart3,[
      workspace('Schools','/schools',Building2),workspace('Plans','/subscriptions',CreditCard),...links([['Revenue','/analytics/revenue'],['Growth','/analytics/growth'],['Platform health','/analytics/health']])]),
      messages,activity,settings,support],
    developer:[home('System status'),workspace('Errors','?view=errors',FileText),workspace('Integrations','?view=integrations',Code2),workspace('Test a role','?view=test-roles',Users),support]
  };
  const breaks:Record<WorkspaceUser['role'],string[]>={
    student:['Campus life','My profile'],parent:['Reports','My profile'],teacher:['Register','Messages','Help'],
    admin:['People','Events','Reports'],staff:['Library desk','Messages'],driver:['Passengers','Messages'],
    master:['Compare','Messages'],owner:['Customers','Messages','Settings'],developer:['Errors','Help']
  };
  menus[user.role].splice(1,0,workspace(user.role==='parent'?'Family planner':'My family','/my-family',Users));
  const helpIndex=menus[user.role].indexOf(support);
  menus[user.role].splice(helpIndex<0?menus[user.role].length:helpIndex,0,workspace('My work documents','/work-documents',FileText));
  const messagesIndex=menus[user.role].indexOf(messages);
  if(messagesIndex!==-1)menus[user.role].splice(messagesIndex,0,workspace('Tasks','/tasks',ClipboardList),workspace('Meetings','/meetings',CalendarDays),workspace(['parent','student'].includes(user.role)?'Learner reports':'Work reports','/work-reports',FileText));
  const adminLinks=[workspace('School setup','/school-setup'),workspace('Create user','/create-user'),workspace('Organisation & access','/organisation'),workspace('Employment profiles','/employment'),workspace('Communication credits','/communication-credits')];
  if (canAct(user,'settings:roles')) adminLinks.push(workspace('Roles & permissions','/settings?tab=roles',Shield));
  if (!['owner','admin','master'].includes(user.role)) adminLinks.push(activity);
  menus[user.role].splice(1,0,group('Administration',Building2,adminLinks));
  return filterMenu(menus[user.role],href=>canOpen(user,href)).map(item=>({
    ...item,divider:breaks[user.role].includes(item.label),
    href:item.href ?? '/dashboard?area='+encodeURIComponent(item.label==='Academics'?'courses':item.label.toLowerCase().replace(/ /g,'-'))
  }));
}

export function menuDestinations(items: readonly MenuItem[]): MenuItem[] {
  return items.flatMap(item => [...(item.href ? [item] : []), ...menuDestinations(item.children ?? [])]);
}
