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
  ScrollText,
  User,
  Heart,
  Wallet,
  FolderOpen,
} from "lucide-react";
import { UserRole } from "@/contexts/AuthContext";

export interface MenuItem {
  icon: LucideIcon;
  label: string;
  href?: string;
  children?: { label: string; href: string }[];
  roles: UserRole[]; // Roles that can see this item
}

export const menuItems: MenuItem[] = [
  { 
    icon: LayoutDashboard, 
    label: "Dashboard", 
    href: "/dashboard",
    roles: ["developer", "master", "admin", "teacher", "student", "parent", "staff"],
  },
  {
    icon: Users,
    label: "People",
    roles: ["developer", "master", "admin"],
    children: [
      { label: "Students", href: "/dashboard/students" },
      { label: "Teachers", href: "/dashboard/teachers" },
      { label: "Parents", href: "/dashboard/parents" },
      { label: "Staff", href: "/dashboard/staff" },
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
    roles: ["developer", "master", "admin", "teacher"],
    children: [
      { label: "Classes", href: "/dashboard/classes" },
      { label: "Subjects", href: "/dashboard/subjects" },
      { label: "Timetable", href: "/dashboard/timetable" },
      { label: "Exams", href: "/dashboard/exams" },
      { label: "Grades", href: "/dashboard/grades" },
      { label: "Assignments", href: "/dashboard/assignments" },
    ],
  },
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
  {
    icon: BookOpen,
    label: "Child Academics",
    roles: ["parent"],
    children: [
      { label: "Grades", href: "/dashboard/grades" },
      { label: "Assignments", href: "/dashboard/assignments" },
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
    roles: ["student", "parent"],
  },
  {
    icon: CreditCard,
    label: "Finance",
    roles: ["developer", "master", "admin", "staff"],
    children: [
      { label: "Fee Structures", href: "/dashboard/fees" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Payments", href: "/dashboard/payments" },
      { label: "Payroll", href: "/dashboard/payroll" },
      { label: "Accounting Ledger", href: "/dashboard/accounting" },
    ],
  },
  {
    icon: CreditCard,
    label: "Fees & Payments",
    roles: ["parent"],
    children: [
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Payments", href: "/dashboard/payments" },
    ],
  },
  {
    icon: MessageSquare,
    label: "Communication",
    roles: ["developer", "master", "admin", "teacher"],
    children: [
      { label: "Templates", href: "/dashboard/templates" },
      { label: "Bulk Messaging", href: "/dashboard/bulk-messaging" },
      { label: "Notification Logs", href: "/dashboard/notification-logs" },
    ],
  },
  {
    icon: MessageSquare,
    label: "Messages",
    roles: ["student", "parent"],
    children: [
      { label: "Notifications", href: "/dashboard/notification-logs" },
    ],
  },
  {
    icon: Award,
    label: "Campus Life",
    roles: ["developer", "master", "admin", "teacher", "staff"],
    children: [
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Events", href: "/dashboard/events" },
      { label: "Health Records", href: "/dashboard/health" },
      { label: "Discipline", href: "/dashboard/discipline" },
    ],
  },
  {
    icon: Award,
    label: "Campus",
    roles: ["student", "parent"],
    children: [
      { label: "Events", href: "/dashboard/events" },
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
    ],
  },
  {
    icon: ClipboardList,
    label: "Tasks",
    href: "/dashboard/tasks",
    roles: ["developer", "master", "admin", "staff"],
  },
  {
    icon: Briefcase,
    label: "Staff Management",
    roles: ["staff"],
    children: [
      { label: "My Tasks", href: "/dashboard/tasks" },
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Health Records", href: "/dashboard/health" },
    ],
  },
  {
    icon: CreditCard,
    label: "Payroll",
    href: "/dashboard/payroll",
    roles: ["staff"],
  },
  {
    icon: TrendingUp,
    label: "Advanced",
    roles: ["developer", "master", "admin"],
    children: [
      { label: "Alumni", href: "/dashboard/alumni" },
      { label: "Reports", href: "/dashboard/reports" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
  {
    icon: TrendingUp,
    label: "Reports",
    roles: ["staff"],
    children: [
      { label: "View Reports", href: "/dashboard/reports" },
    ],
  },
  {
    icon: Building2,
    label: "Schools",
    roles: ["developer", "master"],
    children: [
      { label: "Manage Schools", href: "/dashboard/schools" },
      { label: "Cross-School Reports", href: "/dashboard/reports" },
    ],
  },
  { 
    icon: Settings, 
    label: "Settings", 
    href: "/dashboard/settings",
    roles: ["developer", "master", "admin"],
  },
  {
    icon: Code2,
    label: "Developer Tools",
    roles: ["developer"],
    children: [
      { label: "Test Agent", href: "/dashboard/developer/test-agent" },
      { label: "API Tester", href: "/dashboard/developer/api-tester" },
      { label: "Schema Editor", href: "/dashboard/developer/schema" },
    ],
  },
];

export const getMenuItemsForRole = (role: UserRole): MenuItem[] => {
  return menuItems.filter(item => item.roles.includes(role));
};
