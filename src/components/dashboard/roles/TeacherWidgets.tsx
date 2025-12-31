import { useNavigate } from "react-router-dom";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";

export const TeacherWidgets = () => {
  const navigate = useNavigate();

  // Assignment submission rate per class
  const submissionRate = [
    { name: "Class 10A", value: 92 },
    { name: "Class 10B", value: 85 },
    { name: "Class 11A", value: 88 },
    { name: "Class 11B", value: 78 },
    { name: "Class 12A", value: 95 },
  ];

  // Teaching load by subject
  const teachingLoad = [
    { name: "Math", value: 8 },
    { name: "Physics", value: 6 },
    { name: "Calculus", value: 4 },
    { name: "Remedial", value: 2 },
  ];

  // Student alerts
  const studentAlerts = [
    { id: 1, message: "5 students with low performance (<50%)", type: "warning" as const, action: "View Students" },
    { id: 2, message: "3 students absent today", type: "info" as const, action: "Mark Attendance" },
    { id: 3, message: "2 assignments past due date", type: "warning" as const, action: "Send Reminder" },
    { id: 4, message: "Class 10A achieved 90% avg on test", type: "success" as const },
  ];

  // Recent class activity
  const classActivity = [
    { id: 1, message: "Graded: Mathematics Quiz - Class 10A", time: "30 min ago" },
    { id: 2, message: "Posted: Physics Assignment Ch. 5", time: "2 hours ago" },
    { id: 3, message: "Attendance marked: Class 11B", time: "3 hours ago" },
    { id: 4, message: "Parent meeting scheduled: John's mother", time: "Yesterday" },
    { id: 5, message: "Exam paper submitted for review", time: "Yesterday" },
  ];

  // Parent communications
  const parentComms = [
    { id: 1, message: "Mrs. Smith: Requested progress report", time: "1 hour ago" },
    { id: 2, message: "Mr. Johnson: Excused absence for Emma", time: "3 hours ago" },
    { id: 3, message: "Parent-teacher meeting confirmed", time: "Yesterday" },
    { id: 4, message: "Fee query redirected to admin", time: "2 days ago" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Student Alerts */}
      <AlertWidget
        title="Student Alerts"
        alerts={studentAlerts}
        onViewAll={() => navigate("/dashboard/students")}
      />

      {/* Assignment Submission Rate */}
      <MetricChart
        title="Assignment Submission Rate"
        subtitle="Average: 85% across all classes"
        data={submissionRate}
        type="bar"
        onViewMore={() => navigate("/dashboard/assignments")}
      />

      {/* My Profile Insights */}
      <ProfileInsights
        title="My Profile Insights"
        insights={[
          { id: 1, label: "Performance Review Due", value: "In 2 weeks", type: "warning", actionLabel: "Prepare" },
          { id: 2, label: "Leave Balance", value: "10 days remaining", type: "info" },
          { id: 3, label: "SACE Registration", value: "Valid until Dec 2025", type: "info" },
          { id: 4, label: "Complete CPD hours", type: "action", actionLabel: "Log Hours" },
        ]}
        onViewProfile={() => navigate("/dashboard/teacher-profile")}
      />

      {/* Recent Class Activity */}
      <div className="lg:col-span-2">
        <ActivityList
          title="Recent Class Activity"
          activities={classActivity}
          viewAllHref="/dashboard/classes"
        />
      </div>

      {/* Parent Communication Log */}
      <ActivityList
        title="Parent Communications"
        activities={parentComms}
        viewAllHref="/dashboard/bulk-messaging"
      />

      {/* Teaching Load */}
      <MetricChart
        title="Teaching Load"
        subtitle="Hours per week by subject"
        data={teachingLoad}
        type="pie"
        onViewMore={() => navigate("/dashboard/timetable")}
      />

      {/* Pending Tasks */}
      <div className="lg:col-span-2">
        <TaskList
          title="My Tasks"
          tasks={[
            { id: 1, title: "Grade Class 10A midterm papers", due: "Today", status: "in_progress" as const, priority: "high" },
            { id: 2, title: "Prepare lesson plan - Chapter 6", due: "Tomorrow", status: "pending" as const },
            { id: 3, title: "Submit exam questions for review", due: "Dec 5", status: "pending" as const },
            { id: 4, title: "Complete student progress reports", due: "Dec 10", status: "pending" as const },
            { id: 5, title: "Attend staff meeting", due: "Today, 14:00", status: "pending" as const },
          ]}
          onViewAll={() => navigate("/dashboard/tasks")}
        />
      </div>
    </div>
  );
};
