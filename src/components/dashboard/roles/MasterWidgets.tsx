import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { TaskList } from "../widgets/TaskList";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity, QuickStatsWidget } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";
import { Building2, Users, TrendingUp, CreditCard } from "lucide-react";

export const MasterWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("master");

  if (loading || !metrics) {
    return <DashboardSkeleton />;
  }

  const revenueData = [
    { name: "School A", value: 5200000 },
    { name: "School B", value: 4800000 },
    { name: "School C", value: 6100000 },
    { name: "School D", value: 4200000 },
    { name: "School E", value: 3800000 },
  ];

  const revenueTrends = [
    { name: "Jul", value: 4200000 },
    { name: "Aug", value: 4800000 },
    { name: "Sep", value: 5100000 },
    { name: "Oct", value: 5500000 },
    { name: "Nov", value: 5800000 },
    { name: "Dec", value: 6200000 },
  ];

  const enrollmentTrends = metrics.chartData.attendance || [
    { name: "Jan", value: 120 },
    { name: "Feb", value: 145 },
    { name: "Mar", value: 98 },
    { name: "Apr", value: 180 },
    { name: "May", value: 165 },
    { name: "Jun", value: 200 },
  ];

  const masterActivity = metrics.activities.length > 0 ? metrics.activities : [
    { id: 1, message: "Cross-school report generated", time: "2 hours ago", type: "report" },
  ];

  const topSchools = [
    { id: 1, title: "School C - 96.5% attendance", due: "Top 1", status: "completed" as const },
    { id: 2, title: "School A - 94.2% fee collection", due: "Top 2", status: "completed" as const },
    { id: 3, title: "School B - 88% grade average", due: "Top 3", status: "completed" as const },
  ];

  const globalStats = [
    { id: 1, label: "Total Schools", value: "5", icon: Building2, change: 0 },
    { id: 2, label: "Total Students", value: "15,420", icon: Users, change: 8 },
    { id: 3, label: "Revenue (YTD)", value: "R28.5M", icon: CreditCard, change: 12 },
    { id: 4, label: "Growth Rate", value: "15%", icon: TrendingUp, change: 5 },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <QuickStatsWidget stats={globalStats} title="Global Overview" icon={Building2} />

      <div className="lg:col-span-2">
        <MetricChart
          title="Cross-School Revenue"
          subtitle="Total Revenue: R28.5M"
          data={revenueData}
          type="bar"
          onViewMore={() => navigate("/dashboard/reports")}
        />
      </div>

      <MetricChart
        title="Revenue Trends"
        subtitle="Monthly growth"
        data={revenueTrends}
        type="line"
        onViewMore={() => navigate("/dashboard/accounting")}
      />

      <MetricChart
        title="Enrollment Trends"
        subtitle="New students per month"
        data={enrollmentTrends}
        type="area"
        onViewMore={() => navigate("/dashboard/admissions")}
      />

      <AlertWidget
        title="Cross-School Alerts"
        alerts={metrics.alerts}
        onViewAll={() => navigate("/dashboard/schools")}
      />

      <TaskList
        title="Top Performing Schools"
        tasks={topSchools}
        onViewAll={() => navigate("/dashboard/schools")}
      />

      <ActivityList
        title="Master Activity Log"
        activities={masterActivity}
        viewAllHref="/dashboard/reports"
      />

      <div className="lg:col-span-2">
        <ProfileInsights
          title="Profile Completion Rates"
          completionPercent={92}
          insights={[
            { id: 1, label: "School A - 98% complete", type: "info" },
            { id: 2, label: "School B - 95% complete", type: "info" },
            { id: 3, label: "School C - 88% complete", type: "warning", actionLabel: "View" },
          ]}
          onViewProfile={() => navigate("/dashboard/schools")}
        />
      </div>

      <MetricChart
        title="Student Distribution"
        subtitle="By school type"
        data={metrics.chartData.distribution || [
          { name: "Urban", value: 8500 },
          { name: "Suburban", value: 4200 },
          { name: "Rural", value: 2720 },
        ]}
        type="pie"
        onViewMore={() => navigate("/dashboard/analytics")}
      />

      <MessagesWidget onViewAll={() => navigate("/dashboard/notification-logs")} />

      <div className="lg:col-span-2">
        <RealtimeActivity limit={8} onViewAll={() => navigate("/dashboard/reports")} />
      </div>
    </div>
  );
};
