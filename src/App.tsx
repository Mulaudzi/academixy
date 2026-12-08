import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ConfirmActionProvider } from "@/components/ui/confirm-action";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { AuthProvider } from "@/contexts/AuthProvider";
import { RouteAccessBoundary } from '@/components/auth/RouteAccessBoundary';
import { OwnProfileRedirect } from '@/components/core/OwnProfileRedirect';
import Index from "./pages/Index";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import CentralAuthCallback from "./pages/CentralAuthCallback";
import JoinSchool from "./pages/JoinSchool";
import { TutorialProvider } from '@/contexts/TutorialContext';

const Demo = lazy(() => import("./pages/Demo"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Students = lazy(() => import("./pages/Students"));
const StudentProfile = lazy(() => import("./pages/StudentProfile"));
const Teachers = lazy(() => import("./pages/Teachers"));
const TeacherProfile = lazy(() => import("./pages/TeacherProfile"));
const Parents = lazy(() => import("./pages/Parents"));
const ParentProfile = lazy(() => import("./pages/ParentProfile"));
const Staff = lazy(() => import("./pages/Staff"));
const PeopleWorkbookImport = lazy(() => import("./pages/PeopleWorkbookImport"));
const RosterOnboarding = lazy(() => import("./pages/RosterOnboarding"));
const StaffProfile = lazy(() => import("./pages/StaffProfile"));
const Drivers = lazy(() => import("./pages/Drivers"));
const DriverProfile = lazy(() => import("./pages/DriverProfile"));
const Classes = lazy(() => import("./pages/Classes"));
const Subjects = lazy(() => import("./pages/Subjects"));
const Grades = lazy(() => import("./pages/Grades"));
const Exams = lazy(() => import("./pages/Exams"));
const Assignments = lazy(() => import("./pages/Assignments"));
const ClassLearning = lazy(() => import("./pages/ClassLearning"));
const Timetable = lazy(() => import("./pages/Timetable"));
const Attendance = lazy(() => import("./pages/Attendance"));
const FeeStructures = lazy(() => import("./pages/FeeStructures"));
const Invoices = lazy(() => import("./pages/Invoices"));
const Payments = lazy(() => import("./pages/Payments"));
const AccountingLedger = lazy(() => import("./pages/AccountingLedger"));
const Templates = lazy(() => import("./pages/Templates"));
const BulkMessaging = lazy(() => import("./pages/BulkMessaging"));
const NotificationLogs = lazy(() => import("./pages/NotificationLogs"));
const SchoolLibrary = lazy(() => import("./pages/Library"));
const Transport = lazy(() => import("./pages/Transport"));
const Health = lazy(() => import("./pages/Health"));
const Discipline = lazy(() => import("./pages/Discipline"));
const Events = lazy(() => import("./pages/Events"));
const SchoolInbox = lazy(() => import("./pages/SchoolInbox"));
const Opportunities = lazy(() => import("./pages/Opportunities"));
const Alumni = lazy(() => import("./pages/Alumni"));
const Reports = lazy(() => import("./pages/Reports"));
const SchoolGroups = lazy(() => import("./pages/SchoolGroups"));
const Subscriptions = lazy(() => import("./pages/Subscriptions"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Customers = lazy(() => import("./pages/Customers"));
const Settings = lazy(() => import("./pages/Settings"));
const Admissions = lazy(() => import("./pages/Admissions"));
const Payroll = lazy(() => import("./pages/Payroll"));
const Tasks = lazy(() => import("./pages/Tasks"));
const ActivityLog = lazy(() => import("./pages/ActivityLog"));
const ComprehensiveTestDashboard = lazy(() => import("./pages/developer/CoreVerificationDashboard"));
const Schools = lazy(() => import("./pages/Schools"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const HelpCenter = lazy(() => import("./pages/HelpCenter"));
const NotFound = lazy(() => import("./pages/NotFound"));
const CommunicationsHub = lazy(() => import("./pages/Communications/Hub"));
const Contacts = lazy(() => import("./pages/Communications/Contacts"));
const Campaigns = lazy(() => import("./pages/Communications/Campaigns"));
const Credits = lazy(() => import("./pages/Communications/Credits"));
const FileUpload = lazy(() => import("./pages/Communications/FileUpload"));
const Library = lazy(() => import("./pages/Communications/Library"));
const ProfileSetup = lazy(() => import("./pages/Communications/ProfileSetup"));
const Onboarding = lazy(() => import("./pages/Communications/Onboarding"));
const Notifications = lazy(() => import("./pages/Notifications"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const POPIACompliance = lazy(() => import("./pages/POPIACompliance"));
const CookiePolicy = lazy(() => import("./pages/CookiePolicy"));
const Documentation = lazy(() => import("./pages/Documentation"));
const SystemStatus = lazy(() => import("./pages/SystemStatus"));
const Integrations = lazy(() => import("./pages/Integrations"));
const Changelog = lazy(() => import("./pages/Changelog"));
const Features = lazy(() => import("./pages/Features"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Careers = lazy(() => import("./pages/Careers"));
const Pages = lazy(() => import("./pages/Pages"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter basename={import.meta.env.BASE_URL === '/' ? undefined : import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <ConfirmActionProvider>
          <TutorialProvider>
          <RouteAccessBoundary>
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading Academixy...</div>}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/auth/callback" element={<CentralAuthCallback />} />
            <Route path="/join-school" element={<JoinSchool />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/demo" element={<Demo />} />
            
            {/* Landing Pages */}
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/popia" element={<POPIACompliance />} />
            <Route path="/cookies" element={<CookiePolicy />} />
            <Route path="/documentation" element={<Documentation />} />
            <Route path="/status" element={<SystemStatus />} />
            <Route path="/integrations" element={<Integrations />} />
            <Route path="/changelog" element={<Changelog />} />
            <Route path="/features" element={<Features />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/careers" element={<Careers />} />
            <Route path="/pages" element={<Pages />} />
            <Route path="/help-center" element={<HelpCenter />} />
            
            {/* Dashboard */}
            <Route path="/dashboard" element={<Dashboard />} />
            {/* People */}
            <Route path="/dashboard/students" element={<Students />} />
            <Route path="/dashboard/students/:id" element={<StudentProfile />} />
            <Route path="/dashboard/student-profile" element={<OwnProfileRedirect type="student" />} />
            <Route path="/dashboard/teachers" element={<Teachers />} />
            <Route path="/dashboard/teachers/:id" element={<TeacherProfile />} />
            <Route path="/dashboard/teacher-profile" element={<OwnProfileRedirect type="teacher" />} />
            <Route path="/dashboard/parents" element={<Parents />} />
            <Route path="/dashboard/parents/:id" element={<ParentProfile />} />
            <Route path="/dashboard/parent-profile" element={<OwnProfileRedirect type="parent" />} />
            <Route path="/dashboard/staff" element={<Staff />} />
            <Route path="/dashboard/people-import" element={<PeopleWorkbookImport />} />
            <Route path="/dashboard/roster-onboarding" element={<RosterOnboarding />} />
            <Route path="/dashboard/staff/:id" element={<StaffProfile />} />
            <Route path="/dashboard/staff-profile" element={<OwnProfileRedirect type="staff" />} />
            <Route path="/dashboard/drivers" element={<Drivers />} />
            <Route path="/dashboard/drivers/:id" element={<DriverProfile />} />
            <Route path="/dashboard/driver-profile" element={<OwnProfileRedirect type="driver" />} />
            {/* Academics */}
            <Route path="/dashboard/classes" element={<Classes />} />
            <Route path="/dashboard/subjects" element={<Subjects />} />
            <Route path="/dashboard/grades" element={<Grades />} />
            <Route path="/dashboard/exams" element={<Exams />} />
            <Route path="/dashboard/assignments" element={<Assignments />} />
            <Route path="/dashboard/classroom" element={<ClassLearning />} />
            <Route path="/dashboard/timetable" element={<Timetable />} />
            <Route path="/dashboard/attendance" element={<Attendance />} />
            {/* Finance */}
            <Route path="/dashboard/fees" element={<FeeStructures />} />
            <Route path="/dashboard/invoices" element={<Invoices />} />
            <Route path="/dashboard/payments" element={<Payments />} />
            <Route path="/dashboard/accounting" element={<AccountingLedger />} />
            <Route path="/dashboard/payroll" element={<Payroll />} />
            {/* Communication */}
            <Route path="/communications" element={<CommunicationsHub />} />
            <Route path="/communications/contacts" element={<Contacts />} />
            <Route path="/communications/campaigns" element={<Campaigns />} />
            <Route path="/communications/credits" element={<Credits />} />
            <Route path="/communications/files" element={<FileUpload />} />
            <Route path="/communications/library" element={<Library />} />
            <Route path="/communications/profile-setup" element={<ProfileSetup />} />
            <Route path="/communications/onboarding" element={<Onboarding />} />
            <Route path="/dashboard/notifications" element={<Notifications />} />
            <Route path="/dashboard/templates" element={<Templates />} />
            <Route path="/dashboard/bulk-messaging" element={<BulkMessaging />} />
            <Route path="/dashboard/notification-logs" element={<NotificationLogs />} />
            {/* Campus Life */}
            <Route path="/dashboard/library" element={<SchoolLibrary />} />
            <Route path="/dashboard/transport" element={<Transport />} />
            <Route path="/dashboard/health" element={<Health />} />
            <Route path="/dashboard/discipline" element={<Discipline />} />
            <Route path="/dashboard/events" element={<Events />} />
            <Route path="/dashboard/school-inbox" element={<SchoolInbox />} />
            <Route path="/dashboard/opportunities" element={<Opportunities />} />
            {/* Advanced */}
            <Route path="/dashboard/alumni" element={<Alumni />} />
            <Route path="/dashboard/reports" element={<Reports />} />
            <Route path="/dashboard/school-groups" element={<SchoolGroups />} />
            <Route path="/dashboard/subscriptions" element={<Subscriptions />} />
            <Route path="/dashboard/analytics" element={<Analytics />} />
            <Route path="/dashboard/analytics/:report" element={<Analytics />} />
            <Route path="/dashboard/customers" element={<Customers />} />
            <Route path="/dashboard/settings" element={<Settings />} />
            <Route path="/dashboard/admissions" element={<Admissions />} />
            <Route path="/dashboard/tasks" element={<Tasks />} />
            <Route path="/dashboard/activity/full" element={<ActivityLog />} />
            <Route path="/dashboard/developer/test-agent" element={<ComprehensiveTestDashboard />} />
            <Route path="/dashboard/developer/schema" element={<ComprehensiveTestDashboard />} />
            <Route path="/dashboard/developer/api-tester" element={<ComprehensiveTestDashboard />} />
            <Route path="/dashboard/developer/seed" element={<ComprehensiveTestDashboard />} />
            <Route path="/dashboard/developer/automated-tests" element={<ComprehensiveTestDashboard />} />
            <Route path="/dashboard/developer" element={<ComprehensiveTestDashboard />} />
            <Route path="/dashboard/developer/backups" element={<Settings />} />
            <Route path="/dashboard/schools" element={<Schools />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </RouteAccessBoundary>
          </TutorialProvider>
          </ConfirmActionProvider>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
