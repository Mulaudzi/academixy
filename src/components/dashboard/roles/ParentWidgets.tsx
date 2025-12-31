import { useNavigate } from "react-router-dom";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";

export const ParentWidgets = () => {
  const navigate = useNavigate();

  // Children's recent grades
  const childrenGrades = [
    { id: 1, message: "John - Mathematics: 85% (A)", time: "Today" },
    { id: 2, message: "Emma - English Essay: 92% (A)", time: "Today" },
    { id: 3, message: "John - Science Test: 78% (B+)", time: "Yesterday" },
    { id: 4, message: "Emma - History: 88% (A-)", time: "2 days ago" },
    { id: 5, message: "John - Geography Project: 82% (B+)", time: "Last week" },
  ];

  // Fee payment history
  const feeHistory = [
    { name: "Jul", value: 15000 },
    { name: "Aug", value: 15000 },
    { name: "Sep", value: 15000 },
    { name: "Oct", value: 15000 },
    { name: "Nov", value: 12500 },
    { name: "Dec", value: 0 },
  ];

  // Teacher communications
  const teacherComms = [
    { id: 1, message: "Mrs. Adams: John's progress is excellent", time: "2 hours ago" },
    { id: 2, message: "Mr. Smith: Emma needs help with Math", time: "Yesterday" },
    { id: 3, message: "Parent meeting reminder: Dec 15", time: "2 days ago" },
    { id: 4, message: "Sports Day permission form", time: "3 days ago" },
  ];

  // Attendance alerts
  const attendanceAlerts = [
    { id: 1, message: "Emma: 100% attendance this month", type: "success" as const },
    { id: 2, message: "John: Absent 1 day this week (excused)", type: "info" as const },
    { id: 3, message: "Both children have no late arrivals", type: "success" as const },
  ];

  // Upcoming school events
  const upcomingEvents = [
    { id: 1, title: "Parent-Teacher Meeting", due: "Dec 15", status: "pending" as const },
    { id: 2, title: "Sports Day - John registered", due: "Dec 5", status: "in_progress" as const },
    { id: 3, title: "Emma's Art Exhibition", due: "Dec 8", status: "pending" as const },
    { id: 4, title: "Term End Ceremony", due: "Dec 15", status: "pending" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Children's Recent Grades */}
      <div className="lg:col-span-2">
        <ActivityList
          title="Children's Recent Grades"
          activities={childrenGrades}
          viewAllHref="/dashboard/grades"
        />
      </div>

      {/* Attendance Alerts */}
      <AlertWidget
        title="Attendance Alerts"
        alerts={attendanceAlerts}
        onViewAll={() => navigate("/dashboard/attendance")}
      />

      {/* Profile Insights */}
      <ProfileInsights
        title="Family Profile"
        completionPercent={92}
        insights={[
          { id: 1, label: "John's health record updated", type: "info" },
          { id: 2, label: "Emma needs consent form signed", type: "warning", actionLabel: "Sign Now" },
          { id: 3, label: "Emergency contacts verified", type: "info" },
          { id: 4, label: "Update John's allergy info", type: "action", actionLabel: "Update" },
        ]}
        onViewProfile={() => navigate("/dashboard/parent-profile")}
      />

      {/* Upcoming School Events */}
      <TaskList
        title="Upcoming School Events"
        tasks={upcomingEvents}
        onViewAll={() => navigate("/dashboard/events")}
      />

      {/* Fee Payment History */}
      <MetricChart
        title="Fee Payment History"
        subtitle="Outstanding: R2,500 | Due: Dec 15"
        data={feeHistory}
        type="bar"
        onViewMore={() => navigate("/dashboard/invoices")}
      />

      {/* Teacher Communications */}
      <div className="lg:col-span-2">
        <ActivityList
          title="Messages from Teachers"
          activities={teacherComms}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      {/* Children's Performance */}
      <MetricChart
        title="Children's Performance"
        subtitle="Current term averages"
        data={[
          { name: "John", value: 82 },
          { name: "Emma", value: 88 },
        ]}
        type="bar"
        onViewMore={() => navigate("/dashboard/grades")}
      />
    </div>
  );
};
