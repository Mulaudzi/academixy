import {
  Activity,
  Database,
  Server,
  Users,
  FileText,
  AlertTriangle,
  Clock,
  Building2,
  Zap,
} from "lucide-react";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { useNavigate } from "react-router-dom";

export const DeveloperWidgets = () => {
  const navigate = useNavigate();

  // System health data
  const systemHealthData = [
    { name: "Mon", value: 99.2 },
    { name: "Tue", value: 99.8 },
    { name: "Wed", value: 99.5 },
    { name: "Thu", value: 99.9 },
    { name: "Fri", value: 99.7 },
    { name: "Sat", value: 100 },
    { name: "Sun", value: 99.9 },
  ];

  // Database stats
  const databaseStats = [
    { name: "Students", value: 5678 },
    { name: "Teachers", value: 890 },
    { name: "Parents", value: 4521 },
    { name: "Staff", value: 234 },
    { name: "Classes", value: 156 },
  ];

  // Multi-school distribution
  const schoolDistribution = [
    { name: "Primary", value: 3500 },
    { name: "Secondary", value: 4200 },
    { name: "High School", value: 3800 },
    { name: "Technical", value: 1920 },
  ];

  // Recent audit logs
  const recentLogs = [
    { id: 1, message: "User auth.admin@school.com logged in", time: "2 min ago" },
    { id: 2, message: "Database backup completed successfully", time: "15 min ago" },
    { id: 3, message: "API rate limit reached for /api/students", time: "32 min ago" },
    { id: 4, message: "New edge function deployed: send-notification", time: "1 hour ago" },
    { id: 5, message: "Schema migration applied: v2.1.0", time: "2 hours ago" },
  ];

  // Pending tasks across schools
  const pendingTasks = [
    { id: 1, title: "Review pending admissions", due: "Today", status: "in_progress" as const, assignee: "School Admin A" },
    { id: 2, title: "Database optimization required", due: "Today", status: "overdue" as const, assignee: "System" },
    { id: 3, title: "Update fee structures", due: "Tomorrow", status: "pending" as const, assignee: "School B" },
    { id: 4, title: "Fix SMS gateway timeout", due: "Dec 5", status: "pending" as const, assignee: "Dev Team" },
    { id: 5, title: "Generate annual reports", due: "Dec 10", status: "pending" as const, assignee: "All Schools" },
  ];

  // Profile alerts
  const profileAlerts = [
    { id: 1, message: "3 users with unverified email addresses", type: "warning" as const, action: "View Users" },
    { id: 2, message: "5 students missing ID documents", type: "warning" as const, action: "View Students" },
    { id: 3, message: "Database growth +15% this month", type: "info" as const },
    { id: 4, message: "All API endpoints operational", type: "success" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* System Health Chart */}
      <MetricChart
        title="System Health"
        subtitle="Uptime: 99.9% | Active Sessions: 45 | API Calls: 1,200/day"
        data={systemHealthData}
        type="area"
        onViewMore={() => navigate("/dashboard/developer/api-tester")}
      />

      {/* Recent Logs */}
      <ActivityList
        title="Recent System Logs"
        activities={recentLogs}
        viewAllHref="/dashboard/developer/api-tester"
      />

      {/* Database Stats */}
      <MetricChart
        title="Database Records"
        subtitle="Total: 11,479 | Growth: +15%"
        data={databaseStats}
        type="bar"
        onViewMore={() => navigate("/dashboard/developer/schema")}
      />

      {/* Pending Tasks Across Schools */}
      <div className="lg:col-span-2">
        <TaskList
          title="Pending Tasks Across Schools"
          tasks={pendingTasks}
          showAssignee={true}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>

      {/* Profile Alerts */}
      <AlertWidget
        title="System Alerts"
        alerts={profileAlerts}
        onViewAll={() => navigate("/dashboard/students")}
      />

      {/* Multi-School Distribution */}
      <div className="lg:col-span-2">
        <MetricChart
          title="Student Distribution by School Type"
          subtitle="Total: 13,420 students across 12 schools"
          data={schoolDistribution}
          type="pie"
          onViewMore={() => navigate("/dashboard/schools")}
        />
      </div>

      {/* Developer Insights */}
      <ProfileInsights
        title="Developer Insights"
        completionPercent={92}
        insights={[
          { id: 1, label: "API Response Time", value: "Avg: 120ms", type: "info" },
          { id: 2, label: "Queries per minute", value: "120 qpm", type: "info" },
          { id: 3, label: "2 slow endpoints detected", type: "warning", actionLabel: "Optimize" },
          { id: 4, label: "Run Test Agent", type: "action", actionLabel: "Start Tests" },
        ]}
        onViewProfile={() => navigate("/dashboard/developer/test-agent")}
      />
    </div>
  );
};
