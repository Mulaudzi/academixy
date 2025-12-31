import { useState } from "react";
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
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import {
  DeveloperWidgets,
  MasterWidgets,
  AdminWidgets,
  TeacherWidgets,
  StudentWidgets,
  ParentWidgets,
  StaffWidgets,
} from "@/components/dashboard/roles";
import { AnnouncementModal } from "@/components/modals/AnnouncementModal";

// Stats configurations per role
const roleStats = {
  developer: [
    { title: "Total Students", value: "15,420", change: "+245", trend: "up" as const, icon: Users, color: "bg-primary/10 text-primary" },
    { title: "Active Teachers", value: "890", change: "+12", trend: "up" as const, icon: GraduationCap, color: "bg-accent/10 text-accent" },
    { title: "Total Revenue", value: "R28.5M", change: "+12%", trend: "up" as const, icon: CreditCard, color: "bg-success/10 text-success" },
    { title: "System Uptime", value: "99.9%", change: "", trend: "up" as const, icon: CheckCircle2, color: "bg-warning/10 text-warning" },
  ],
  master: [
    { title: "Total Schools", value: "12", change: "+2", trend: "up" as const, icon: Building2, color: "bg-primary/10 text-primary" },
    { title: "Total Students", value: "15,420", change: "+245", trend: "up" as const, icon: Users, color: "bg-accent/10 text-accent" },
    { title: "Revenue", value: "R28.5M", change: "+12%", trend: "up" as const, icon: CreditCard, color: "bg-success/10 text-success" },
    { title: "Avg Attendance", value: "95.2%", change: "+0.8%", trend: "up" as const, icon: CheckCircle2, color: "bg-warning/10 text-warning" },
  ],
  admin: [
    { title: "Total Students", value: "1,247", change: "+12", trend: "up" as const, icon: Users, color: "bg-primary/10 text-primary" },
    { title: "Active Teachers", value: "89", change: "+3", trend: "up" as const, icon: GraduationCap, color: "bg-accent/10 text-accent" },
    { title: "Fee Collection", value: "R2.4M", change: "94.2%", trend: "up" as const, icon: CreditCard, color: "bg-success/10 text-success" },
    { title: "Attendance Rate", value: "96.8%", change: "-0.5%", trend: "down" as const, icon: CheckCircle2, color: "bg-warning/10 text-warning" },
  ],
  teacher: [
    { title: "My Classes", value: "5", change: "", trend: "up" as const, icon: BookOpen, color: "bg-primary/10 text-primary" },
    { title: "Students", value: "156", change: "", trend: "up" as const, icon: Users, color: "bg-accent/10 text-accent" },
    { title: "Assignments Due", value: "12", change: "3 pending", trend: "up" as const, icon: ClipboardList, color: "bg-warning/10 text-warning" },
    { title: "Attendance Today", value: "94%", change: "", trend: "up" as const, icon: CheckCircle2, color: "bg-success/10 text-success" },
  ],
  student: [
    { title: "My Average", value: "78%", change: "+5%", trend: "up" as const, icon: TrendingUp, color: "bg-success/10 text-success" },
    { title: "Attendance", value: "96%", change: "", trend: "up" as const, icon: CheckCircle2, color: "bg-primary/10 text-primary" },
    { title: "Assignments", value: "8", change: "3 due", trend: "up" as const, icon: ClipboardList, color: "bg-warning/10 text-warning" },
    { title: "Classes Today", value: "6", change: "", trend: "up" as const, icon: BookOpen, color: "bg-accent/10 text-accent" },
  ],
  parent: [
    { title: "Children", value: "2", change: "", trend: "up" as const, icon: Users, color: "bg-primary/10 text-primary" },
    { title: "Average Grade", value: "85%", change: "+3%", trend: "up" as const, icon: TrendingUp, color: "bg-success/10 text-success" },
    { title: "Outstanding Fees", value: "R2,500", change: "", trend: "down" as const, icon: CreditCard, color: "bg-warning/10 text-warning" },
    { title: "Notifications", value: "5", change: "2 new", trend: "up" as const, icon: Bell, color: "bg-accent/10 text-accent" },
  ],
  staff: [
    { title: "My Tasks", value: "8", change: "3 due today", trend: "up" as const, icon: ClipboardList, color: "bg-primary/10 text-primary" },
    { title: "Completed", value: "24", change: "this week", trend: "up" as const, icon: CheckCircle2, color: "bg-success/10 text-success" },
    { title: "Pending Approvals", value: "5", change: "", trend: "up" as const, icon: Bell, color: "bg-warning/10 text-warning" },
    { title: "Notifications", value: "3", change: "", trend: "up" as const, icon: Bell, color: "bg-accent/10 text-accent" },
  ],
};

const roleTitles = {
  developer: "Developer Dashboard",
  master: "Multi-School Overview",
  admin: "School Dashboard",
  teacher: "Teacher Dashboard",
  student: "My Dashboard",
  parent: "Parent Portal",
  staff: "Staff Dashboard",
};

const roleDescriptions = {
  developer: "System overview and developer tools.",
  master: "Overview of all schools under your management.",
  admin: "Welcome back! Here's what's happening at your school today.",
  teacher: "Manage your classes, assignments, and student performance.",
  student: "Here's your academic overview.",
  parent: "Monitor your children's academic progress and school activities.",
  staff: "View your tasks and manage daily operations.",
};

const Dashboard = () => {
  const { currentViewRole, user } = useAuth();
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);

  const stats = roleStats[currentViewRole] || roleStats.admin;
  const title = roleTitles[currentViewRole] || "Dashboard";
  const description = roleDescriptions[currentViewRole] || "";

  const renderRoleWidgets = () => {
    switch (currentViewRole) {
      case "developer":
        return <DeveloperWidgets />;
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
  };

  return (
    <>
      <AnnouncementModal open={isAnnouncementOpen} onOpenChange={setIsAnnouncementOpen} />
    <DashboardLayout>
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
            <Button variant="gold" onClick={() => setIsAnnouncementOpen(true)}>
              <Bell className="w-4 h-4 mr-2" />
              {currentViewRole === "student" ? "My Notifications" : "Announcements"}
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat, index) => (
            <motion.div
              key={stat.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card className="border-border hover:shadow-lg transition-shadow">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className={`w-12 h-12 rounded-lg ${stat.color} flex items-center justify-center`}>
                      <stat.icon className="w-6 h-6" />
                    </div>
                    {stat.change && (
                      <div className={`flex items-center gap-1 text-sm font-medium ${stat.trend === "up" ? "text-success" : "text-destructive"}`}>
                        {stat.trend === "up" ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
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
          ))}
        </div>

        {/* Role-Specific Widgets */}
        {renderRoleWidgets()}
      </div>
    </DashboardLayout>
    </>
  );
};

export default Dashboard;
