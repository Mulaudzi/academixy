import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Users,
  GraduationCap,
  CreditCard,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Calendar,
  BookOpen,
  Bell,
  Building2,
  ClipboardList,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboard } from "@/hooks/useDashboard";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import {
  DeveloperWidgets,
  OwnerWidgets,
  MasterWidgets,
  AdminWidgets,
  TeacherWidgets,
  StudentWidgets,
  ParentWidgets,
  StaffWidgets,
} from "@/components/dashboard/roles";
import { AnnouncementModal } from "@/components/modals/AnnouncementModal";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardDialogProvider } from "@/contexts/DashboardDialogContext";

// Icon mapping for stats
const iconMap: Record<string, any> = {
  "Total Students": Users,
  "Active Teachers": GraduationCap,
  "Total Revenue": CreditCard,
  "Fee Collection": CreditCard,
  "System Uptime": CheckCircle2,
  "Attendance Rate": CheckCircle2,
  "Avg Attendance": CheckCircle2,
  "Total Schools": Building2,
  "My Classes": BookOpen,
  "Students": Users,
  "Assignments Due": ClipboardList,
  "Attendance Today": CheckCircle2,
  "My Average": TrendingUp,
  "Attendance": CheckCircle2,
  "Assignments": ClipboardList,
  "Classes Today": BookOpen,
  "Children": Users,
  "Average Grade": TrendingUp,
  "Outstanding Fees": CreditCard,
  "Notifications": Bell,
  "My Tasks": ClipboardList,
  "Completed": CheckCircle2,
  "Pending Approvals": Bell,
  "Revenue": CreditCard,
};

const colorMap: Record<string, string> = {
  "Total Students": "bg-primary/10 text-primary",
  "Active Teachers": "bg-accent/10 text-accent",
  "Total Revenue": "bg-success/10 text-success",
  "Fee Collection": "bg-success/10 text-success",
  "System Uptime": "bg-warning/10 text-warning",
  "Attendance Rate": "bg-warning/10 text-warning",
  "Avg Attendance": "bg-warning/10 text-warning",
  "Total Schools": "bg-primary/10 text-primary",
  "My Classes": "bg-primary/10 text-primary",
  "Students": "bg-accent/10 text-accent",
  "Assignments Due": "bg-warning/10 text-warning",
  "Attendance Today": "bg-success/10 text-success",
  "My Average": "bg-success/10 text-success",
  "Attendance": "bg-primary/10 text-primary",
  "Assignments": "bg-warning/10 text-warning",
  "Classes Today": "bg-accent/10 text-accent",
  "Children": "bg-primary/10 text-primary",
  "Average Grade": "bg-success/10 text-success",
  "Outstanding Fees": "bg-warning/10 text-warning",
  "Notifications": "bg-accent/10 text-accent",
  "My Tasks": "bg-primary/10 text-primary",
  "Completed": "bg-success/10 text-success",
  "Pending Approvals": "bg-warning/10 text-warning",
  "Revenue": "bg-success/10 text-success",
};

const roleTitles: Record<string, string> = {
  developer: "Developer Dashboard",
  owner: "Platform Owner Dashboard",
  master: "Multi-School Overview",
  admin: "School Dashboard",
  teacher: "Teacher Dashboard",
  student: "My Dashboard",
  parent: "Parent Portal",
  staff: "Staff Dashboard",
};

const roleDescriptions: Record<string, string> = {
  developer: "System overview and developer tools.",
  owner: "Platform management, school groups, and business analytics.",
  master: "Overview of all schools under your management.",
  admin: "Welcome back! Here's what's happening at your school today.",
  teacher: "Manage your classes, assignments, and student performance.",
  student: "Here's your academic overview.",
  parent: "Monitor your children's academic progress and school activities.",
  staff: "View your tasks and manage daily operations.",
};

const Dashboard = () => {
  const navigate = useNavigate();
  const { currentViewRole, user, isAuthenticated } = useAuth();
  const { loading, error, metrics } = useDashboard(currentViewRole, user?.school_id || 1);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isAuthenticated && !user) {
      navigate('/login', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  // Update unread count when notifications change
  useEffect(() => {
    const updateUnreadCount = () => {
      const stored = localStorage.getItem("notifications");
      const notifications = stored ? JSON.parse(stored) : [];
      const count = notifications.filter((n: any) => !n.read).length;
      setUnreadCount(count);
    };

    updateUnreadCount();
    const interval = setInterval(updateUnreadCount, 1000); // Check every second
    return () => clearInterval(interval);
  }, []);

  const title = roleTitles[currentViewRole] || "Dashboard";
  const description = roleDescriptions[currentViewRole] || "";

  const renderRoleWidgets = () => {
    try {
      switch (currentViewRole) {
        case "developer":
          return <DeveloperWidgets />;
        case "owner":
          return <OwnerWidgets />;
        case "master":
          return <MasterWidgets />;
        case "admin":
          return <AdminWidgets />;
        case "teacher":
          return <TeacherWidgets />;
        case "student":
          return <StudentWidgets />;
        case "parent":
          return <ParentWidgets />;
        case "staff":
          return <StaffWidgets />;
        default:
          return <AdminWidgets />;
      }
    } catch (err) {
      console.error('Error rendering role widgets:', err);
      return (
        <Card className="border-destructive">
          <CardContent className="p-6 text-center text-destructive">
            <p>Error loading dashboard widgets. Please refresh the page.</p>
            <p className="text-xs mt-2">{err instanceof Error ? err.message : 'Unknown error'}</p>
          </CardContent>
        </Card>
      );
    }
  };

  const stats = metrics?.stats || [];

  return (
    <DashboardDialogProvider>
      <AnnouncementModal open={isAnnouncementOpen} onOpenChange={setIsAnnouncementOpen} />
      <DashboardLayout>
        <ErrorBoundary>
          <div className="space-y-8">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold text-foreground">{title}</h1>
              <p className="text-muted-foreground font-body mt-1">
                {currentViewRole === "student" ? `Welcome back, ${user?.first_name || "Student"}! ${description}` : description}
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" size="default">
                <Calendar className="w-4 h-4 mr-2" />
                {new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}
              </Button>
              <Button variant="gold" onClick={() => navigate("/dashboard/notifications")} className="relative">
                <Bell className="w-4 h-4 mr-2" />
                {currentViewRole === "student" ? "My Notifications" : "Announcements"}
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="ml-2">
                    {unreadCount}
                  </Badge>
                )}
              </Button>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {loading ? (
              // Loading skeletons
              Array.from({ length: 4 }).map((_, index) => (
                <Card key={index} className="border-border">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <Skeleton className="w-12 h-12 rounded-lg" />
                      <Skeleton className="w-16 h-4" />
                    </div>
                    <div className="mt-4 space-y-2">
                      <Skeleton className="w-20 h-8" />
                      <Skeleton className="w-24 h-4" />
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : error ? (
              <Card className="border-destructive col-span-4">
                <CardContent className="p-6 text-center text-destructive">
                  <p>Failed to load dashboard data. Please try again.</p>
                </CardContent>
              </Card>
            ) : (
              stats.map((stat, index) => {
                const Icon = iconMap[stat.title] || CheckCircle2;
                const color = colorMap[stat.title] || "bg-primary/10 text-primary";
                const trend = stat.trend || (stat.change?.startsWith('-') ? 'down' : 'up');
                
                return (
                  <motion.div
                    key={stat.title}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <Card className="border-border hover:shadow-lg transition-shadow">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                          <div className={`w-12 h-12 rounded-lg ${color} flex items-center justify-center`}>
                            <Icon className="w-6 h-6" />
                          </div>
                          {stat.change && (
                            <div className={`flex items-center gap-1 text-sm font-medium ${trend === "up" ? "text-success" : "text-destructive"}`}>
                              {trend === "up" ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                              {stat.change}
                            </div>
                          )}
                        </div>
                        <div className="mt-4">
                          <p className="text-2xl font-display font-bold text-foreground">{stat.value}</p>
                          <p className="text-sm text-muted-foreground font-body">{stat.title}</p>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })
            )}
          </div>

          {/* Role-Specific Widgets */}
          {renderRoleWidgets()}
        </div>
        </ErrorBoundary>
      </DashboardLayout>
    </DashboardDialogProvider>
  );
};

export default Dashboard;