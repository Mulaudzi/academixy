import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";

interface StatItem {
  id: number;
  label: string;
  value: string | number;
  change?: number;
  icon?: LucideIcon;
}

interface QuickStatsWidgetProps {
  stats: StatItem[];
  title?: string;
  icon?: LucideIcon;
}

export const QuickStatsWidget = ({
  stats,
  title = "Quick Stats",
  icon: Icon,
}: QuickStatsWidgetProps) => {
  const getTrendIcon = (change?: number) => {
    if (!change) return <Minus className="w-3 h-3 text-muted-foreground" />;
    if (change > 0) return <TrendingUp className="w-3 h-3 text-success" />;
    return <TrendingDown className="w-3 h-3 text-destructive" />;
  };

  const getTrendColor = (change?: number) => {
    if (!change) return "text-muted-foreground";
    if (change > 0) return "text-success";
    return "text-destructive";
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          {Icon && <Icon className="w-5 h-5" />}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4">
          {stats.map((stat) => (
            <div key={stat.id} className="space-y-1">
              <div className="flex items-center gap-2">
                {stat.icon && <stat.icon className="w-4 h-4 text-muted-foreground" />}
                <p className="text-xs text-muted-foreground truncate">{stat.label}</p>
              </div>
              <div className="flex items-center gap-2">
                <p className="text-xl font-bold">{stat.value}</p>
                {stat.change !== undefined && (
                  <div className={`flex items-center gap-1 text-xs ${getTrendColor(stat.change)}`}>
                    {getTrendIcon(stat.change)}
                    <span>{Math.abs(stat.change)}%</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
