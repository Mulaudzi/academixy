import {
  LayoutDashboard,
  Users,
  BookOpen,
  FileText,
  CreditCard,
  MessageSquare,
  Award,
  TrendingUp,
  Settings,
  UserPlus,
  Briefcase,
  Code2,
  Building2,
  ClipboardList,
  LucideIcon,
  User,
  Activity,
  Database,
  Shield,
  BarChart3,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Calendar,
  Heart,
  Wallet,
  UsersRound,
  BookMarked,
  Bus,
  FlaskConical,
  Send,
} from "lucide-react";
import { UserRole } from "@/contexts/AuthContext";
import { isOptionalModulePathAvailable } from "@/config/moduleAvailability";
import { schoolTerminology, schoolCapabilities, type SchoolCapabilities, type SchoolType } from "@/lib/schoolProfile";

export interface MenuItem {
  icon: LucideIcon;
  label: string;
  href?: string;
  children?: { label: string; href: string }[];
  roles: UserRole[];
}

export const menuItems: MenuItem[] = [
  {icon:Bus,label:'My driver profile',href:'/dashboard/driver-profile',roles:['driver']},
  { 
    icon: LayoutDashboard, 
    label: "Dashboard", 
    href: "/dashboard",
    roles: ["developer", "owner", "master", "admin", "teacher", "student", "parent", "staff", "driver"],
  },
  // Owner-specific: Platform Management
  {
    icon: Building2,
    label: "School Groups",
    roles: ["owner"],
    children: [
      { label: "Manage Groups", href: "/dashboard/school-groups" },
      { label: "Group Analytics", href: "/dashboard/analytics" },
      { label: "Group Reports", href: "/dashboard/reports" },
    ],
  },
  {
    icon: Users,
    label: "Subscriptions",
    roles: ["owner"],
    children: [
      { label: "Active Plans", href: "/dashboard/subscriptions" },
      { label: "Billing History", href: "/dashboard/finance" },
      { label: "Customer Management", href: "/dashboard/staff" },
    ],
  },
  {
    icon: BarChart3,
    label: "Platform Analytics",
    roles: ["owner"],
    children: [
      { label: "Revenue Analytics", href: "/dashboard/reports" },
      { label: "Growth Metrics", href: "/dashboard/analytics" },
      { label: "Platform Health", href: "/dashboard/settings" },
    ],
  },
  // Developer-specific: System & Developer Tools
  {
    icon: Activity,
    label: "System",
    roles: ["developer"],
    children: [
      { label: "System Logs", href: "/dashboard/notification-logs" },
      { label: "User Sessions", href: "/dashboard/analytics" },
      { label: "Backup Manager", href: "/dashboard/developer/backups" },
      { label: "Database Health", href: "/dashboard/developer/schema" },
    ],
  },
  {
    icon: Code2,
    label: "Developer Tools",
    roles: ["developer"],
    children: [
      { label: "Automated Tests", href: "/dashboard/developer/automated-tests" },
      { label: "Test Agent", href: "/dashboard/developer/test-agent" },
      { label: "API Tester", href: "/dashboard/developer/api-tester" },
      { label: "Schema Editor", href: "/dashboard/developer/schema" },
      { label: "Seed Database", href: "/dashboard/developer/seed" },
    ],
  },
  // Master-specific: Cross-school management
  {
    icon: Building2,
    label: "Schools",
    roles: ["master"],
    children: [
      { label: "Manage Schools", href: "/dashboard/schools" },
      { label: "School Comparison", href: "/dashboard/analytics" },
      { label: "Cross-School Reports", href: "/dashboard/reports" },
      { label: "Global Settings", href: "/dashboard/settings" },
    ],
  },
  {
    icon: Shield,
    label: "Audit",
    roles: ["master"],
    children: [
      { label: "Activity Logs", href: "/dashboard/activity/full" },
    ],
  },
  {
    icon: Users,
    label: "People",
    roles: ["developer", "owner", "master", "admin"],
    children: [
      { label: "Students", href: "/dashboard/students" },
      { label: "Teachers", href: "/dashboard/teachers" },
      { label: "Parents", href: "/dashboard/parents" },
      { label: "Staff", href: "/dashboard/staff" },
      { label: "Drivers", href: "/dashboard/drivers" },
      { label: "Import school data", href: "/dashboard/people-import" },
    ],
  },
  // Admin-specific additions
  {
    icon: BarChart3,
    label: "Admin Reports",
    roles: ["admin"],
    children: [
      { label: "Incident Reports", href: "/dashboard/discipline" },
      { label: "Enrollment Stats", href: "/dashboard/admissions" },
      { label: "Attendance Reports", href: "/dashboard/attendance" },
    ],
  },
  {
    icon: Users,
    label: "My Students",
    roles: ["teacher"],
    children: [
      { label: "Class Students", href: "/dashboard/students" },
    ],
  },
  { 
    icon: UserPlus, 
    label: "Admissions", 
    href: "/dashboard/admissions",
    roles: ["developer", "master", "admin"],
  },
  {
    icon: BookOpen,
    label: "Academics",
    roles: ["developer", "master", "admin"],
    children: [
      { label: "Classes", href: "/dashboard/classes" },
      { label: "Subjects", href: "/dashboard/subjects" },
      { label: "Timetable", href: "/dashboard/timetable" },
      { label: "Exams", href: "/dashboard/exams" },
      { label: "Grades", href: "/dashboard/grades" },
      { label: "Assignments", href: "/dashboard/assignments" },
    ],
  },
  // Teacher-specific: Includes My Resources & Grade Book
  {
    icon: BookOpen,
    label: "Academics",
    roles: ["teacher"],
    children: [
      { label: "Classes", href: "/dashboard/classes" },
      { label: "Subjects", href: "/dashboard/subjects" },
      { label: "Timetable", href: "/dashboard/timetable" },
      { label: "Exams", href: "/dashboard/exams" },
      { label: "Grade Book", href: "/dashboard/grades" },
      { label: "Assignments", href: "/dashboard/assignments" },
      { label: "My Resources", href: "/dashboard/library" },
    ],
  },
  // Student-specific: My Academics + Help
  {
    icon: BookOpen,
    label: "My Academics",
    roles: ["student"],
    children: [
      { label: "My Classes", href: "/dashboard/classes" },
      { label: "My Timetable", href: "/dashboard/timetable" },
      { label: "My Grades", href: "/dashboard/grades" },
      { label: "My Assignments", href: "/dashboard/assignments" },
    ],
  },
  // Parent-specific: Child Academics
  {
    icon: BookOpen,
    label: "Child Academics",
    roles: ["parent"],
    children: [
      { label: "Grades", href: "/dashboard/grades" },
      { label: "Assignments", href: "/dashboard/assignments" },
      { label: "Attendance", href: "/dashboard/attendance" },
    ],
  },
  { 
    icon: FileText, 
    label: "Attendance", 
    href: "/dashboard/attendance",
    roles: ["developer", "master", "admin", "teacher"],
  },
  { 
    icon: FileText, 
    label: "My Attendance", 
    href: "/dashboard/attendance",
    roles: ["student"],
  },
  {
    icon: CreditCard,
    label: "Finance",
    roles: ["developer", "master", "admin"],
    children: [
      { label: "Fee Structures", href: "/dashboard/fees" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Payments", href: "/dashboard/payments" },
      { label: "Payroll", href: "/dashboard/payroll" },
      { label: "Accounting Ledger", href: "/dashboard/accounting" },
    ],
  },
  // Staff-specific: Finance with My Payroll
  {
    icon: CreditCard,
    label: "Finance",
    roles: ["staff"],
    children: [
      { label: "Fee Structures", href: "/dashboard/fees" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Payments", href: "/dashboard/payments" },
      { label: "My Payroll", href: "/dashboard/payroll" },
      { label: "Accounting Ledger", href: "/dashboard/accounting" },
    ],
  },
  // Parent-specific: Fees & Payments with Payment History
  {
    icon: CreditCard,
    label: "Fees & Payments",
    roles: ["parent"],
    children: [
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Payments", href: "/dashboard/payments" },
      { label: "Payment History", href: "/dashboard/payments" },
    ],
  },
  {
    icon: MessageSquare,
    label: "Communication",
    roles: ["developer", "owner", "master", "admin"],
    children: [
      { label: "Templates", href: "/dashboard/templates" },
      { label: "Prepare SMS/Email", href: "/dashboard/bulk-messaging" },
      { label: "Notification Logs", href: "/dashboard/notification-logs" },
    ],
  },
  {
    icon: Send,
    label: "Communications Hub",
    roles: ["developer", "owner", "master", "admin"],
    children: [
      { label: "Contacts", href: "/communications/contacts" },
      { label: "Campaigns", href: "/communications/campaigns" },
      { label: "Credits & Wallet", href: "/communications/credits" },
      { label: "Library", href: "/communications/library" },
      { label: "Profile Setup", href: "/communications/profile-setup" },
    ],
  },
  {
    icon: MessageSquare,
    label: "Communication",
    roles: ["teacher"],
    children: [
      { label: "Notification Logs", href: "/dashboard/notification-logs" },
    ],
  },
  {
    icon: MessageSquare,
    label: "Messages",
    roles: ["student", "parent"],
    children: [
      { label: "Notifications", href: "/dashboard/notifications" },
    ],
  },
  {
    icon: Award,
    label: "Campus Life",
    roles: ["developer", "owner", "master", "admin", "teacher"],
    children: [
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Events", href: "/dashboard/events" },
      { label: "Opportunities", href: "/dashboard/opportunities" },
      { label: "Discipline", href: "/dashboard/discipline" },
    ],
  },
  // Parent-specific: Campus with Child Health & School Calendar
  {
    icon: Award,
    label: "Campus",
    roles: ["parent"],
    children: [
      { label: "School Calendar", href: "/dashboard/events" },
      { label: "Events", href: "/dashboard/events" },
      { label: "Opportunities", href: "/dashboard/opportunities" },
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Child Health", href: "/dashboard/health" },
    ],
  },
  // Student-specific: Campus with Extracurriculars
  {
    icon: Award,
    label: "Campus",
    roles: ["student"],
    children: [
      { label: "Events", href: "/dashboard/events" },
      { label: "Opportunities", href: "/dashboard/opportunities" },
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Extracurriculars", href: "/dashboard/events" },
    ],
  },
  {
    icon: ClipboardList,
    label: "Tasks",
    href: "/dashboard/tasks",
    roles: ["developer", "master", "admin"],
  },
  // Staff-specific: Staff Management
  {
    icon: Users,
    label: "Staff Management",
    roles: ["staff"],
    children: [
      { label: "Users", href: "/dashboard/staff" },
      { label: "Roles", href: "/dashboard/settings" },
    ],
  },
  // Staff-specific: Campus
  {
    icon: Award,
    label: "Campus",
    roles: ["staff"],
    children: [
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Opportunities", href: "/dashboard/opportunities" },
    ],
  },
  {
    icon: Briefcase,
    label: "Opportunities",
    href: "/dashboard/opportunities",
    roles: ["driver"],
  },
  // Staff-specific: My Work with Collaborate Hub
  {
    icon: Briefcase,
    label: "My Work",
    roles: ["staff"],
    children: [
      { label: "My Tasks", href: "/dashboard/tasks" },
      { label: "Collaborate Hub", href: "/dashboard/tasks" },
      { label: "Resource Inventory", href: "/dashboard/library" },
    ],
  },
  {
    icon: TrendingUp,
    label: "Advanced",
    roles: ["developer", "master"],
    children: [
      { label: "Alumni", href: "/dashboard/alumni" },
      { label: "Reports", href: "/dashboard/reports" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
  {
    icon: TrendingUp,
    label: "Advanced",
    roles: ["admin"],
    children: [
      { label: "Alumni", href: "/dashboard/alumni" },
      { label: "Reports", href: "/dashboard/reports" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
  // My Profile for all personal roles
  { 
    icon: User, 
    label: "My Profile", 
    href: "/dashboard/student-profile",
    roles: ["student"],
  },
  { 
    icon: User, 
    label: "My Profile", 
    href: "/dashboard/teacher-profile",
    roles: ["teacher"],
  },
  { 
    icon: User, 
    label: "My Profile", 
    href: "/dashboard/parent-profile",
    roles: ["parent"],
  },
  { 
    icon: User, 
    label: "My Profile", 
    href: "/dashboard/staff-profile",
    roles: ["staff"],
  },
  // Help Center for students
  {
    icon: HelpCircle,
    label: "Help Center",
    href: "/help-center",
    roles: ["developer", "owner", "master", "admin", "teacher", "student", "parent", "staff", "driver"],
  },
  {
    icon: BookOpen,
    label: "Learning Center",
    href: "/communications/onboarding",
    roles: ["developer", "owner", "master", "admin", "teacher", "student", "parent", "staff", "driver"],
  },
  // Settings - role specific
  { 
    icon: Settings, 
    label: "Settings", 
    href: "/dashboard/settings",
    roles: ["developer", "owner", "master", "admin"],
  },
  {
    icon: Settings,
    label: "Settings",
    roles: ["teacher"],
    children: [
      { label: "Account Settings", href: "/dashboard/settings" },
      { label: "Notification Preferences", href: "/dashboard/settings" },
    ],
  },
  {
    icon: Settings,
    label: "Settings",
    roles: ["student"],
    children: [
      { label: "Account Settings", href: "/dashboard/settings" },
      { label: "Preferences", href: "/dashboard/settings" },
    ],
  },
  {
    icon: Settings,
    label: "Settings",
    roles: ["parent"],
    children: [
      { label: "Account Settings", href: "/dashboard/settings" },
      { label: "Notification Preferences", href: "/dashboard/settings" },
      { label: "Contact Preferences", href: "/dashboard/settings" },
    ],
  },
  {
    icon: Settings,
    label: "Settings",
    roles: ["staff"],
    children: [
      { label: "Account Settings", href: "/dashboard/settings" },
      { label: "Work Preferences", href: "/dashboard/settings" },
    ],
  },
];

export const getMenuItemsForRole = (role: UserRole, schoolType?: SchoolType | null, overrides?: SchoolCapabilities): MenuItem[] => {
  const terms = schoolTerminology(schoolType);
  const capabilities=schoolCapabilities(schoolType,overrides);
  const capabilityForPath=(path:string):keyof typeof capabilities|undefined=>path.includes('/parents')?'parents':path.includes('/health')?'health':path.includes('/discipline')?'discipline':path.includes('/transport')?'transport':path.includes('/alumni')?'alumni':undefined;
  const visibleForSchool=(path:string)=>{const capability=capabilityForPath(path);return !capability||capabilities[capability];};
  const labels: Record<string, string> = {
    Students: terms.learnerPlural,
    "My Students": `My ${terms.learnerPlural}`,
    "Class Students": `${terms.classSingular} ${terms.learnerPlural}`,
    Teachers: terms.educatorPlural,
    Parents: terms.guardianPlural,
    Classes: terms.classPlural,
    "My Classes": `My ${terms.classPlural}`,
    Subjects: terms.subjectPlural,
    Exams: terms.assessmentPlural,
    Grades: terms.gradePlural,
    "My Grades": `My ${terms.gradePlural}`,
    "Grade Book": `${terms.gradeSingular} book`,
  };
  return menuItems
    .filter(item => item.roles.includes(role))
    .map(item => ({
      ...item,
      label: labels[item.label] ?? item.label,
      children: item.children?.filter(child => isOptionalModulePathAvailable(child.href)&&visibleForSchool(child.href)).map(child => ({...child,label:labels[child.label]??child.label})),
    }))
    .filter(item => (!item.href || (isOptionalModulePathAvailable(item.href)&&visibleForSchool(item.href))) && (item.href || (item.children?.length ?? 0) > 0));
};
