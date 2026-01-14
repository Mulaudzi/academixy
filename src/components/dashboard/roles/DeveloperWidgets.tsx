import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget } from "../widgets/MessagesWidget";
import { RealtimeActivity } from "../widgets/RealtimeActivity";
import { SystemHealthWidget } from "../widgets/SystemHealthWidget";
import { ApiErrorWidget } from "../widgets/ApiErrorWidget";
import { UserSessionsWidget } from "../widgets/UserSessionsWidget";
import { QuickTestWidget } from "../widgets/QuickTestWidget";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const DeveloperWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading, error } = useDashboard("developer");

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!metrics) {
    return <div className="text-muted-foreground text-center py-8">Unable to load dashboard data</div>;
  }

  const systemHealthData = metrics.chartData.attendance || [
    { name: "Mon", value: 99.2 },
    { name: "Tue", value: 99.8 },
    { name: "Wed", value: 99.5 },
    { name: "Thu", value: 99.9 },
    { name: "Fri", value: 99.7 },
    { name: "Sat", value: 100 },
    { name: "Sun", value: 99.9 },
  ];

  const databaseStats = metrics.chartData.distribution || [
    { name: "Students", value: 5678 },
    { name: "Teachers", value: 890 },
    { name: "Parents", value: 4521 },
    { name: "Staff", value: 234 },
  ];

  const schoolDistribution = [
    { name: "Primary", value: 3500 },
    { name: "Secondary", value: 4200 },
    { name: "High School", value: 3800 },
    { name: "Technical", value: 1920 },
  ];

  const recentLogs = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "System operational", time: "Now", type: "system" },
  ];

  const pendingTasks = metrics.tasks.map((t, i) => ({
    id: t.id,
    title: t.title,
    due: t.due,
    status: (t.status as "pending" | "in_progress" | "completed" | "overdue") || "pending",
    assignee: "System",
  }));

  const profileAlerts = metrics.alerts.map(a => ({
    id: a.id,
    message: a.message,
    type: a.type,
    action: a.action,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Quick Test Widget - Prominent Position */}
      <QuickTestWidget />

      <SystemHealthWidget 
        uptime="99.9%"
        activeSessions={45}
        apiCalls={1200}
        cpuUsage={35}
        memoryUsage={62}
        lastBackup="2 hours ago"
      />

      <ApiErrorWidget onRefresh={() => {}} onViewAll={() => navigate("/dashboard/developer/api-tester")} />

      <MetricChart
        title="System Health Trend"
        subtitle="Uptime: 99.9% | Active Sessions: 45"
        data={systemHealthData}
        type="area"
        onViewMore={() => navigate("/dashboard/developer/api-tester")}
      />

      <ActivityList
        title="Recent System Logs"
        activities={recentLogs}
        viewAllHref="/dashboard/developer/api-tester"
      />

      <MetricChart
        title="Database Records"
        subtitle={`Total: ${databaseStats.reduce((s, d) => s + d.value, 0).toLocaleString()}`}
        data={databaseStats}
        type="bar"
        onViewMore={() => navigate("/dashboard/developer/schema")}
      />

      <div className="lg:col-span-2">
        <TaskList
          title="Pending Tasks Across Schools"
          tasks={pendingTasks}
          showAssignee={true}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>

      <AlertWidget
        title="System Alerts"
        alerts={profileAlerts}
        onViewAll={() => navigate("/dashboard/students")}
      />

      <div className="lg:col-span-2">
        <MetricChart
          title="Student Distribution by School Type"
          subtitle="Total: 13,420 students"
          data={schoolDistribution}
          type="pie"
          onViewMore={() => navigate("/dashboard/schools")}
        />
      </div>

      <ProfileInsights
        title="Developer Insights"
        completionPercent={92}
        insights={[
          { id: 1, label: "API Response Time", value: "Avg: 120ms", type: "info" },
          { id: 2, label: "Queries per minute", value: "120 qpm", type: "info" },
          { id: 3, label: "Run Test Agent", type: "action", actionLabel: "Start Tests" },
        ]}
        onViewProfile={() => navigate("/dashboard/developer/test-agent")}
      />

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/reports")} />
      </div>
    </div>
  );
};

export const DashboardSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
    {[1, 2, 3, 4, 5, 6].map((i) => (
      <Card key={i} className={i === 4 || i === 6 ? "lg:col-span-2" : ""}>
        <CardHeader>
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-48 mt-2" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    ))}
  </div>
);
