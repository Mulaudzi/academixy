import { useNavigate } from "react-router-dom";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";

export const MasterWidgets = () => {
  const navigate = useNavigate();

  // Revenue per school
  const revenueData = [
    { name: "School A", value: 5200000 },
    { name: "School B", value: 4800000 },
    { name: "School C", value: 6100000 },
    { name: "School D", value: 4200000 },
    { name: "School E", value: 3800000 },
  ];

  // Enrollment trends
  const enrollmentTrends = [
    { name: "Jan", value: 120 },
    { name: "Feb", value: 145 },
    { name: "Mar", value: 98 },
    { name: "Apr", value: 180 },
    { name: "May", value: 165 },
    { name: "Jun", value: 200 },
  ];

  // Master activity log
  const masterActivity = [
    { id: 1, message: "School A: New fee structure applied", time: "10 min ago" },
    { id: 2, message: "School B: 15 new admissions approved", time: "1 hour ago" },
    { id: 3, message: "Cross-school report generated", time: "2 hours ago" },
    { id: 4, message: "School C: Staff payroll processed", time: "3 hours ago" },
    { id: 5, message: "System-wide notification sent", time: "Yesterday" },
  ];

  // Top performing schools
  const topSchools = [
    { id: 1, title: "School C - 96.5% attendance", due: "Top 1", status: "completed" as const },
    { id: 2, title: "School A - 94.2% fee collection", due: "Top 2", status: "completed" as const },
    { id: 3, title: "School B - 88% grade average", due: "Top 3", status: "completed" as const },
    { id: 4, title: "School D - 85% attendance", due: "Top 4", status: "in_progress" as const },
  ];

  // Alerts
  const masterAlerts = [
    { id: 1, message: "2 schools with overdue payments", type: "warning" as const, action: "View Schools" },
    { id: 2, message: "School E: Low attendance this week (82%)", type: "warning" as const, action: "View Details" },
    { id: 3, message: "All schools synced successfully", type: "success" as const },
    { id: 4, message: "Monthly report due in 3 days", type: "info" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Cross-School Revenue */}
      <div className="lg:col-span-2">
        <MetricChart
          title="Cross-School Revenue Breakdown"
          subtitle="Total Revenue: R28.5M | +12% from last year"
          data={revenueData}
          type="bar"
          onViewMore={() => navigate("/dashboard/reports")}
        />
      </div>

      {/* Enrollment Trends */}
      <MetricChart
        title="Enrollment Trends"
        subtitle="New students per month"
        data={enrollmentTrends}
        type="line"
        onViewMore={() => navigate("/dashboard/admissions")}
      />

      {/* Top Performing Schools */}
      <TaskList
        title="Top Performing Schools"
        tasks={topSchools}
        onViewAll={() => navigate("/dashboard/schools")}
      />

      {/* Master Activity Log */}
      <ActivityList
        title="Master Activity Log"
        activities={masterActivity}
        viewAllHref="/dashboard/reports"
      />

      {/* Alerts Overview */}
      <AlertWidget
        title="Alerts Overview"
        alerts={masterAlerts}
        onViewAll={() => navigate("/dashboard/schools")}
      />

      {/* Profile Completion Rate */}
      <div className="lg:col-span-2">
        <ProfileInsights
          title="Profile Completion Rates"
          completionPercent={92}
          insights={[
            { id: 1, label: "School A - 98% complete", type: "info" },
            { id: 2, label: "School B - 95% complete", type: "info" },
            { id: 3, label: "School C - 88% complete", type: "warning", actionLabel: "View Incomplete" },
            { id: 4, label: "School D - 82% complete", type: "warning", actionLabel: "View Incomplete" },
          ]}
          onViewProfile={() => navigate("/dashboard/schools")}
        />
      </div>

      {/* School Distribution */}
      <MetricChart
        title="Student Distribution"
        subtitle="By school location"
        data={[
          { name: "Urban", value: 8500 },
          { name: "Suburban", value: 4200 },
          { name: "Rural", value: 2720 },
        ]}
        type="pie"
        onViewMore={() => navigate("/dashboard/analytics")}
      />
    </div>
  );
};
