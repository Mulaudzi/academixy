import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Demo from "./pages/Demo";
import Dashboard from "./pages/Dashboard";
import Students from "./pages/Students";
import Teachers from "./pages/Teachers";
import Classes from "./pages/Classes";
import Attendance from "./pages/Attendance";
import FeeStructures from "./pages/FeeStructures";
import Invoices from "./pages/Invoices";
import Payments from "./pages/Payments";
import AccountingLedger from "./pages/AccountingLedger";
import Templates from "./pages/Templates";
import BulkMessaging from "./pages/BulkMessaging";
import NotificationLogs from "./pages/NotificationLogs";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/login" element={<Login />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/dashboard/students" element={<Students />} />
          <Route path="/dashboard/teachers" element={<Teachers />} />
          <Route path="/dashboard/classes" element={<Classes />} />
          <Route path="/dashboard/attendance" element={<Attendance />} />
          <Route path="/dashboard/fees" element={<FeeStructures />} />
          <Route path="/dashboard/invoices" element={<Invoices />} />
          <Route path="/dashboard/payments" element={<Payments />} />
          <Route path="/dashboard/accounting" element={<AccountingLedger />} />
          <Route path="/dashboard/communication" element={<Templates />} />
          <Route path="/dashboard/communication/bulk" element={<BulkMessaging />} />
          <Route path="/dashboard/communication/logs" element={<NotificationLogs />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
