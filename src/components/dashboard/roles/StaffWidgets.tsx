import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";

export const StaffWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("staff");

  if (loading || !metrics) {
    return <DashboardSkeleton />;
  }

  const operationalMetrics = metrics.chartData.weekly || [
    { name: "Mon", value: 12 },
    { name: "Tue", value: 18 },
    { name: "Wed", value: 15 },
    { name: "Thu", value: 22 },
    { name: "Fri", value: 20 },
    { name: "Sat", value: 8 },
  ];

  const workloadData = metrics.chartData.workload || [
    { name: "Admin", value: 35 },
    { name: "Library", value: 25 },
    { name: "Transport", value: 20 },
    { name: "Other", value: 20 },
  ];

  const assignedTasks = metrics.tasks.map(t => ({
    ...t,
    status: t.status as "pending" | "in_progress" | "completed" | "overdue",
    priority: t.priority as "low" | "medium" | "high" | undefined,
    assignee: "Me",
  }));

  const collaborationAlerts = metrics.alerts.length > 0 ? metrics.alerts : [
    { id: 1, message: "No pending alerts", type: "info" as const },
  ];

  const myLogs = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "No recent activity", time: "—", type: "info" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <TaskList
          title="My Assigned Tasks"
          tasks={assignedTasks}
          showAssignee={true}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>

      <AlertWidget
        title="Collaboration Alerts"
        alerts={collaborationAlerts}
        onViewAll={() => navigate("/dashboard/tasks")}
      />

      <ProfileInsights
        title="My Profile"
        insights={[
          { id: 1, label: "Payroll Processed", value: "Salary credited: Nov 25", type: "info" },
          { id: 2, label: "Leave Balance", value: "8 days remaining", type: "info" },
          { id: 3, label: "Performance review due", type: "warning", actionLabel: "Prepare" },
        ]}
        onViewProfile={() => navigate("/dashboard/staff-profile")}
      />

      <TaskList
        title="Pending Approvals"
        tasks={metrics.tasks.slice(0, 3).map(t => ({
          ...t,
          status: t.status as "pending" | "in_progress" | "completed" | "overdue",
          priority: t.priority as "low" | "medium" | "high" | undefined,
        }))}
        onViewAll={() => navigate("/dashboard/invoices")}
      />

      <MetricChart
        title="Operational Metrics"
        subtitle="Library Issues This Week: 95 total"
        data={operationalMetrics}
        type="bar"
        onViewMore={() => navigate("/dashboard/library")}
      />

      <div className="lg:col-span-2">
        <ActivityList
          title="My Activity Log"
          activities={myLogs}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      <MetricChart
        title="My Workload"
        subtitle="Tasks by category"
        data={workloadData}
        type="pie"
        onViewMore={() => navigate("/dashboard/reports")}
      />

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/tasks")} />
      </div>
    </div>
  );
};
