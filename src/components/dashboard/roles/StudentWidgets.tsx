import { useNavigate } from "react-router-dom";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";

export const StudentWidgets = () => {
  const navigate = useNavigate();

  // Recent grades
  const recentGrades = [
    { id: 1, message: "Mathematics Quiz: 85% (A)", time: "Today" },
    { id: 2, message: "English Essay: 78% (B+)", time: "Yesterday" },
    { id: 3, message: "Science Lab Report: 92% (A)", time: "2 days ago" },
    { id: 4, message: "History Test: 72% (B)", time: "Last week" },
    { id: 5, message: "Geography Project: 88% (A-)", time: "Last week" },
  ];

  // Attendance trends
  const attendanceTrends = [
    { name: "Week 1", value: 100 },
    { name: "Week 2", value: 100 },
    { name: "Week 3", value: 80 },
    { name: "Week 4", value: 100 },
    { name: "Week 5", value: 100 },
    { name: "Week 6", value: 90 },
  ];

  // Upcoming tasks
  const upcomingTasks = [
    { id: 1, title: "Mathematics Assignment Ch. 5", due: "Tomorrow", status: "in_progress" as const, priority: "high" as const },
    { id: 2, title: "Science Lab Report", due: "Dec 5", status: "pending" as const },
    { id: 3, title: "English Book Report", due: "Dec 8", status: "pending" as const },
    { id: 4, title: "History Presentation", due: "Dec 10", status: "pending" as const },
  ];

  // Parent notes
  const parentNotes = [
    { id: 1, message: "Mom: Great job on your math test!", time: "Today" },
    { id: 2, message: "Dad: Remember to submit your assignment", time: "Yesterday" },
    { id: 3, message: "Parent meeting scheduled for Dec 15", time: "3 days ago" },
  ];

  // Extracurricular activities
  const extracurricular = [
    { id: 1, message: "Sports Day: Registered for 100m race", type: "success" as const },
    { id: 2, message: "Library Books Due: 2 books", type: "warning" as const, action: "Return Now" },
    { id: 3, message: "Chess Club meeting tomorrow", type: "info" as const },
    { id: 4, message: "Art competition: Entry submitted", type: "success" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Recent Grades */}
      <ActivityList
        title="My Recent Grades"
        activities={recentGrades}
        viewAllHref="/dashboard/grades"
      />

      {/* Attendance Trends */}
      <MetricChart
        title="My Attendance"
        subtitle="Current: 96% | Goal: 95%"
        data={attendanceTrends}
        type="line"
        onViewMore={() => navigate("/dashboard/attendance")}
      />

      {/* Profile Completeness */}
      <ProfileInsights
        title="My Profile"
        completionPercent={85}
        insights={[
          { id: 1, label: "Add profile photo", type: "action", actionLabel: "Upload" },
          { id: 2, label: "Emergency contact added", type: "info" },
          { id: 3, label: "Medical info updated", type: "info" },
          { id: 4, label: "Update interests/hobbies", type: "action", actionLabel: "Edit" },
        ]}
        onViewProfile={() => navigate("/dashboard/student-profile")}
      />

      {/* Upcoming Assignments */}
      <div className="lg:col-span-2">
        <TaskList
          title="Upcoming Tests & Assignments"
          tasks={upcomingTasks}
          onViewAll={() => navigate("/dashboard/assignments")}
        />
      </div>

      {/* Extracurricular Activities */}
      <AlertWidget
        title="Activities & Reminders"
        alerts={extracurricular}
        onViewAll={() => navigate("/dashboard/events")}
      />

      {/* Parent Notes */}
      <div className="lg:col-span-2">
        <ActivityList
          title="Messages from Parents"
          activities={parentNotes}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      {/* Grade Distribution */}
      <MetricChart
        title="My Subject Performance"
        subtitle="Current term average: 78%"
        data={[
          { name: "Math", value: 85 },
          { name: "English", value: 78 },
          { name: "Science", value: 92 },
          { name: "History", value: 72 },
          { name: "Geo", value: 88 },
        ]}
        type="bar"
        onViewMore={() => navigate("/dashboard/grades")}
      />
    </div>
  );
};
