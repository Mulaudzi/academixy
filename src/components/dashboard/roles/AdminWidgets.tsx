import { useNavigate } from "react-router-dom";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";

export const AdminWidgets = () => {
  const navigate = useNavigate();

  // Staff performance
  const staffPerformance = [
    { name: "Admin", value: 92 },
    { name: "Teaching", value: 88 },
    { name: "Support", value: 85 },
    { name: "Finance", value: 90 },
    { name: "IT", value: 78 },
  ];

  // Admission funnel
  const admissionPipeline = [
    { name: "Applied", value: 50 },
    { name: "Reviewed", value: 42 },
    { name: "Approved", value: 35 },
    { name: "Enrolled", value: 28 },
  ];

  // Financial forecast
  const financialForecast = [
    { name: "Jan", value: 450000, projected: 420000 },
    { name: "Feb", value: 520000, projected: 500000 },
    { name: "Mar", value: 480000, projected: 510000 },
    { name: "Apr", value: 610000, projected: 550000 },
    { name: "May", value: 580000, projected: 600000 },
    { name: "Jun", value: 720000, projected: 650000 },
  ];

  // Discipline incidents
  const disciplineIncidents = [
    { id: 1, message: "Late arrival: John Smith (Grade 10)", time: "Today, 08:15" },
    { id: 2, message: "Uniform violation: Emma Lee (Grade 9)", time: "Today, 09:30" },
    { id: 3, message: "Absence without leave: Mark Jones", time: "Yesterday" },
    { id: 4, message: "Behavior report: Class 8B incident", time: "2 days ago" },
    { id: 5, message: "Resolved: Bullying case closed", time: "3 days ago" },
  ];

  // Recent profile updates
  const profileUpdates = [
    { id: 1, message: "Teacher Sarah's certification updated", time: "1 hour ago" },
    { id: 2, message: "New student medical record added", time: "2 hours ago" },
    { id: 3, message: "Staff leave request approved", time: "3 hours ago" },
    { id: 4, message: "Parent contact info updated", time: "Yesterday" },
  ];

  // Campus alerts
  const campusAlerts = [
    { id: 1, message: "Low library stock: 15 books overdue", type: "warning" as const, action: "View Library" },
    { id: 2, message: "Transport: Bus 3 delayed 15 mins", type: "info" as const },
    { id: 3, message: "3 pending admission reviews", type: "warning" as const, action: "Review Now" },
    { id: 4, message: "All classrooms cleaned", type: "success" as const },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Staff Performance */}
      <MetricChart
        title="Staff Performance"
        subtitle="Tasks Completed: 85% | Avg Leave: 12 days"
        data={staffPerformance}
        type="bar"
        onViewMore={() => navigate("/dashboard/staff")}
      />

      {/* Discipline Incidents */}
      <ActivityList
        title="Recent Discipline Incidents"
        activities={disciplineIncidents}
        viewAllHref="/dashboard/discipline"
      />

      {/* Admission Pipeline */}
      <MetricChart
        title="Admission Pipeline"
        subtitle="Current cycle: 50 applications"
        data={admissionPipeline}
        type="bar"
        onViewMore={() => navigate("/dashboard/admissions")}
      />

      {/* Recent Profile Updates */}
      <ActivityList
        title="Recent Profile Updates"
        activities={profileUpdates}
        viewAllHref="/dashboard/students"
      />

      {/* Campus Alerts */}
      <AlertWidget
        title="Campus Alerts"
        alerts={campusAlerts}
        onViewAll={() => navigate("/dashboard/events")}
      />

      {/* Financial Forecast */}
      <MetricChart
        title="Financial Forecast"
        subtitle="Projected vs Actual Fee Collection"
        data={financialForecast}
        type="area"
        onViewMore={() => navigate("/dashboard/accounting")}
      />

      {/* Admin Insights */}
      <div className="lg:col-span-2">
        <ProfileInsights
          title="School Health Overview"
          completionPercent={94}
          insights={[
            { id: 1, label: "Student profiles", value: "98% complete", type: "info" },
            { id: 2, label: "Teacher certifications", value: "95% up to date", type: "info" },
            { id: 3, label: "5 students with incomplete records", type: "warning", actionLabel: "View Students" },
            { id: 4, label: "2 staff pending document verification", type: "warning", actionLabel: "Review" },
          ]}
          onViewProfile={() => navigate("/dashboard/settings")}
        />
      </div>

      {/* Quick Tasks */}
      <TaskList
        title="Pending Approvals"
        tasks={[
          { id: 1, title: "Leave request: Mr. Adams", due: "Today", status: "pending" as const, priority: "high" },
          { id: 2, title: "Fee waiver: Student #1234", due: "Today", status: "pending" as const },
          { id: 3, title: "Field trip permission", due: "Tomorrow", status: "in_progress" as const },
          { id: 4, title: "Budget allocation Q2", due: "Dec 10", status: "pending" as const },
        ]}
        onViewAll={() => navigate("/dashboard/tasks")}
      />
    </div>
  );
};
