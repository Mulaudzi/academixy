import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { 
  X, Users, GraduationCap, BookOpen, CreditCard, Calendar,
  TrendingUp, Bell, CheckCircle2, Clock, BarChart3, 
  MessageSquare, FileText, Settings, Search, Plus, ChevronRight,
  ArrowUpRight, ArrowDownRight, Home, User, Shield
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface LiveDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const menuItems = [
  { icon: Home, label: "Dashboard", active: true },
  { icon: Users, label: "Students" },
  { icon: GraduationCap, label: "Teachers" },
  { icon: BookOpen, label: "Classes" },
  { icon: Calendar, label: "Timetable" },
  { icon: CreditCard, label: "Fees" },
  { icon: BarChart3, label: "Reports" },
  { icon: MessageSquare, label: "Messages" },
  { icon: Settings, label: "Settings" },
];

const students = [
  { name: "Thabo Mokoena", grade: "10A", status: "Present", score: 85 },
  { name: "Lerato Dlamini", grade: "10A", status: "Present", score: 92 },
  { name: "Sipho Nkosi", grade: "10B", status: "Late", score: 78 },
  { name: "Nomsa Khumalo", grade: "10B", status: "Present", score: 88 },
];

const recentActivities = [
  { icon: Users, text: "12 new admissions approved", time: "2m ago", type: "success" },
  { icon: CreditCard, text: "R45,000 in fees collected", time: "15m ago", type: "info" },
  { icon: Calendar, text: "Parent meeting scheduled", time: "1h ago", type: "warning" },
  { icon: Bell, text: "Grade 10 results published", time: "3h ago", type: "success" },
];

const quickStats = [
  { label: "Total Students", value: "1,247", change: "+12%", trend: "up", icon: Users },
  { label: "Attendance", value: "96.8%", change: "+2.3%", trend: "up", icon: CheckCircle2 },
  { label: "Fee Collection", value: "R2.4M", change: "+18%", trend: "up", icon: CreditCard },
  { label: "Active Classes", value: "48", change: "0%", trend: "neutral", icon: BookOpen },
];

export function LiveDemoModal({ isOpen, onClose }: LiveDemoModalProps) {
  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", duration: 0.5 }}
            className="w-full max-w-7xl h-[90vh] bg-card rounded-2xl shadow-2xl overflow-hidden border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Browser Chrome */}
            <div className="bg-muted/50 px-4 py-3 border-b border-border flex items-center gap-2">
              <div className="flex gap-1.5">
                <button onClick={onClose} className="w-3 h-3 rounded-full bg-destructive hover:opacity-80 transition-opacity" />
                <div className="w-3 h-3 rounded-full bg-warning" />
                <div className="w-3 h-3 rounded-full bg-success" />
              </div>
              <div className="flex-1 mx-4">
                <div className="flex items-center gap-2 bg-background rounded-lg px-4 py-2 max-w-md mx-auto">
                  <Shield className="w-4 h-4 text-success" />
                  <span className="text-sm text-muted-foreground">https://app.academixy.co.za/dashboard</span>
                </div>
              </div>
              <Badge variant="secondary" className="bg-success/10 text-success border-success/20">
                Live Demo
              </Badge>
            </div>

            <div className="flex h-[calc(100%-52px)]">
              {/* Sidebar */}
              <div className="w-64 bg-sidebar border-r border-sidebar-border p-4 flex flex-col">
                {/* Logo */}
                <div className="flex items-center gap-3 px-2 mb-8">
                  <div className="w-10 h-10 rounded-xl bg-gradient-hero flex items-center justify-center">
                    <GraduationCap className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <div className="font-semibold text-sidebar-foreground">Academixy</div>
                    <div className="text-[10px] text-sidebar-foreground/60">Demo School</div>
                  </div>
                </div>

                {/* Menu */}
                <nav className="flex-1 space-y-1">
                  {menuItems.map((item) => (
                    <button
                      key={item.label}
                      onClick={() => setActiveMenu(item.label)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                        activeMenu === item.label
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                      }`}
                    >
                      <item.icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  ))}
                </nav>

                {/* User */}
                <div className="pt-4 border-t border-sidebar-border">
                  <div className="flex items-center gap-3 px-2">
                    <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-sidebar-foreground truncate">Admin User</div>
                      <div className="text-xs text-sidebar-foreground/60">admin@demo.school</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Main Content */}
              <div className="flex-1 overflow-auto">
                {/* Header */}
                <div className="sticky top-0 bg-card/95 backdrop-blur-sm border-b border-border px-6 py-4 flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
                    <p className="text-sm text-muted-foreground">Welcome back! Here's your school overview.</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type="text"
                        placeholder="Search..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-4 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <Button size="sm" variant="default" className="gap-2">
                      <Plus className="w-4 h-4" />
                      Add New
                    </Button>
                  </div>
                </div>

                {/* Dashboard Content */}
                <div className="p-6 space-y-6">
                  {/* Stats Grid */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {quickStats.map((stat, index) => (
                      <motion.div
                        key={stat.label}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                      >
                        <Card className="hover:shadow-md transition-shadow">
                          <CardContent className="p-5">
                            <div className="flex items-center justify-between mb-3">
                              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                                <stat.icon className="w-5 h-5 text-primary" />
                              </div>
                              <Badge 
                                variant="secondary"
                                className={stat.trend === "up" ? "bg-success/10 text-success" : ""}
                              >
                                {stat.trend === "up" && <ArrowUpRight className="w-3 h-3 mr-1" />}
                                {stat.change}
                              </Badge>
                            </div>
                            <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                            <div className="text-xs text-muted-foreground">{stat.label}</div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    ))}
                  </div>

                  <div className="grid lg:grid-cols-3 gap-6">
                    {/* Left Column */}
                    <div className="lg:col-span-2 space-y-6">
                      {/* Chart Card */}
                      <Card>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Attendance Overview</CardTitle>
                            <Badge variant="secondary">This Week</Badge>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="flex items-end justify-between h-40 px-2">
                            {[96, 94, 98, 92, 95].map((value, i) => (
                              <motion.div
                                key={i}
                                initial={{ height: 0 }}
                                animate={{ height: `${value}%` }}
                                transition={{ duration: 0.8, delay: i * 0.1 }}
                                className="flex flex-col items-center gap-2"
                              >
                                <div 
                                  className="w-12 bg-gradient-to-t from-primary to-primary/60 rounded-t-lg"
                                  style={{ height: `${value}%` }}
                                />
                                <span className="text-xs text-muted-foreground">
                                  {["Mon", "Tue", "Wed", "Thu", "Fri"][i]}
                                </span>
                              </motion.div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>

                      {/* Students Table */}
                      <Card>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-base">Recent Students</CardTitle>
                            <Button variant="ghost" size="sm" className="text-primary">
                              View All <ChevronRight className="w-4 h-4 ml-1" />
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {students.map((student, i) => (
                              <motion.div
                                key={student.name}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.1 }}
                                className="flex items-center justify-between p-3 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                                    <span className="text-sm font-semibold text-primary">
                                      {student.name.split(" ").map(n => n[0]).join("")}
                                    </span>
                                  </div>
                                  <div>
                                    <div className="font-medium text-foreground">{student.name}</div>
                                    <div className="text-xs text-muted-foreground">Grade {student.grade}</div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4">
                                  <Badge variant={student.status === "Present" ? "default" : "secondary"} className={student.status === "Present" ? "bg-success/10 text-success border-success/20" : "bg-warning/10 text-warning border-warning/20"}>
                                    {student.status}
                                  </Badge>
                                  <div className="text-right">
                                    <div className="text-sm font-semibold text-foreground">{student.score}%</div>
                                    <div className="text-xs text-muted-foreground">Avg Score</div>
                                  </div>
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Right Column */}
                    <div className="space-y-6">
                      {/* Recent Activity */}
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Clock className="w-4 h-4 text-primary" />
                            Recent Activity
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {recentActivities.map((activity, i) => (
                            <motion.div
                              key={i}
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: i * 0.1 }}
                              className="flex items-start gap-3 p-2"
                            >
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                                activity.type === "success" ? "bg-success/10" :
                                activity.type === "info" ? "bg-info/10" : "bg-warning/10"
                              }`}>
                                <activity.icon className={`w-4 h-4 ${
                                  activity.type === "success" ? "text-success" :
                                  activity.type === "info" ? "text-info" : "text-warning"
                                }`} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-foreground">{activity.text}</p>
                                <p className="text-xs text-muted-foreground">{activity.time}</p>
                              </div>
                            </motion.div>
                          ))}
                        </CardContent>
                      </Card>

                      {/* Quick Actions */}
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">Quick Actions</CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 gap-2">
                          {[
                            { icon: Users, label: "Add Student" },
                            { icon: CreditCard, label: "Record Payment" },
                            { icon: FileText, label: "New Report" },
                            { icon: MessageSquare, label: "Send Message" },
                          ].map((action, i) => (
                            <Button
                              key={action.label}
                              variant="outline"
                              className="h-auto py-3 flex-col gap-2 hover:bg-primary/5 hover:border-primary/30"
                            >
                              <action.icon className="w-5 h-5 text-primary" />
                              <span className="text-xs">{action.label}</span>
                            </Button>
                          ))}
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
