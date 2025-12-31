import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";

export const TeacherWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("teacher");

  if (loading || !metrics) {
    return <DashboardSkeleton />;
  }

  const submissionRate = metrics.chartData.submissions || [
    { name: "Class 10A", value: 92 },
    { name: "Class 10B", value: 85 },
    { name: "Class 11A", value: 88 },
    { name: "Class 11B", value: 78 },
  ];

  const teachingLoad = metrics.chartData.load || [
    { name: "Math", value: 8 },
    { name: "Physics", value: 6 },
    { name: "Calculus", value: 4 },
  ];

  const studentAlerts = metrics.alerts.length > 0 ? metrics.alerts : [
    { id: 1, message: "All students performing well", type: "success" as const },
  ];

  const classActivity = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "No recent activity", time: "—", type: "info" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <AlertWidget
        title="Student Alerts"
        alerts={studentAlerts}
        onViewAll={() => navigate("/dashboard/students")}
      />

      <MetricChart
        title="Assignment Submission Rate"
        subtitle="Average: 85% across all classes"
        data={submissionRate}
        type="bar"
        onViewMore={() => navigate("/dashboard/assignments")}
      />

      <ProfileInsights
        title="My Profile Insights"
        insights={[
          { id: 1, label: "Performance Review Due", value: "In 2 weeks", type: "warning", actionLabel: "Prepare" },
          { id: 2, label: "Leave Balance", value: "10 days remaining", type: "info" },
          { id: 3, label: "SACE Registration", value: "Valid until Dec 2025", type: "info" },
        ]}
        onViewProfile={() => navigate("/dashboard/teacher-profile")}
      />

      <div className="lg:col-span-2">
        <ActivityList
          title="Recent Class Activity"
          activities={classActivity}
          viewAllHref="/dashboard/classes"
        />
      </div>

      <ActivityList
        title="Parent Communications"
        activities={metrics.activities.slice(0, 4)}
        viewAllHref="/dashboard/bulk-messaging"
      />

      <MetricChart
        title="Teaching Load"
        subtitle="Hours per week by subject"
        data={teachingLoad}
        type="pie"
        onViewMore={() => navigate("/dashboard/timetable")}
      />

      <div className="lg:col-span-2">
        <TaskList
          title="My Tasks"
          tasks={metrics.tasks.map(t => ({
            ...t,
            status: t.status as "pending" | "in_progress" | "completed" | "overdue",
            priority: t.priority as "low" | "medium" | "high" | undefined,
          }))}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/classes")} />
      </div>
    </div>
  );
};
