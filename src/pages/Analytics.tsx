import { useState, useEffect } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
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
  Cell,
} from "recharts";
import api from "@/lib/api";

interface AnalyticsMetrics {
  total_students: number;
  students_change: number;
  attendance_rate: number;
  attendance_change: number;
  avg_grade: number;
  grade_change: number;
  fee_collection: number;
  fee_change: number;
}

interface Prediction {
  entity_code: string;
  type: "warning" | "success" | "info";
  title: string;
  description: string;
  metric: string;
  action: string;
}

interface ChartData {
  attendance: Array<{ month: string; rate: number }>;
  grades: Array<{ grade: string; count: number; color: string }>;
  finance: Array<{ month: string; collected: number; outstanding: number }>;
  enrollment: Array<{ year: string; students: number }>;
}

const Analytics = () => {
  const [timeRange, setTimeRange] = useState("6-months");
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<AnalyticsMetrics | null>(null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [chartData, setChartData] = useState<ChartData>({
    attendance: [],
    grades: [],
    finance: [],
    enrollment: []
  });

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const [metricsRes, predictionsRes, attendanceRes, gradesRes, financeRes, enrollmentRes] = await Promise.all([
        api.getAnalyticsData({ school_id: 1, type: "metrics", time_range: timeRange }),
        api.getAnalyticsPredictions(1),
        api.getAnalyticsData({ school_id: 1, type: "attendance", time_range: timeRange }),
        api.getAnalyticsData({ school_id: 1, type: "grades", time_range: timeRange }),
        api.getAnalyticsData({ school_id: 1, type: "finance", time_range: timeRange }),
        api.getAnalyticsData({ school_id: 1, type: "enrollment", time_range: timeRange }),
      ]);

      if (metricsRes.success && metricsRes.data) {
        setMetrics(metricsRes.data as AnalyticsMetrics);
      }
      if (predictionsRes.success && predictionsRes.data) {
        setPredictions(predictionsRes.data as Prediction[]);
      }
      
      setChartData({
        attendance: attendanceRes.success ? (attendanceRes.data as ChartData['attendance']) || [] : [],
        grades: gradesRes.success ? (gradesRes.data as ChartData['grades']) || [] : [],
        finance: financeRes.success ? (financeRes.data as ChartData['finance']) || [] : [],
        enrollment: enrollmentRes.success ? (enrollmentRes.data as ChartData['enrollment']) || [] : [],
      });
    } catch (error) {
      console.error("Failed to fetch analytics:", error);
      toast.error("Failed to load analytics data");
    } finally {
      setLoading(false);
    }
  };

  const totalGradeStudents = chartData.grades.reduce((sum, g) => sum + g.count, 0) || 1;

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
                {loading ? (
                  <Skeleton className="h-6 w-16" />
                ) : (
                  <Badge variant="default" className="flex items-center gap-1">
                    {(metrics?.students_change || 0) >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {(metrics?.students_change || 0) >= 0 ? "+" : ""}{metrics?.students_change?.toFixed(1) || 0}%
                  </Badge>
                )}
              </div>
              <div className="mt-3">
                {loading ? (
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <p className="text-2xl font-bold">{metrics?.total_students?.toLocaleString() || 0}</p>
                )}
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
                {loading ? (
                  <Skeleton className="h-6 w-16" />
                ) : (
                  <Badge variant="default" className="flex items-center gap-1">
                    {(metrics?.attendance_change || 0) >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {(metrics?.attendance_change || 0) >= 0 ? "+" : ""}{metrics?.attendance_change?.toFixed(1) || 0}%
                  </Badge>
                )}
              </div>
              <div className="mt-3">
                {loading ? (
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <p className="text-2xl font-bold">{metrics?.attendance_rate?.toFixed(1) || 0}%</p>
                )}
                <p className="text-sm text-muted-foreground">Attendance Rate</p>
              </div>
              <Progress value={metrics?.attendance_rate || 0} className="mt-2 h-1" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-accent" />
                </div>
                {loading ? (
                  <Skeleton className="h-6 w-16" />
                ) : (
                  <Badge variant="secondary" className="flex items-center gap-1">
                    {(metrics?.grade_change || 0) >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {(metrics?.grade_change || 0) >= 0 ? "+" : ""}{metrics?.grade_change?.toFixed(1) || 0}%
                  </Badge>
                )}
              </div>
              <div className="mt-3">
                {loading ? (
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <p className="text-2xl font-bold">{metrics?.avg_grade?.toFixed(1) || 0}%</p>
                )}
                <p className="text-sm text-muted-foreground">Avg. Grade</p>
              </div>
              <Progress value={metrics?.avg_grade || 0} className="mt-2 h-1" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-warning" />
                </div>
                {loading ? (
                  <Skeleton className="h-6 w-16" />
                ) : (
                  <Badge variant="default" className="flex items-center gap-1">
                    {(metrics?.fee_change || 0) >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {(metrics?.fee_change || 0) >= 0 ? "+" : ""}{metrics?.fee_change?.toFixed(1) || 0}%
                  </Badge>
                )}
              </div>
              <div className="mt-3">
                {loading ? (
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <p className="text-2xl font-bold">{metrics?.fee_collection?.toFixed(1) || 0}%</p>
                )}
                <p className="text-sm text-muted-foreground">Fee Collection</p>
              </div>
              <Progress value={metrics?.fee_collection || 0} className="mt-2 h-1" />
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
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="p-4 rounded-lg border">
                    <Skeleton className="h-6 w-full mb-2" />
                    <Skeleton className="h-4 w-3/4 mb-2" />
                    <Skeleton className="h-4 w-full mb-3" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                ))}
              </div>
            ) : predictions.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Brain className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No predictions available at this time.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {predictions.map((pred) => (
                  <div key={pred.entity_code} className={`p-4 rounded-lg border ${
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
            )}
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
                  {loading ? (
                    <Skeleton className="h-[300px] w-full" />
                  ) : chartData.grades.length === 0 ? (
                    <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                      No grade data available
                    </div>
                  ) : (
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData.grades}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="grade" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="count" fill="hsl(var(--primary))">
                            {chartData.grades.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color || "hsl(var(--primary))"} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Grade Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="space-y-4">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="flex items-center gap-4">
                          <Skeleton className="w-8 h-8 rounded-full" />
                          <Skeleton className="h-4 flex-1" />
                        </div>
                      ))}
                    </div>
                  ) : chartData.grades.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-muted-foreground">
                      No grade data available
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {chartData.grades.map((grade) => (
                        <div key={grade.grade} className="flex items-center gap-4">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold" style={{ backgroundColor: grade.color || "hsl(var(--primary))" }}>
                            {grade.grade}
                          </div>
                          <div className="flex-1">
                            <div className="flex justify-between mb-1">
                              <span className="text-sm font-medium">Grade {grade.grade}</span>
                              <span className="text-sm text-muted-foreground">{grade.count} students</span>
                            </div>
                            <Progress value={(grade.count / totalGradeStudents) * 100} className="h-2" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                {loading ? (
                  <Skeleton className="h-[400px] w-full" />
                ) : chartData.attendance.length === 0 ? (
                  <div className="h-[400px] flex items-center justify-center text-muted-foreground">
                    No attendance data available
                  </div>
                ) : (
                  <div className="h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.attendance}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" />
                        <YAxis domain={[90, 100]} />
                        <Tooltip />
                        <Line type="monotone" dataKey="rate" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: "hsl(var(--primary))" }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="finance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Fee Collection vs Outstanding</CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-[400px] w-full" />
                ) : chartData.finance.length === 0 ? (
                  <div className="h-[400px] flex items-center justify-center text-muted-foreground">
                    No financial data available
                  </div>
                ) : (
                  <div className="h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData.finance}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" />
                        <YAxis />
                        <Tooltip formatter={(value: number) => `R${(value / 1000).toFixed(0)}K`} />
                        <Bar dataKey="collected" fill="hsl(var(--success))" name="Collected" />
                        <Bar dataKey="outstanding" fill="hsl(var(--destructive))" name="Outstanding" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="enrollment" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Student Enrollment Trend</CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-[400px] w-full" />
                ) : chartData.enrollment.length === 0 ? (
                  <div className="h-[400px] flex items-center justify-center text-muted-foreground">
                    No enrollment data available
                  </div>
                ) : (
                  <div className="h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.enrollment}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="year" />
                        <YAxis domain={[900, 1300]} />
                        <Tooltip />
                        <Line type="monotone" dataKey="students" stroke="hsl(var(--accent))" strokeWidth={2} dot={{ fill: "hsl(var(--accent))" }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Analytics;