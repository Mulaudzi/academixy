import { useNavigate } from "react-router-dom";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";

export const StaffWidgets = () => {
  const navigate = useNavigate();

  // Assigned tasks
  const assignedTasks = [
    { id: 1, title: "Process student registrations", due: "Today", status: "in_progress" as const, priority: "high" as const, assignee: "Collaborator: Admin" },
    { id: 2, title: "Update library inventory", due: "Tomorrow", status: "pending" as const, assignee: "Solo" },
    { id: 3, title: "Prepare monthly report", due: "Dec 5", status: "pending" as const, assignee: "Collaborator: Finance" },
    { id: 4, title: "Organize transport schedules", due: "Dec 8", status: "pending" as const, priority: "medium" as const },
    { id: 5, title: "Health records audit", due: "Dec 10", status: "pending" as const },
  ];

  // Operational metrics
  const operationalMetrics = [
    { name: "Mon", value: 12 },
    { name: "Tue", value: 18 },
    { name: "Wed", value: 15 },
    { name: "Thu", value: 22 },
    { name: "Fri", value: 20 },
    { name: "Sat", value: 8 },
  ];

  // Collaboration alerts
  const collaborationAlerts = [
    { id: 1, message: "3 new collaborators added to your tasks", type: "info" as const, action: "View" },
    { id: 2, message: "Task 'Library audit' marked urgent", type: "warning" as const, action: "View Task" },
    { id: 3, message: "Approved: Leave request for Dec 20-22", type: "success" as const },
    { id: 4, message: "Monthly report due in 5 days", type: "info" as const },
  ];

  // Recent audit logs
  const myLogs = [
    { id: 1, message: "Processed 15 new student IDs", time: "1 hour ago" },
    { id: 2, message: "Updated transport route #3", time: "2 hours ago" },
    { id: 3, message: "Library book checkout: 12 items", time: "3 hours ago" },
    { id: 4, message: "Generated attendance report", time: "Yesterday" },
    { id: 5, message: "Submitted expense claim", time: "2 days ago" },
  ];

  // Pending approvals
  const pendingApprovals = [
    { id: 1, title: "Invoice #1234 approval", due: "Today", status: "pending" as const, priority: "high" as const },
    { id: 2, title: "Leave request: Mr. Peters", due: "Today", status: "pending" as const },
    { id: 3, title: "Purchase order: Stationery", due: "Tomorrow", status: "pending" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* My Assigned Tasks */}
      <div className="lg:col-span-2">
        <TaskList
          title="My Assigned Tasks"
          tasks={assignedTasks}
          showAssignee={true}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>

      {/* Collaboration Alerts */}
      <AlertWidget
        title="Collaboration Alerts"
        alerts={collaborationAlerts}
        onViewAll={() => navigate("/dashboard/tasks")}
      />

      {/* Profile Updates */}
      <ProfileInsights
        title="My Profile"
        insights={[
          { id: 1, label: "Payroll Processed", value: "Salary credited: Nov 25", type: "info" },
          { id: 2, label: "Leave Balance", value: "8 days remaining", type: "info" },
          { id: 3, label: "Performance review due", type: "warning", actionLabel: "Prepare" },
          { id: 4, label: "Update emergency contact", type: "action", actionLabel: "Update" },
        ]}
        onViewProfile={() => navigate("/dashboard/staff-profile")}
      />

      {/* Pending Approvals */}
      <TaskList
        title="Pending Approvals"
        tasks={pendingApprovals}
        onViewAll={() => navigate("/dashboard/invoices")}
      />

      {/* Operational Metrics */}
      <MetricChart
        title="Operational Metrics"
        subtitle="Library Issues This Week: 95 total"
        data={operationalMetrics}
        type="bar"
        onViewMore={() => navigate("/dashboard/library")}
      />

      {/* My Recent Logs */}
      <div className="lg:col-span-2">
        <ActivityList
          title="My Activity Log"
          activities={myLogs}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      {/* Workload Distribution */}
      <MetricChart
        title="My Workload"
        subtitle="Tasks by category"
        data={[
          { name: "Admin", value: 35 },
          { name: "Library", value: 25 },
          { name: "Transport", value: 20 },
          { name: "Other", value: 20 },
        ]}
        type="pie"
        onViewMore={() => navigate("/dashboard/reports")}
      />
    </div>
  );
};
