import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, CheckCircle, Info, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface Alert {
  id: string | number;
  message: string;
  type: "warning" | "error" | "info" | "success";
  action?: string;
  route?: string;
  onAction?: () => void;
}

interface AlertWidgetProps {
  title: string;
  alerts: Alert[];
  onViewAll?: () => void;
}

const alertIcons = {
  warning: AlertTriangle,
  error: AlertTriangle,
  info: Info,
  success: CheckCircle,
};

const alertColors = {
  warning: "bg-warning/10 text-warning border-warning/20",
  error: "bg-destructive/10 text-destructive border-destructive/20",
  info: "bg-primary/10 text-primary border-primary/20",
  success: "bg-success/10 text-success border-success/20",
};

// Define action routes based on alert action text
const getActionRoute = (action: string): string | null => {
  const actionRoutes: Record<string, string> = {
    "View Details": "/dashboard/reports",
    "View Students": "/dashboard/students",
    "View Attendance": "/dashboard/attendance",
    "View Invoices": "/dashboard/invoices",
    "View Payments": "/dashboard/payments",
    "View Events": "/dashboard/events",
    "View Teachers": "/dashboard/teachers",
    "View Classes": "/dashboard/classes",
    "View Exams": "/dashboard/exams",
    "View Grades": "/dashboard/grades",
    "View Health": "/dashboard/health",
    "View Discipline": "/dashboard/discipline",
    "View Library": "/dashboard/library",
    "View Transport": "/dashboard/transport",
    "Review": "/dashboard/admissions",
    "Review Applications": "/dashboard/admissions",
    "Take Action": "/dashboard/discipline",
    "Resolve": "/dashboard/discipline",
    "Check Now": "/dashboard/attendance",
    "Send Reminder": "/dashboard/bulk-messaging",
    "Contact Parent": "/dashboard/parents",
    "Schedule Meeting": "/dashboard/events",
    "Process Payment": "/dashboard/payments",
    "View Report": "/dashboard/reports",
    "View Profile": "/dashboard/students",
    "View Settings": "/dashboard/settings",
  };
  
  return actionRoutes[action] || null;
};

export const AlertWidget = ({ title, alerts, onViewAll }: AlertWidgetProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleAlertAction = (alert: Alert) => {
    // If custom onAction provided, use it
    if (alert.onAction) {
      alert.onAction();
      return;
    }

    // If explicit route provided, navigate to it
    if (alert.route) {
      navigate(alert.route);
      return;
    }

    // Try to find a route based on action text
    if (alert.action) {
      const route = getActionRoute(alert.action);
      if (route) {
        navigate(route);
        toast({
          title: "Navigating",
          description: `Opening ${alert.action.toLowerCase()}...`,
        });
      } else {
        // For actions without routes, show a helpful message
        toast({
          title: alert.action,
          description: `Taking action: ${alert.message}`,
        });
      }
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Bell className="w-5 h-5" />
          {title}
        </CardTitle>
        {onViewAll && (
          <Button variant="ghost" size="sm" className="text-primary" onClick={onViewAll}>
            View All
            <ArrowUpRight className="w-4 h-4 ml-1" />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No alerts</p>
          ) : (
            alerts.map((alert) => {
              const Icon = alertIcons[alert.type];
              return (
                <div
                  key={alert.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border ${alertColors[alert.type]}`}
                >
                  <Icon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{alert.message}</p>
                    {alert.action && (
                      <Badge 
                        variant="outline" 
                        className="mt-2 cursor-pointer hover:bg-background/50 transition-colors"
                        onClick={() => handleAlertAction(alert)}
                      >
                        {alert.action}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
};
