import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity, ScheduleWidget, AchievementsWidget } from "../widgets";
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

  const todaySchedule = [
    { id: 1, subject: "Mathematics", time: "08:00 - 09:30", room: "Room 101", teacher: "Mr. Smith", type: "class" as const },
    { id: 2, subject: "English", time: "10:00 - 11:00", room: "Room 203", teacher: "Mrs. Johnson", type: "class" as const },
    { id: 3, subject: "Science", time: "11:30 - 12:30", room: "Lab 2", teacher: "Dr. Brown", type: "class" as const },
    { id: 4, subject: "History Test", time: "14:00 - 15:30", room: "Hall A", type: "exam" as const },
  ];

  const achievements = [
    { id: 1, title: "Perfect Attendance", description: "No absences this term", icon: "trophy" as const, earned: true, date: "Nov 2024" },
    { id: 2, title: "Top Performer", description: "Top 10% in class", icon: "star" as const, earned: true, date: "Oct 2024" },
    { id: 3, title: "Assignment Streak", description: "10 on-time submissions", icon: "target" as const, earned: false },
    { id: 4, title: "Honor Roll", description: "Average above 85%", icon: "award" as const, earned: false },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <ScheduleWidget items={todaySchedule} title="Today's Classes" onViewAll={() => navigate("/dashboard/timetable")} />

      <AchievementsWidget achievements={achievements} title="My Achievements" />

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

      <MetricChart
        title="My Subject Performance"
        subtitle="Current term average: 78%"
        data={gradeData}
        type="bar"
        onViewMore={() => navigate("/dashboard/grades")}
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
          title="Messages from Teachers"
          activities={metrics.activities.slice(0, 3)}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/grades")} />
      </div>
    </div>
  );
};
