import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";

export const StudentWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("student");

  if (loading || !metrics) {
    return <DashboardSkeleton />;
  }

  const attendanceTrends = metrics.chartData.attendance || [
    { name: "Week 1", value: 100 },
    { name: "Week 2", value: 100 },
    { name: "Week 3", value: 80 },
    { name: "Week 4", value: 100 },
    { name: "Week 5", value: 100 },
    { name: "Week 6", value: 90 },
  ];

  const gradeData = metrics.chartData.grades || [
    { name: "Math", value: 85 },
    { name: "English", value: 78 },
    { name: "Science", value: 92 },
    { name: "History", value: 72 },
  ];

  const recentGrades = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "No recent grades", time: "—", type: "info" },
  ];

  const upcomingTasks = metrics.tasks.map(t => ({
    ...t,
    status: t.status as "pending" | "in_progress" | "completed" | "overdue",
    priority: t.priority as "low" | "medium" | "high" | undefined,
  }));

  const extracurricular = metrics.alerts.length > 0 ? metrics.alerts : [
    { id: 1, message: "No upcoming activities", type: "info" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <ActivityList
        title="My Recent Grades"
        activities={recentGrades}
        viewAllHref="/dashboard/grades"
      />

      <MetricChart
        title="My Attendance"
        subtitle="Current: 96% | Goal: 95%"
        data={attendanceTrends}
        type="line"
        onViewMore={() => navigate("/dashboard/attendance")}
      />

      <ProfileInsights
        title="My Profile"
        completionPercent={85}
        insights={[
          { id: 1, label: "Add profile photo", type: "action", actionLabel: "Upload" },
          { id: 2, label: "Emergency contact added", type: "info" },
          { id: 3, label: "Medical info updated", type: "info" },
        ]}
        onViewProfile={() => navigate("/dashboard/student-profile")}
      />

      <div className="lg:col-span-2">
        <TaskList
          title="Upcoming Tests & Assignments"
          tasks={upcomingTasks}
          onViewAll={() => navigate("/dashboard/assignments")}
        />
      </div>

      <AlertWidget
        title="Activities & Reminders"
        alerts={extracurricular}
        onViewAll={() => navigate("/dashboard/events")}
      />

      <div className="lg:col-span-2">
        <ActivityList
          title="Messages from Parents"
          activities={metrics.activities.slice(0, 3)}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      <MetricChart
        title="My Subject Performance"
        subtitle="Current term average: 78%"
        data={gradeData}
        type="bar"
        onViewMore={() => navigate("/dashboard/grades")}
      />

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/grades")} />
      </div>
    </div>
  );
};
