import { useState } from "react";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Users,
  GraduationCap,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Brain,
  Target,
  Lightbulb,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const attendanceData = [
  { month: "Jan", rate: 96.2 },
  { month: "Feb", rate: 95.8 },
  { month: "Mar", rate: 97.1 },
  { month: "Apr", rate: 94.5 },
  { month: "May", rate: 96.8 },
  { month: "Jun", rate: 95.2 },
];

const gradeDistribution = [
  { grade: "A", count: 245, color: "#22c55e" },
  { grade: "B", count: 380, color: "#3b82f6" },
  { grade: "C", count: 290, color: "#f59e0b" },
  { grade: "D", count: 150, color: "#ef4444" },
  { grade: "F", count: 45, color: "#991b1b" },
];

const feeCollectionData = [
  { month: "Jan", collected: 1200000, outstanding: 300000 },
  { month: "Feb", collected: 1350000, outstanding: 250000 },
  { month: "Mar", collected: 1400000, outstanding: 200000 },
  { month: "Apr", collected: 1100000, outstanding: 400000 },
  { month: "May", collected: 1500000, outstanding: 150000 },
  { month: "Jun", collected: 1450000, outstanding: 180000 },
];

const enrollmentTrend = [
  { year: "2019", students: 980 },
  { year: "2020", students: 1050 },
  { year: "2021", students: 1120 },
  { year: "2022", students: 1180 },
  { year: "2023", students: 1220 },
  { year: "2024", students: 1247 },
];

const predictions = [
  { id: 1, type: "warning", title: "At-Risk Students", description: "12 students identified at risk of failing based on current performance trends", metric: "12", action: "Review Cases" },
  { id: 2, type: "success", title: "Fee Collection Forecast", description: "Projected 98% collection rate for next quarter based on payment patterns", metric: "98%", action: "View Details" },
  { id: 3, type: "info", title: "Enrollment Prediction", description: "Expected 5% increase in applications for next academic year", metric: "+5%", action: "Plan Capacity" },
  { id: 4, type: "warning", title: "Teacher Workload", description: "3 teachers approaching maximum teaching hours threshold", metric: "3", action: "Redistribute" },
];

const Analytics = () => {
  const [timeRange, setTimeRange] = useState("6-months");

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Analytics & Insights</h1>
            <p className="text-muted-foreground mt-1">Data-driven insights and AI predictions</p>
          </div>
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1-month">Last Month</SelectItem>
              <SelectItem value="3-months">Last 3 Months</SelectItem>
              <SelectItem value="6-months">Last 6 Months</SelectItem>
              <SelectItem value="1-year">Last Year</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <Badge variant="default" className="flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> +2.2%
                </Badge>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold">1,247</p>
                <p className="text-sm text-muted-foreground">Total Students</p>
              </div>
              <Progress value={85} className="mt-2 h-1" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-success" />
                </div>
                <Badge variant="default" className="flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> +1.5%
                </Badge>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold">96.8%</p>
                <p className="text-sm text-muted-foreground">Attendance Rate</p>
              </div>
              <Progress value={96.8} className="mt-2 h-1" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-accent" />
                </div>
                <Badge variant="secondary" className="flex items-center gap-1">
                  <TrendingDown className="w-3 h-3" /> -0.8%
                </Badge>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold">72.4%</p>
                <p className="text-sm text-muted-foreground">Avg. Grade</p>
              </div>
              <Progress value={72.4} className="mt-2 h-1" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-warning" />
                </div>
                <Badge variant="default" className="flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> +3.2%
                </Badge>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold">94.2%</p>
                <p className="text-sm text-muted-foreground">Fee Collection</p>
              </div>
              <Progress value={94.2} className="mt-2 h-1" />
            </CardContent>
          </Card>
        </div>

        {/* AI Predictions */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            <CardTitle>AI-Powered Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {predictions.map((pred) => (
                <div key={pred.id} className={`p-4 rounded-lg border ${
                  pred.type === "warning" ? "border-warning/50 bg-warning/5" :
                  pred.type === "success" ? "border-success/50 bg-success/5" :
                  "border-primary/50 bg-primary/5"
                }`}>
                  <div className="flex items-start justify-between mb-2">
                    {pred.type === "warning" ? <AlertTriangle className="w-5 h-5 text-warning" /> :
                     pred.type === "success" ? <Target className="w-5 h-5 text-success" /> :
                     <Lightbulb className="w-5 h-5 text-primary" />}
                    <span className="text-2xl font-bold">{pred.metric}</span>
                  </div>
                  <h4 className="font-semibold text-sm mb-1">{pred.title}</h4>
                  <p className="text-xs text-muted-foreground mb-3">{pred.description}</p>
                  <Button size="sm" variant="outline" className="w-full">{pred.action}</Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="performance" className="space-y-4">
          <TabsList>
            <TabsTrigger value="performance">Academic Performance</TabsTrigger>
            <TabsTrigger value="attendance">Attendance Trends</TabsTrigger>
            <TabsTrigger value="finance">Financial Analytics</TabsTrigger>
            <TabsTrigger value="enrollment">Enrollment</TabsTrigger>
          </TabsList>

          <TabsContent value="performance" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Grade Distribution</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={gradeDistribution}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="grade" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="count" fill="hsl(var(--primary))">
                          {gradeDistribution.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Grade Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {gradeDistribution.map((grade) => (
                      <div key={grade.grade} className="flex items-center gap-4">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold" style={{ backgroundColor: grade.color }}>
                          {grade.grade}
                        </div>
                        <div className="flex-1">
                          <div className="flex justify-between mb-1">
                            <span className="text-sm font-medium">Grade {grade.grade}</span>
                            <span className="text-sm text-muted-foreground">{grade.count} students</span>
                          </div>
                          <Progress value={(grade.count / 1110) * 100} className="h-2" />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="attendance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Attendance Rate Trend</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={attendanceData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis domain={[90, 100]} />
                      <Tooltip />
                      <Line type="monotone" dataKey="rate" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: "hsl(var(--primary))" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="finance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Fee Collection vs Outstanding</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={feeCollectionData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip formatter={(value: number) => `R${(value / 1000).toFixed(0)}K`} />
                      <Bar dataKey="collected" fill="hsl(var(--success))" name="Collected" />
                      <Bar dataKey="outstanding" fill="hsl(var(--destructive))" name="Outstanding" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="enrollment" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Student Enrollment Trend</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={enrollmentTrend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="year" />
                      <YAxis domain={[900, 1300]} />
                      <Tooltip />
                      <Line type="monotone" dataKey="students" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ fill: "hsl(var(--accent))" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Analytics;
