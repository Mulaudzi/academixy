import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity, QuickStatsWidget } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";
import { Users, GraduationCap, CreditCard, ClipboardCheck } from "lucide-react";

export const AdminWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("admin");

  if (loading || !metrics) {
    return <DashboardSkeleton />;
  }

  const staffPerformance = [
    { name: "Admin", value: 92 },
    { name: "Teaching", value: 88 },
    { name: "Support", value: 85 },
    { name: "Finance", value: 90 },
  ];

  const admissionPipeline = [
    { name: "Applied", value: 50 },
    { name: "Reviewed", value: 42 },
    { name: "Approved", value: 35 },
    { name: "Enrolled", value: 28 },
  ];

  const financialForecast = metrics.chartData.attendance || [
    { name: "Jan", value: 450000 },
    { name: "Feb", value: 520000 },
    { name: "Mar", value: 480000 },
    { name: "Apr", value: 610000 },
    { name: "May", value: 580000 },
    { name: "Jun", value: 720000 },
  ];

  const disciplineTrends = [
    { name: "Week 1", value: 3 },
    { name: "Week 2", value: 5 },
    { name: "Week 3", value: 2 },
    { name: "Week 4", value: 4 },
  ];

  const disciplineIncidents = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "All systems operational", time: "Now", type: "info" },
  ];

  const schoolStats = [
    { id: 1, label: "Total Students", value: "1,250", icon: GraduationCap, change: 5 },
    { id: 2, label: "Total Staff", value: "85", icon: Users, change: 2 },
    { id: 3, label: "Attendance Rate", value: "96%", icon: ClipboardCheck, change: 1 },
    { id: 4, label: "Fee Collection", value: "92%", icon: CreditCard, change: 3 },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <QuickStatsWidget stats={schoolStats} title="School Overview" icon={GraduationCap} />

      <MetricChart
        title="Staff Performance"
        subtitle="Tasks Completed: 85%"
        data={staffPerformance}
        type="bar"
        onViewMore={() => navigate("/dashboard/staff")}
      />

      <MetricChart
        title="Discipline Trends"
        subtitle="Weekly incidents"
        data={disciplineTrends}
        type="line"
        onViewMore={() => navigate("/dashboard/discipline")}
      />

      <ActivityList
        title="Recent Activity"
        activities={disciplineIncidents}
        viewAllHref="/dashboard/discipline"
      />

      <MetricChart
        title="Admission Pipeline"
        subtitle="Current cycle: 50 applications"
        data={admissionPipeline}
        type="bar"
        onViewMore={() => navigate("/dashboard/admissions")}
      />

      <AlertWidget
        title="Campus Alerts"
        alerts={metrics.alerts}
        onViewAll={() => navigate("/dashboard/events")}
      />

      <div className="lg:col-span-2">
        <MetricChart
          title="Financial Forecast"
          subtitle="Projected Fee Collection"
          data={financialForecast}
          type="area"
          onViewMore={() => navigate("/dashboard/accounting")}
        />
      </div>

      <ActivityList
        title="Recent Updates"
        activities={metrics.activities.slice(0, 4)}
        viewAllHref="/dashboard/students"
      />

      <div className="lg:col-span-2">
        <ProfileInsights
          title="School Health Overview"
          completionPercent={94}
          insights={[
            { id: 1, label: "Student profiles", value: "98% complete", type: "info" },
            { id: 2, label: "Teacher certifications", value: "95% up to date", type: "info" },
            { id: 3, label: "5 students with incomplete records", type: "warning", actionLabel: "View" },
          ]}
          onViewProfile={() => navigate("/dashboard/settings")}
        />
      </div>

      <TaskList
        title="Pending Approvals"
        tasks={metrics.tasks.slice(0, 4).map(t => ({
          ...t,
          status: t.status as "pending" | "in_progress" | "completed" | "overdue",
          priority: t.priority as "low" | "medium" | "high" | undefined,
        }))}
        onViewAll={() => navigate("/dashboard/tasks")}
      />

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/reports")} />
      </div>
    </div>
  );
};
