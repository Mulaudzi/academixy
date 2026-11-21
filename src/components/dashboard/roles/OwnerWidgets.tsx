import { useNavigate } from "react-router-dom";
import { useDashboard } from "@/hooks/useDashboard";
import { ActivityList } from "../widgets/ActivityList";
import { MetricChart } from "../widgets/MetricChart";
import { AlertWidget } from "../widgets/AlertWidget";
import { ProfileInsights } from "../widgets/ProfileInsights";
import { MessagesWidget, RealtimeActivity } from "../widgets";
import { DashboardSkeleton } from "./DeveloperWidgets";
import { Building2, Users, TrendingUp, CreditCard, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const OwnerWidgets = () => {
  const navigate = useNavigate();
  const { metrics, loading } = useDashboard("owner");

  console.log('OwnerWidgets - loading:', loading, 'metrics:', metrics);

  // Show skeleton while loading
  if (loading) {
    return <DashboardSkeleton />;
  }

  // Fallback if no metrics
  if (!metrics) {
    console.warn('No metrics returned from useDashboard');
    return (
      <div className="space-y-6">
        <div className="text-sm text-muted-foreground p-4 bg-muted rounded">
          Dashboard data is loading. Please wait...
        </div>
      </div>
    );
  }

  try {

  const schoolGroupsData = [
    { name: "Primary Group", schools: 5, students: 1247, revenue: 6200000 },
    { name: "Secondary Group", schools: 3, students: 892, revenue: 4100000 },
    { name: "International Group", schools: 2, students: 456, revenue: 3800000 },
  ];

  const subscriptionData = [
    { name: "Premium Plans", value: 8 },
    { name: "Standard Plans", value: 12 },
    { name: "Basic Plans", value: 5 },
    { name: "Trial Plans", value: 3 },
  ];

  const platformRevenueData = [
    { name: "Jan", value: 4200000 },
    { name: "Feb", value: 4800000 },
    { name: "Mar", value: 5100000 },
    { name: "Apr", value: 5500000 },
    { name: "May", value: 5800000 },
    { name: "Jun", value: 6200000 },
  ];

  const allStudentsData = [
    { name: "Active", value: 3450 },
    { name: "Inactive", value: 145 },
    { name: "Suspended", value: 23 },
  ];

  return (
    <div className="space-y-6">
      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              School Groups
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{schoolGroupsData.length}</div>
            <p className="text-xs text-muted-foreground mt-1">+2 this quarter</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              Total Students
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">3,618</div>
            <p className="text-xs text-muted-foreground mt-1">+185 this month</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              Total Parents
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">2,840</div>
            <p className="text-xs text-muted-foreground mt-1">+92 this month</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              Active Subscriptions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">28</div>
            <p className="text-xs text-muted-foreground mt-1">+3 this month</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Platform Revenue */}
        <div className="lg:col-span-2">
          <MetricChart
            title="Platform Revenue Trend"
            data={platformRevenueData}
            type="bar"
          />
        </div>

        {/* Subscription Distribution */}
        <MetricChart
          title="Subscription Plans"
          data={subscriptionData}
          type="line"
        />
      </div>

      {/* School Groups Overview */}
      <Card>
        <CardHeader>
          <CardTitle>School Groups Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {schoolGroupsData.map((group, index) => (
              <div
                key={index}
                className="bg-muted/30 rounded-lg p-4 border border-border"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">{group.name}</h3>
                    <p className="text-xs text-muted-foreground mt-1">{group.schools} schools</p>
                  </div>
                  <Building2 className="w-4 h-4 text-primary flex-shrink-0" />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Students:</span>
                    <span className="font-medium">{group.students.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Revenue:</span>
                    <span className="font-medium">R{(group.revenue / 1000000).toFixed(1)}M</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* All Students Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <MetricChart
            title="All Students Status"
            data={allStudentsData}
            type="bar"
          />
        </div>

        <ProfileInsights
          title="Platform Health"
          completionPercent={92}
          insights={[
            { id: 1, label: "System uptime", value: "99.9%", type: "success" },
            { id: 2, label: "API response time", value: "45ms avg", type: "info" },
            { id: 3, label: "Database health", value: "Excellent", type: "success" },
            { id: 4, label: "Pending upgrades", value: "2 required", type: "warning", actionLabel: "Review" },
          ]}
          onViewProfile={() => {}}
        />
      </div>

      {/* Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <ActivityList
            title="Platform Activities"
            activities={Array.isArray(metrics?.activities) ? metrics.activities.slice(0, 5) : []}
            viewAllHref="#"
          />
        </div>

        <MessagesWidget onViewAll={() => {}} />
      </div>

      {/* Real-time Activity */}
      <RealtimeActivity limit={8} onViewAll={() => {}} />

      {/* Alerts */}
      {Array.isArray(metrics?.alerts) && metrics.alerts.length > 0 && (
        <AlertWidget title="Alerts" alerts={metrics.alerts} />
      )}
    </div>
    );
  } catch (err) {
    console.error('Error rendering OwnerWidgets:', err);
    return (
      <div className="p-6 text-center text-destructive">
        <p>Error loading dashboard. Please refresh the page.</p>
        <p className="text-xs mt-2">{err instanceof Error ? err.message : 'Unknown error'}</p>
      </div>
    );
  }
};
