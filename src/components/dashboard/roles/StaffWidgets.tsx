import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity, QuickStatsWidget, ScheduleWidget } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";
import { Briefcase, ClipboardCheck, CreditCard, Calendar } from "lucide-react";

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

  const resourceUsage = [
    { name: "Library", value: 95 },
    { name: "Transport", value: 72 },
    { name: "Labs", value: 58 },
    { name: "Equipment", value: 45 },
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

  const staffStats = [
    { id: 1, label: "Pending Tasks", value: "8", icon: ClipboardCheck, change: -10 },
    { id: 2, label: "Processed Today", value: "15", icon: Briefcase, change: 5 },
    { id: 3, label: "Leave Balance", value: "8 days", icon: Calendar },
    { id: 4, label: "Last Payroll", value: "Nov 25", icon: CreditCard },
  ];

  const todaySchedule = [
    { id: 1, subject: "Morning Briefing", time: "08:00 - 08:30", room: "Office", type: "meeting" as const },
    { id: 2, subject: "Library Inventory", time: "09:00 - 12:00", room: "Library", type: "class" as const },
    { id: 3, subject: "Transport Scheduling", time: "13:00 - 14:30", room: "Transport Office", type: "class" as const },
    { id: 4, subject: "Team Meeting", time: "15:00 - 16:00", room: "Conference B", type: "meeting" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <QuickStatsWidget stats={staffStats} title="My Overview" icon={Briefcase} />

      <ScheduleWidget items={todaySchedule} title="Today's Schedule" onViewAll={() => navigate("/dashboard/tasks")} />

      <AlertWidget
        title="Collaboration Alerts"
        alerts={collaborationAlerts}
        onViewAll={() => navigate("/dashboard/tasks")}
      />

      <div className="lg:col-span-2">
        <TaskList
          title="My Assigned Tasks"
          tasks={assignedTasks}
          showAssignee={true}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>

      <ProfileInsights
        title="My Profile"
        insights={[
          { id: 1, label: "Payroll Processed", value: "Salary credited: Nov 25", type: "info" },
          { id: 2, label: "Leave Balance", value: "8 days remaining", type: "info" },
          { id: 3, label: "Performance review due", type: "warning", actionLabel: "Prepare" },
        ]}
        onViewProfile={() => navigate("/dashboard/staff-profile")}
      />

      <MetricChart
        title="Resource Usage"
        subtitle="Items processed this week"
        data={resourceUsage}
        type="bar"
        onViewMore={() => navigate("/dashboard/library")}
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
