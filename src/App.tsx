import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute, DeveloperOnlyRoute } from "@/components/auth/ProtectedRoute";
import { RouteAccessBoundary } from '@/components/auth/RouteAccessBoundary';
import SchoolLibrary from './pages/Library';
import { OwnProfileRedirect } from '@/components/core/OwnProfileRedirect';
import Index from "./pages/Index";
import Login from "./pages/Login";
import Demo from "./pages/Demo";
import Dashboard from "./pages/Dashboard";
import Students from "./pages/Students";
import StudentProfile from "./pages/StudentProfile";
import Teachers from "./pages/Teachers";
import TeacherProfile from "./pages/TeacherProfile";
import Parents from "./pages/Parents";
import ParentProfile from "./pages/ParentProfile";
import Staff from "./pages/Staff";
import PeopleWorkbookImport from "./pages/PeopleWorkbookImport";
import StaffProfile from "./pages/StaffProfile";
import Drivers from "./pages/Drivers";
import DriverProfile from "./pages/DriverProfile";
import Classes from "./pages/Classes";
import Subjects from "./pages/Subjects";
import Grades from "./pages/Grades";
import Exams from "./pages/Exams";
import Assignments from "./pages/Assignments";
import Timetable from "./pages/Timetable";
import Attendance from "./pages/Attendance";
import FeeStructures from "./pages/FeeStructures";
import Invoices from "./pages/Invoices";
import Payments from "./pages/Payments";
import AccountingLedger from "./pages/AccountingLedger";
import Templates from "./pages/Templates";
import BulkMessaging from "./pages/BulkMessaging";
import NotificationLogs from "./pages/NotificationLogs";
import Transport from "./pages/Transport";
import Health from "./pages/Health";
import Discipline from "./pages/Discipline";
import Events from "./pages/Events";
import Opportunities from "./pages/Opportunities";
import Alumni from "./pages/Alumni";
import Reports from "./pages/Reports";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Admissions from "./pages/Admissions";
import Payroll from "./pages/Payroll";
import Tasks from "./pages/Tasks";
import ActivityLog from "./pages/ActivityLog";
import ComprehensiveTestDashboard from "./pages/developer/CoreVerificationDashboard";
import Schools from "./pages/Schools";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import HelpCenter from "./pages/HelpCenter";
import NotFound from "./pages/NotFound";

// Communications Pages
import CommunicationsHub from "./pages/Communications/Hub";
import Contacts from "./pages/Communications/Contacts";
import Campaigns from "./pages/Communications/Campaigns";
import Credits from "./pages/Communications/Credits";
import FileUpload from "./pages/Communications/FileUpload";
import Library from "./pages/Communications/Library";
import ProfileSetup from "./pages/Communications/ProfileSetup";
import Onboarding from "./pages/Communications/Onboarding";
import Notifications from "./pages/Notifications";

// Landing pages
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import POPIACompliance from "./pages/POPIACompliance";
import CookiePolicy from "./pages/CookiePolicy";
import Documentation from "./pages/Documentation";
import SystemStatus from "./pages/SystemStatus";
import Integrations from "./pages/Integrations";
import Changelog from "./pages/Changelog";
import Features from "./pages/Features";
import Pricing from "./pages/Pricing";
import Careers from "./pages/Careers";
import Pages from "./pages/Pages";
import Register from "./pages/Register";
import { TutorialProvider } from '@/contexts/TutorialContext';

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <TutorialProvider>
          <RouteAccessBoundary>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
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
            <Route path="/dashboard/opportunities" element={<Opportunities />} />
            {/* Advanced */}
            <Route path="/dashboard/alumni" element={<Alumni />} />
            <Route path="/dashboard/reports" element={<Reports />} />
            <Route path="/dashboard/analytics" element={<Analytics />} />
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
          </RouteAccessBoundary>
          </TutorialProvider>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
