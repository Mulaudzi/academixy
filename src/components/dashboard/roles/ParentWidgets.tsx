import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity, PaymentDueWidget, ChildOverviewWidget } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";

export const ParentWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("parent");

  if (loading || !metrics) {
    return <DashboardSkeleton />;
  }

  const feeHistory = metrics.chartData.fees || [
    { name: "Jul", value: 15000 },
    { name: "Aug", value: 15000 },
    { name: "Sep", value: 15000 },
    { name: "Oct", value: 15000 },
    { name: "Nov", value: 12500 },
    { name: "Dec", value: 0 },
  ];

  const childrenGrades = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "No recent grades", time: "—", type: "info" },
  ];

  const teacherComms = metrics.activities.slice(0, 4);

  const attendanceAlerts = metrics.alerts.length > 0 ? metrics.alerts : [
    { id: 1, message: "All children have good attendance", type: "success" as const },
  ];

  const upcomingEvents = metrics.tasks.map(t => ({
    ...t,
    status: t.status as "pending" | "in_progress" | "completed" | "overdue",
    priority: t.priority as "low" | "medium" | "high" | undefined,
  }));

  const childrenData = [
    { id: 1, name: "John Smith", grade: "Grade 10", avgScore: 82, attendance: 96, assignmentsComplete: 8, totalAssignments: 10 },
    { id: 2, name: "Emma Smith", grade: "Grade 8", avgScore: 88, attendance: 98, assignmentsComplete: 12, totalAssignments: 12 },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <ChildOverviewWidget 
          children={childrenData} 
          onViewChild={(id) => navigate(`/dashboard/grades`)} 
        />
      </div>

      <PaymentDueWidget 
        totalDue={17500}
        totalPaid={45000}
        onPayNow={() => navigate("/dashboard/payments")}
        onViewAll={() => navigate("/dashboard/invoices")}
      />

      <div className="lg:col-span-2">
        <ActivityList
          title="Children's Recent Grades"
          activities={childrenGrades}
          viewAllHref="/dashboard/grades"
        />
      </div>

      <AlertWidget
        title="Attendance Alerts"
        alerts={attendanceAlerts}
        onViewAll={() => navigate("/dashboard/attendance")}
      />

      <ProfileInsights
        title="Family Profile"
        completionPercent={92}
        insights={[
          { id: 1, label: "John's health record updated", type: "info" },
          { id: 2, label: "Emma needs consent form signed", type: "warning", actionLabel: "Sign Now" },
          { id: 3, label: "Emergency contacts verified", type: "info" },
        ]}
        onViewProfile={() => navigate("/dashboard/parent-profile")}
      />

      <TaskList
        title="Upcoming School Events"
        tasks={upcomingEvents}
        onViewAll={() => navigate("/dashboard/events")}
      />

      <MetricChart
        title="Fee Payment History"
        subtitle="Outstanding: R2,500 | Due: Dec 15"
        data={feeHistory}
        type="bar"
        onViewMore={() => navigate("/dashboard/invoices")}
      />

      <div className="lg:col-span-2">
        <ActivityList
          title="Messages from Teachers"
          activities={teacherComms}
          viewAllHref="/dashboard/notification-logs"
        />
      </div>

      <MetricChart
        title="Children's Performance"
        subtitle="Current term averages"
        data={metrics.chartData.performance || [
          { name: "John", value: 82 },
          { name: "Emma", value: 88 },
        ]}
        type="bar"
        onViewMore={() => navigate("/dashboard/grades")}
      />

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/events")} />
      </div>
    </div>
  );
};
