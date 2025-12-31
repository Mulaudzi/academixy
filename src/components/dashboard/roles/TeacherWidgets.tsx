import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity, ScheduleWidget, QuickStatsWidget } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";
import { Users, BookOpen, ClipboardCheck, MessageSquare } from "lucide-react";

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

  const gradeDistribution = [
    { name: "A (80-100)", value: 25 },
    { name: "B (60-79)", value: 40 },
    { name: "C (50-59)", value: 20 },
    { name: "D (<50)", value: 15 },
  ];

  const studentAlerts = metrics.alerts.length > 0 ? metrics.alerts : [
    { id: 1, message: "All students performing well", type: "success" as const },
  ];

  const classActivity = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "No recent activity", time: "—", type: "info" },
  ];

  const teacherStats = [
    { id: 1, label: "My Students", value: "120", icon: Users, change: 0 },
    { id: 2, label: "Classes Today", value: "4", icon: BookOpen },
    { id: 3, label: "Pending Grades", value: "12", icon: ClipboardCheck, change: -5 },
    { id: 4, label: "Parent Messages", value: "3", icon: MessageSquare },
  ];

  const todaySchedule = [
    { id: 1, subject: "Mathematics 10A", time: "08:00 - 09:30", room: "Room 101", type: "class" as const },
    { id: 2, subject: "Physics 11B", time: "10:00 - 11:30", room: "Lab 3", type: "class" as const },
    { id: 3, subject: "Calculus 12A", time: "12:00 - 13:00", room: "Room 205", type: "class" as const },
    { id: 4, subject: "Staff Meeting", time: "14:00 - 15:00", room: "Conference A", type: "meeting" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <QuickStatsWidget stats={teacherStats} title="My Overview" icon={BookOpen} />

      <ScheduleWidget items={todaySchedule} title="Today's Schedule" onViewAll={() => navigate("/dashboard/timetable")} />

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

      <MetricChart
        title="Grade Distribution"
        subtitle="Current term"
        data={gradeDistribution}
        type="pie"
        onViewMore={() => navigate("/dashboard/grades")}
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
