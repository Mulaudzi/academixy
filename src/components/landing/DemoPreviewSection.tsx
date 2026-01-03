import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { 
  Users, BookOpen, Calendar, CreditCard, TrendingUp, 
  Bell, CheckCircle2, Clock, BarChart3, PieChart,
  ArrowUpRight, ArrowDownRight, GraduationCap, Shield
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

const attendanceData = [
  { day: "Mon", value: 96 },
  { day: "Tue", value: 94 },
  { day: "Wed", value: 98 },
  { day: "Thu", value: 92 },
  { day: "Fri", value: 95 },
];

const performanceData = [
  { subject: "Maths", score: 82, color: "bg-primary" },
  { subject: "English", score: 88, color: "bg-accent" },
  { subject: "Science", score: 75, color: "bg-info" },
  { subject: "History", score: 91, color: "bg-warning" },
];

const recentActivities = [
  { icon: Users, text: "12 new admissions approved", time: "2 min ago", type: "success" },
  { icon: CreditCard, text: "R45,000 in fees collected today", time: "15 min ago", type: "info" },
  { icon: Calendar, text: "Parent meeting scheduled", time: "1 hour ago", type: "warning" },
  { icon: Bell, text: "Grade 10 exam results published", time: "3 hours ago", type: "success" },
];

const quickStats = [
  { label: "Total Students", value: "1,247", change: "+12%", trend: "up", icon: Users },
  { label: "Attendance Rate", value: "96.8%", change: "+2.3%", trend: "up", icon: CheckCircle2 },
  { label: "Fee Collection", value: "R2.4M", change: "+18%", trend: "up", icon: CreditCard },
  { label: "Active Classes", value: "48", change: "0%", trend: "neutral", icon: BookOpen },
];

export function DemoPreviewSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const y1 = useTransform(scrollYProgress, [0, 1], [100, -100]);
  const y2 = useTransform(scrollYProgress, [0, 1], [50, -50]);
  const opacity = useTransform(scrollYProgress, [0, 0.2, 0.8, 1], [0, 1, 1, 0]);

  return (
    <section ref={sectionRef} className="py-24 bg-muted/30 relative overflow-hidden">
      {/* Background Pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--border))_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border))_1px,transparent_1px)] bg-[size:60px_60px] opacity-30" />
      
      <div className="container mx-auto px-4 relative z-10">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-6">
            <BarChart3 className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium text-primary">Live Demo Preview</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-6">
            See It in{" "}
            <span className="text-gradient-primary">Action</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            This is what your school's command center looks like. Real-time data, 
            beautiful insights, and everything you need at a glance.
          </p>
        </motion.div>

        {/* Dashboard Demo */}
        <div className="grid lg:grid-cols-12 gap-6 max-w-7xl mx-auto">
          {/* Left Column - Stats */}
          <motion.div 
            style={{ y: y1 }}
            className="lg:col-span-8 space-y-6"
          >
            {/* Stats Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {quickStats.map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                >
                  <Card className="border-border/50 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                          <stat.icon className="w-5 h-5 text-primary" />
                        </div>
                        <Badge 
                          variant={stat.trend === "up" ? "default" : "secondary"}
                          className={stat.trend === "up" ? "bg-success/10 text-success border-success/20" : ""}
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

            {/* Charts Row */}
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Attendance Chart */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
              >
                <Card className="border-border/50">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base font-semibold">Weekly Attendance</CardTitle>
                      <Badge variant="secondary" className="text-xs">This Week</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-end justify-between h-40 px-2">
                      {attendanceData.map((item, index) => (
                        <motion.div
                          key={item.day}
                          initial={{ height: 0 }}
                          whileInView={{ height: `${item.value}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.8, delay: 0.3 + index * 0.1 }}
                          className="flex flex-col items-center gap-2"
                        >
                          <div 
                            className="w-10 bg-gradient-to-t from-primary to-primary-light rounded-t-lg relative group"
                            style={{ height: `${item.value}%` }}
                          >
                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-foreground text-background text-xs px-2 py-1 rounded">
                              {item.value}%
                            </div>
                          </div>
                          <span className="text-xs text-muted-foreground">{item.day}</span>
                        </motion.div>
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                      <div className="w-2 h-2 rounded-full bg-primary" />
                      Average: 95.0%
                    </div>
                  </CardContent>
                </Card>
              </motion.div>

              {/* Performance Chart */}
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
              >
                <Card className="border-border/50">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base font-semibold">Subject Performance</CardTitle>
                      <Badge variant="secondary" className="text-xs">Grade 10</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {performanceData.map((item, index) => (
                        <motion.div
                          key={item.subject}
                          initial={{ opacity: 0, x: -20 }}
                          whileInView={{ opacity: 1, x: 0 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.5, delay: 0.2 + index * 0.1 }}
                          className="space-y-1"
                        >
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-foreground">{item.subject}</span>
                            <span className="font-semibold text-foreground">{item.score}%</span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              whileInView={{ width: `${item.score}%` }}
                              viewport={{ once: true }}
                              transition={{ duration: 0.8, delay: 0.4 + index * 0.1 }}
                              className={`h-full ${item.color} rounded-full`}
                            />
                          </div>
                        </motion.div>
                      ))}
                    </div>
                    <div className="mt-4 pt-4 border-t border-border">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Class Average</span>
                        <span className="font-bold text-primary">84%</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            </div>

            {/* Fee Collection Chart */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <Card className="border-border/50">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-semibold">Monthly Fee Collection</CardTitle>
                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        <span className="text-muted-foreground">Collected</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
                        <span className="text-muted-foreground">Outstanding</span>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-end justify-between h-32 px-4">
                    {["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((month, index) => {
                      const collected = [65, 78, 82, 75, 88, 92][index];
                      const outstanding = 100 - collected;
                      return (
                        <motion.div
                          key={month}
                          initial={{ opacity: 0, scaleY: 0 }}
                          whileInView={{ opacity: 1, scaleY: 1 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.6, delay: 0.2 + index * 0.1 }}
                          className="flex flex-col items-center gap-1"
                          style={{ transformOrigin: "bottom" }}
                        >
                          <div className="flex flex-col w-8 h-24 rounded-t overflow-hidden">
                            <div 
                              className="bg-muted-foreground/20" 
                              style={{ height: `${outstanding}%` }} 
                            />
                            <div 
                              className="bg-gradient-to-t from-primary to-primary-light flex-1" 
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">{month}</span>
                        </motion.div>
                      );
                    })}
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-4 pt-4 border-t border-border">
                    <div className="text-center">
                      <div className="text-lg font-bold text-foreground">R2.4M</div>
                      <div className="text-xs text-muted-foreground">Collected</div>
                    </div>
                    <div className="text-center">
                      <div className="text-lg font-bold text-warning">R320K</div>
                      <div className="text-xs text-muted-foreground">Outstanding</div>
                    </div>
                    <div className="text-center">
                      <div className="text-lg font-bold text-success">88%</div>
                      <div className="text-xs text-muted-foreground">Collection Rate</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>

          {/* Right Column - Activity & Quick Actions */}
          <motion.div 
            style={{ y: y2 }}
            className="lg:col-span-4 space-y-6"
          >
            {/* Today's Overview */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <Card className="border-border/50 bg-gradient-to-br from-primary/5 to-transparent">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    Today's Overview
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-card rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center">
                        <Users className="w-5 h-5 text-success" />
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">Present</div>
                        <div className="text-xs text-muted-foreground">Students</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-foreground">1,205</div>
                      <div className="text-xs text-success">96.6%</div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-card rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-warning/10 flex items-center justify-center">
                        <GraduationCap className="w-5 h-5 text-warning" />
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">Classes</div>
                        <div className="text-xs text-muted-foreground">In Session</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-foreground">42</div>
                      <div className="text-xs text-muted-foreground">of 48</div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-card rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-info/10 flex items-center justify-center">
                        <Calendar className="w-5 h-5 text-info" />
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">Events</div>
                        <div className="text-xs text-muted-foreground">Scheduled</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-foreground">3</div>
                      <div className="text-xs text-info">Today</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Recent Activity */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.1 }}
            >
              <Card className="border-border/50">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Bell className="w-4 h-4 text-primary" />
                    Recent Activity
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {recentActivities.map((activity, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, x: 20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: 0.3 + index * 0.1 }}
                        className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors"
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          activity.type === "success" ? "bg-success/10" :
                          activity.type === "info" ? "bg-info/10" :
                          "bg-warning/10"
                        }`}>
                          <activity.icon className={`w-4 h-4 ${
                            activity.type === "success" ? "text-success" :
                            activity.type === "info" ? "text-info" :
                            "text-warning"
                          }`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-foreground truncate">{activity.text}</p>
                          <p className="text-xs text-muted-foreground">{activity.time}</p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* System Health */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
            >
              <Card className="border-border/50 bg-gradient-to-br from-success/5 to-transparent">
                <CardContent className="p-5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center">
                      <Shield className="w-5 h-5 text-success" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-foreground">System Status</div>
                      <div className="text-xs text-success">All systems operational</div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Database</span>
                      <span className="text-success">Healthy</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">API Response</span>
                      <span className="text-foreground">45ms</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Uptime</span>
                      <span className="text-foreground">99.99%</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}