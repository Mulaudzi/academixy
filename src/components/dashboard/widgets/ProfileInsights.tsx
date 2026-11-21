import { User, ArrowUpRight, CheckCircle, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useDashboardDialogContext } from "@/contexts/DashboardDialogContext";

interface Insight {
  id: string | number;
  label: string;
  value?: string;
  type: "info" | "warning" | "action" | "success";
  actionLabel?: string;
  onAction?: () => void;
}

interface ProfileInsightsProps {
  title: string;
  completionPercent?: number;
  insights: Insight[];
  onViewProfile?: () => void;
}

export const ProfileInsights = ({
  title,
  completionPercent,
  insights,
  onViewProfile,
}: ProfileInsightsProps) => {
  const { openComingSoon } = useDashboardDialogContext();

  const handleInsightAction = (insight: Insight) => {
    if (insight.onAction) {
      insight.onAction();
    } else if (insight.actionLabel) {
      openComingSoon(insight.actionLabel, `The "${insight.actionLabel}" feature for "${insight.label}" is being prepared.`);
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <User className="w-5 h-5" />
          {title}
        </CardTitle>
        {onViewProfile && (
          <Button variant="ghost" size="sm" className="text-primary" onClick={onViewProfile}>
            View Profile
            <ArrowUpRight className="w-4 h-4 ml-1" />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {completionPercent !== undefined && (
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Profile Completion</span>
              <span className="text-sm font-medium">{completionPercent}%</span>
            </div>
            <Progress value={completionPercent} className="h-2" />
          </div>
        )}
        <div className="space-y-3">
          {insights.map((insight) => (
            <div
              key={insight.id}
              className={`flex items-start gap-3 p-3 rounded-lg ${
                insight.type === "warning"
                  ? "bg-warning/10 border border-warning/20"
                  : insight.type === "action"
                  ? "bg-primary/5 border border-primary/20"
                  : "bg-muted/50"
              }`}
            >
              {insight.type === "warning" ? (
                <AlertCircle className="w-4 h-4 text-warning mt-0.5 flex-shrink-0" />
              ) : insight.type === "action" ? (
                <ArrowUpRight className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
              ) : (
                <CheckCircle className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{insight.label}</p>
                {insight.value && (
                  <p className="text-xs text-muted-foreground mt-1">{insight.value}</p>
                )}
                {insight.actionLabel && (
                  <Badge 
                    variant="outline" 
                    className="mt-2 cursor-pointer hover:bg-background/50"
                    onClick={() => handleInsightAction(insight)}
                  >
                    {insight.actionLabel}
                  </Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
