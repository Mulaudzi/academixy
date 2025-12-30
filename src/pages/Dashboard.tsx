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
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

const stats = [
  {
    title: "Total Students",
    value: "1,247",
    change: "+12",
    trend: "up",
    icon: Users,
    color: "bg-primary/10 text-primary",
  },
  {
    title: "Active Teachers",
    value: "89",
    change: "+3",
    trend: "up",
    icon: GraduationCap,
    color: "bg-accent/10 text-accent",
  },
  {
    title: "Fee Collection",
    value: "R2.4M",
    change: "94.2%",
    trend: "up",
    icon: CreditCard,
    color: "bg-success/10 text-success",
  },
  {
    title: "Attendance Rate",
    value: "96.8%",
    change: "-0.5%",
    trend: "down",
    icon: CheckCircle2,
    color: "bg-warning/10 text-warning",
  },
];

const recentActivities = [
  { id: 1, message: "New admission: Sarah Johnson (Grade 10)", time: "2 min ago", type: "admission" },
  { id: 2, message: "Fee payment received: R12,500 from Van Der Merwe", time: "15 min ago", type: "payment" },
  { id: 3, message: "Attendance marked: Class 8B complete", time: "32 min ago", type: "attendance" },
  { id: 4, message: "New assignment posted: Mathematics Grade 11", time: "1 hour ago", type: "academic" },
  { id: 5, message: "Parent meeting scheduled: 14:00 today", time: "2 hours ago", type: "event" },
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

const Dashboard = () => {
  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Dashboard</h1>
            <p className="text-muted-foreground font-body mt-1">
              Welcome back! Here's what's happening at your school today.
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" size="default">
              <Calendar className="w-4 h-4 mr-2" />
              Today: {new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}
            </Button>
            <Button variant="gold">
              <Bell className="w-4 h-4 mr-2" />
              Announcements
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
                    <div className={`flex items-center gap-1 text-sm font-medium ${stat.trend === "up" ? "text-success" : "text-destructive"}`}>
                      {stat.trend === "up" ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      {stat.change}
                    </div>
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
          {/* Recent Activity */}
          <Card className="lg:col-span-2 border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display text-lg">Recent Activity</CardTitle>
              <Button variant="ghost" size="sm" className="text-primary">
                View All
                <ArrowUpRight className="w-4 h-4 ml-1" />
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recentActivities.map((activity) => (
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
            </CardContent>
          </Card>

          {/* Upcoming Events */}
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display text-lg">Upcoming Events</CardTitle>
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

        {/* Grade Performance */}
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
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
