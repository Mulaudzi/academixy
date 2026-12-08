import {
  Activity, Award, BarChart3, BookOpen, Building2, ClipboardList, Code2, CreditCard, FileText, GraduationCap,
  HelpCircle, LayoutDashboard, MessageSquare, Send, Settings, Shield, TrendingUp, User, UserPlus, Users,
  type LucideIcon,
} from 'lucide-react';
import type { User as WorkspaceUser } from '@/contexts/auth-state';
import { canOpen } from '@/config/navigationAccess';
import { schoolTerminology } from '@/lib/schoolProfile';

export interface MenuItem {
  icon?: LucideIcon;
  label: string;
  href?: string;
  children?: MenuItem[];
}

const page = (label: string, href: string, icon?: LucideIcon): MenuItem => ({ label, href, icon });
const workspace = (label: string, path: string, icon?: LucideIcon) => page(label, '/dashboard' + path, icon);

const menuItems: MenuItem[] = [
  workspace('Dashboard', '', LayoutDashboard),
  { icon: Building2, label: 'Schools & Plans', children: [
    workspace('My Schools', '/schools'),
    workspace('School Groups', '/school-groups'),
    workspace('Active Plans', '/subscriptions'),
    workspace('Customer Management', '/customers'),
  ] },
  { icon: BarChart3, label: 'Platform Analytics', children: [
    workspace('Revenue & Plans', '/analytics/revenue'),
    workspace('Growth Metrics', '/analytics/growth'),
    workspace('Platform Health', '/analytics/health'),
  ] },
  workspace('School Reports', '/reports', FileText),
  { icon: Shield, label: 'Audit', children: [workspace('Activity Logs', '/activity/full')] },
  workspace('School Inbox', '/school-inbox', MessageSquare),
  { icon: Users, label: 'People', children: [
    workspace('Students', '/students'), workspace('Teachers', '/teachers'), workspace('Parents', '/parents'),
    workspace('Staff', '/staff'), workspace('Drivers', '/drivers'), workspace('Import school data', '/people-import'),
    workspace('Roster onboarding', '/roster-onboarding'),
  ] },
  workspace('Admissions', '/admissions', UserPlus),
  { icon: BookOpen, label: 'Academics', children: [
    workspace('Classes', '/classes'), workspace('Subjects', '/subjects'), workspace('Timetable', '/timetable'),
    workspace('Classroom', '/classroom'), workspace('Exams', '/exams'), workspace('Grades', '/grades'),
    workspace('Assignments', '/assignments'),
  ] },
  workspace('Attendance', '/attendance', ClipboardList),
  { icon: CreditCard, label: 'Finance', children: [
    workspace('Fee Structures', '/fees'), workspace('Invoices', '/invoices'), workspace('Payments', '/payments'),
    workspace('Payroll', '/payroll'), workspace('Accounting Ledger', '/accounting'),
  ] },
  { icon: Send, label: 'Communications', children: [
    page('Hub & SMS Portal', '/communications'), workspace('Notifications', '/notifications'),
    page('Contacts', '/communications/contacts'), page('Campaign Drafts', '/communications/campaigns'),
    workspace('Templates', '/templates'), workspace('Bulk Messaging', '/bulk-messaging'),
    workspace('Notification Logs', '/notification-logs'), page('Files', '/communications/files'),
    page('Credits', '/communications/credits'), page('School Profile Setup', '/communications/profile-setup'),
  ] },
  { icon: Award, label: 'Campus Life', children: [
    workspace('Book Library', '/library'), page('Digital Library', '/communications/library'),
    workspace('Transport', '/transport'), workspace('Events', '/events'), workspace('Opportunities', '/opportunities'),
    workspace('Health Records', '/health'), workspace('Discipline', '/discipline'),
  ] },
  workspace('Tasks', '/tasks', ClipboardList),
  workspace('Alumni', '/alumni', TrendingUp),
  ...['student', 'teacher', 'parent', 'staff', 'driver'].map(role =>
    workspace(role === 'driver' ? 'My Driver Profile' : 'My Profile', '/' + role + '-profile', User)),
  { icon: Activity, label: 'System', children: [workspace('Backup Manager', '/developer/backups')] },
  { icon: Code2, label: 'Developer Tools', children: [
    workspace('Automated Tests', '/developer/automated-tests'), workspace('Test Agent', '/developer/test-agent'),
    workspace('API Tester', '/developer/api-tester'), workspace('Schema Editor', '/developer/schema'),
    workspace('Seed Database', '/developer/seed'),
  ] },
  page('Help Center', '/help-center', HelpCircle),
  page('Learning Center', '/communications/onboarding', GraduationCap),
  workspace('Settings', '/settings', Settings),
];

export function filterMenu(items: readonly MenuItem[], allowed: (href: string) => boolean): MenuItem[] {
  return items.flatMap(item => {
    const children = filterMenu(item.children ?? [], allowed);
    const href = item.href && allowed(item.href) ? item.href : undefined;
    return href || children.length ? [{ ...item, href, children }] : [];
  });
}

export function menuForSession(user: WorkspaceUser | null): MenuItem[] {
  const terms = schoolTerminology(user?.school_type);
  const labels: Record<string, string> = {
    Students: terms.learnerPlural, Teachers: terms.educatorPlural, Parents: terms.guardianPlural,
    Classes: terms.classPlural, Subjects: terms.subjectPlural, Exams: terms.assessmentPlural, Grades: terms.gradePlural,
  };
  function relabel(items: MenuItem[]): MenuItem[] {
    return items.map(item => ({ ...item, label: labels[item.label] ?? item.label, children: relabel(item.children ?? []) }));
  }
  return relabel(filterMenu(menuItems, href => canOpen(user, href)));
}

export function menuDestinations(items: readonly MenuItem[]): MenuItem[] {
  return items.flatMap(item => [...(item.href ? [item] : []), ...menuDestinations(item.children ?? [])]);
}
