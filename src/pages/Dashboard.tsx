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
  ArrowUpRight,
  Clock,
  FileText,
  ClipboardList,
  Building2,
  Heart,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";

// Admin/Developer stats
const adminStats = [
  { title: "Total Students", value: "1,247", change: "+12", trend: "up", icon: Users, color: "bg-primary/10 text-primary" },
  { title: "Active Teachers", value: "89", change: "+3", trend: "up", icon: GraduationCap, color: "bg-accent/10 text-accent" },
  { title: "Fee Collection", value: "R2.4M", change: "94.2%", trend: "up", icon: CreditCard, color: "bg-success/10 text-success" },
  { title: "Attendance Rate", value: "96.8%", change: "-0.5%", trend: "down", icon: CheckCircle2, color: "bg-warning/10 text-warning" },
];

// Teacher stats
const teacherStats = [
  { title: "My Classes", value: "5", change: "", trend: "up", icon: BookOpen, color: "bg-primary/10 text-primary" },
  { title: "Students", value: "156", change: "", trend: "up", icon: Users, color: "bg-accent/10 text-accent" },
  { title: "Assignments Due", value: "12", change: "3 pending", trend: "up", icon: FileText, color: "bg-warning/10 text-warning" },
  { title: "Attendance Today", value: "94%", change: "", trend: "up", icon: CheckCircle2, color: "bg-success/10 text-success" },
];

// Student stats
const studentStats = [
  { title: "My Average", value: "78%", change: "+5%", trend: "up", icon: TrendingUp, color: "bg-success/10 text-success" },
  { title: "Attendance", value: "96%", change: "", trend: "up", icon: CheckCircle2, color: "bg-primary/10 text-primary" },
  { title: "Assignments", value: "8", change: "3 due", trend: "up", icon: FileText, color: "bg-warning/10 text-warning" },
  { title: "Classes Today", value: "6", change: "", trend: "up", icon: BookOpen, color: "bg-accent/10 text-accent" },
];

// Parent stats
const parentStats = [
  { title: "Children", value: "2", change: "", trend: "up", icon: Users, color: "bg-primary/10 text-primary" },
  { title: "Average Grade", value: "82%", change: "+3%", trend: "up", icon: TrendingUp, color: "bg-success/10 text-success" },
  { title: "Outstanding Fees", value: "R2,500", change: "", trend: "down", icon: CreditCard, color: "bg-warning/10 text-warning" },
  { title: "Notifications", value: "5", change: "2 new", trend: "up", icon: Bell, color: "bg-accent/10 text-accent" },
];

// Staff stats
const staffStats = [
  { title: "My Tasks", value: "8", change: "3 due today", trend: "up", icon: ClipboardList, color: "bg-primary/10 text-primary" },
  { title: "Completed", value: "24", change: "this week", trend: "up", icon: CheckCircle2, color: "bg-success/10 text-success" },
  { title: "Pending Approvals", value: "5", change: "", trend: "up", icon: Clock, color: "bg-warning/10 text-warning" },
  { title: "Notifications", value: "3", change: "", trend: "up", icon: Bell, color: "bg-accent/10 text-accent" },
];

// Master stats
const masterStats = [
  { title: "Total Schools", value: "12", change: "+2", trend: "up", icon: Building2, color: "bg-primary/10 text-primary" },
  { title: "Total Students", value: "15,420", change: "+245", trend: "up", icon: Users, color: "bg-accent/10 text-accent" },
  { title: "Revenue", value: "R28.5M", change: "+12%", trend: "up", icon: CreditCard, color: "bg-success/10 text-success" },
  { title: "Avg Attendance", value: "95.2%", change: "+0.8%", trend: "up", icon: CheckCircle2, color: "bg-warning/10 text-warning" },
];

const recentActivities = [
  { id: 1, message: "New admission: Sarah Johnson (Grade 10)", time: "2 min ago", type: "admission" },
  { id: 2, message: "Fee payment received: R12,500 from Van Der Merwe", time: "15 min ago", type: "payment" },
  { id: 3, message: "Attendance marked: Class 8B complete", time: "32 min ago", type: "attendance" },
  { id: 4, message: "New assignment posted: Mathematics Grade 11", time: "1 hour ago", type: "academic" },
  { id: 5, message: "Parent meeting scheduled: 14:00 today", time: "2 hours ago", type: "event" },
];

const studentActivities = [
  { id: 1, message: "New assignment: Mathematics Chapter 5", time: "1 hour ago", type: "assignment" },
  { id: 2, message: "Grade posted: English Essay - 85%", time: "2 hours ago", type: "grade" },
  { id: 3, message: "Upcoming exam: Science (Dec 5)", time: "1 day ago", type: "exam" },
  { id: 4, message: "Library book due: 'To Kill a Mockingbird'", time: "2 days ago", type: "library" },
];

const upcomingEvents = [
  { id: 1, title: "Staff Meeting", date: "Today, 14:00", type: "meeting" },
  { id: 2, title: "Grade 12 Final Exams", date: "Nov 15-30", type: "exam" },
  { id: 3, title: "Sports Day", date: "Dec 5", type: "event" },
  { id: 4, title: "Term End", date: "Dec 15", type: "holiday" },
];

const gradePerformance = [
  { grade: "Grade 8", average: 72, students: 156 },
  { grade: "Grade 9", average: 68, students: 142 },
  { grade: "Grade 10", average: 74, students: 138 },
  { grade: "Grade 11", average: 71, students: 125 },
  { grade: "Grade 12", average: 76, students: 118 },
];

const mySubjects = [
  { name: "Mathematics", grade: 82, trend: "up" },
  { name: "English", grade: 78, trend: "up" },
  { name: "Science", grade: 85, trend: "up" },
  { name: "History", grade: 72, trend: "down" },
  { name: "Geography", grade: 76, trend: "up" },
];

const Dashboard = () => {
  const { currentViewRole, user } = useAuth();

  const getStatsForRole = () => {
    switch (currentViewRole) {
      case "developer":
      case "admin":
        return adminStats;
      case "master":
        return masterStats;
      case "teacher":
        return teacherStats;
      case "student":
        return studentStats;
      case "parent":
        return parentStats;
      case "staff":
        return staffStats;
      default:
        return adminStats;
    }
  };

  const getActivitiesForRole = () => {
    switch (currentViewRole) {
      case "student":
        return studentActivities;
      default:
        return recentActivities;
    }
  };

  const getRoleTitle = () => {
    switch (currentViewRole) {
      case "developer":
        return "Developer Dashboard";
      case "master":
        return "Multi-School Overview";
      case "admin":
        return "School Dashboard";
      case "teacher":
        return "Teacher Dashboard";
      case "student":
        return "My Dashboard";
      case "parent":
        return "Parent Portal";
      case "staff":
        return "Staff Dashboard";
      default:
        return "Dashboard";
    }
  };

  const stats = getStatsForRole();
  const activities = getActivitiesForRole();

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">{getRoleTitle()}</h1>
            <p className="text-muted-foreground font-body mt-1">
              {currentViewRole === "student" 
                ? `Welcome back, ${user?.first_name || "Student"}! Here's your academic overview.`
                : currentViewRole === "parent"
                ? "Monitor your children's academic progress and school activities."
                : currentViewRole === "teacher"
                ? "Manage your classes, assignments, and student performance."
                : currentViewRole === "staff"
                ? "View your tasks and manage daily operations."
                : currentViewRole === "master"
                ? "Overview of all schools under your management."
                : "Welcome back! Here's what's happening at your school today."}
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" size="default">
              <Calendar className="w-4 h-4 mr-2" />
              Today: {new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}
            </Button>
            <Button variant="gold">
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

        {/* Main Content Grid */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Recent Activity / My Grades */}
          <Card className="lg:col-span-2 border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display text-lg">
                {currentViewRole === "student" ? "My Subjects" : "Recent Activity"}
              </CardTitle>
              <Button variant="ghost" size="sm" className="text-primary">
                View All
                <ArrowUpRight className="w-4 h-4 ml-1" />
              </Button>
            </CardHeader>
            <CardContent>
              {currentViewRole === "student" ? (
                <div className="space-y-4">
                  {mySubjects.map((subject) => (
                    <div key={subject.name} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                          <BookOpen className="w-5 h-5 text-primary" />
                        </div>
                        <span className="font-medium">{subject.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Progress value={subject.grade} className="w-24 h-2" />
                        <span className="font-bold text-foreground w-12 text-right">{subject.grade}%</span>
                        {subject.trend === "up" ? (
                          <TrendingUp className="w-4 h-4 text-success" />
                        ) : (
                          <TrendingDown className="w-4 h-4 text-destructive" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {activities.map((activity) => (
                    <div
                      key={activity.id}
                      className="flex items-start gap-4 p-3 rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="w-2 h-2 rounded-full bg-accent mt-2 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground font-body">{activity.message}</p>
                        <p className="text-xs text-muted-foreground font-body flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" />
                          {activity.time}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Upcoming Events */}
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display text-lg">
                {currentViewRole === "student" ? "My Schedule" : "Upcoming Events"}
              </CardTitle>
              <Button variant="ghost" size="sm" className="text-primary">
                Calendar
                <ArrowUpRight className="w-4 h-4 ml-1" />
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {upcomingEvents.map((event) => (
                  <div
                    key={event.id}
                    className="flex items-center gap-4 p-3 rounded-lg border border-border hover:border-primary/30 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Calendar className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground font-body truncate">
                        {event.title}
                      </p>
                      <p className="text-xs text-muted-foreground font-body">{event.date}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Grade Performance - Only for Admin/Teacher/Master */}
        {["admin", "developer", "master", "teacher"].includes(currentViewRole) && (
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="font-display text-lg">Grade Performance Overview</CardTitle>
                <p className="text-sm text-muted-foreground font-body mt-1">
                  Average academic performance by grade level
                </p>
              </div>
              <Button variant="outline" size="sm">
                <BookOpen className="w-4 h-4 mr-2" />
                View Reports
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {gradePerformance.map((grade) => (
                  <div key={grade.grade} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-foreground font-body w-20">
                          {grade.grade}
                        </span>
                        <span className="text-xs text-muted-foreground font-body">
                          {grade.students} students
                        </span>
                      </div>
                      <span className="text-sm font-semibold text-foreground font-display">
                        {grade.average}%
                      </span>
                    </div>
                    <Progress value={grade.average} className="h-2" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Parent-specific: Children Overview */}
        {currentViewRole === "parent" && (
          <Card className="border-border">
            <CardHeader>
              <CardTitle className="font-display text-lg">My Children</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  { name: "John Smith", grade: "Grade 10", average: 82, attendance: 96 },
                  { name: "Emma Smith", grade: "Grade 8", average: 88, attendance: 98 },
                ].map((child) => (
                  <Card key={child.name} className="border-border">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                          <Users className="w-6 h-6 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium">{child.name}</p>
                          <p className="text-sm text-muted-foreground">{child.grade}</p>
                        </div>
                      </div>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Average</span>
                          <Badge variant="outline" className="bg-success/10 text-success">{child.average}%</Badge>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Attendance</span>
                          <Badge variant="outline" className="bg-primary/10 text-primary">{child.attendance}%</Badge>
                        </div>
                      </div>
                      <Button variant="outline" size="sm" className="w-full mt-4">
                        View Details
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Staff-specific: My Tasks */}
        {currentViewRole === "staff" && (
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display text-lg">My Tasks</CardTitle>
              <Button size="sm">
                <ClipboardList className="w-4 h-4 mr-2" />
                View All Tasks
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {[
                  { title: "Process student registrations", due: "Today", status: "in_progress" },
                  { title: "Update library inventory", due: "Tomorrow", status: "pending" },
                  { title: "Prepare monthly report", due: "Dec 5", status: "pending" },
                ].map((task, i) => (
                  <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-border">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${task.status === "in_progress" ? "bg-blue-500" : "bg-gray-400"}`} />
                      <span className="font-medium">{task.title}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted-foreground">Due: {task.due}</span>
                      <Badge variant="outline" className={task.status === "in_progress" ? "bg-blue-500/10 text-blue-500" : ""}>
                        {task.status === "in_progress" ? "In Progress" : "Pending"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
