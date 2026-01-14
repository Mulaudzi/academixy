import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute, DeveloperOnlyRoute } from "@/components/auth/ProtectedRoute";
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
import StaffProfile from "./pages/StaffProfile";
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
import Library from "./pages/Library";
import Transport from "./pages/Transport";
import Health from "./pages/Health";
import Discipline from "./pages/Discipline";
import Events from "./pages/Events";
import Alumni from "./pages/Alumni";
import Reports from "./pages/Reports";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Admissions from "./pages/Admissions";
import Payroll from "./pages/Payroll";
import Tasks from "./pages/Tasks";
import ActivityLog from "./pages/ActivityLog";
import TestAgent from "./pages/developer/TestAgent";
import SchemaEditor from "./pages/developer/SchemaEditor";
import ApiTester from "./pages/developer/ApiTester";
import SeedDatabase from "./pages/developer/SeedDatabase";
import AutomatedTestDashboard from "./pages/developer/AutomatedTestDashboard";
import Schools from "./pages/Schools";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import HelpCenter from "./pages/HelpCenter";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/demo" element={<Demo />} />
            <Route path="/dashboard" element={<Dashboard />} />
            {/* People */}
            <Route path="/dashboard/students" element={<Students />} />
            <Route path="/dashboard/students/:id" element={<StudentProfile />} />
            <Route path="/dashboard/student-profile" element={<StudentProfile />} />
            <Route path="/dashboard/teachers" element={<Teachers />} />
            <Route path="/dashboard/teachers/:id" element={<TeacherProfile />} />
            <Route path="/dashboard/teacher-profile" element={<TeacherProfile />} />
            <Route path="/dashboard/parents" element={<Parents />} />
            <Route path="/dashboard/parents/:id" element={<ParentProfile />} />
            <Route path="/dashboard/parent-profile" element={<ParentProfile />} />
            <Route path="/dashboard/staff" element={<Staff />} />
            <Route path="/dashboard/staff/:id" element={<StaffProfile />} />
            <Route path="/dashboard/staff-profile" element={<StaffProfile />} />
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
            <Route path="/dashboard/templates" element={<Templates />} />
            <Route path="/dashboard/bulk-messaging" element={<BulkMessaging />} />
            <Route path="/dashboard/notification-logs" element={<NotificationLogs />} />
            {/* Campus Life */}
            <Route path="/dashboard/library" element={<Library />} />
            <Route path="/dashboard/transport" element={<Transport />} />
            <Route path="/dashboard/health" element={<Health />} />
            <Route path="/dashboard/discipline" element={<Discipline />} />
            <Route path="/dashboard/events" element={<Events />} />
            {/* Advanced */}
            <Route path="/dashboard/alumni" element={<Alumni />} />
            <Route path="/dashboard/reports" element={<Reports />} />
            <Route path="/dashboard/analytics" element={<Analytics />} />
            <Route path="/dashboard/settings" element={<Settings />} />
            <Route path="/dashboard/admissions" element={<Admissions />} />
            <Route path="/dashboard/tasks" element={<Tasks />} />
            <Route path="/dashboard/activity/full" element={<ActivityLog />} />
            <Route path="/dashboard/developer/test-agent" element={<TestAgent />} />
            <Route path="/dashboard/developer/schema" element={<SchemaEditor />} />
            <Route path="/dashboard/developer/api-tester" element={<ApiTester />} />
            <Route path="/dashboard/developer/seed" element={<SeedDatabase />} />
            <Route path="/dashboard/developer/automated-tests" element={<AutomatedTestDashboard />} />
            <Route path="/dashboard/developer/backups" element={<Settings />} />
            <Route path="/dashboard/schools" element={<Schools />} />
            <Route path="/dashboard/help" element={<HelpCenter />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
