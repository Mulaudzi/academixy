import { Clock, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

interface Activity {
  id: number | string;
  message: string;
  time: string;
  type?: string;
}

interface ActivityListProps {
  title: string;
  activities: Activity[];
  viewAllHref?: string;
}

export const ActivityList = ({ title, activities, viewAllHref }: ActivityListProps) => {
  const navigate = useNavigate();
  
  const handleViewAll = () => {
    if (viewAllHref && viewAllHref !== "#") navigate(viewAllHref);
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="font-display text-lg">{title}</CardTitle>
        {viewAllHref && viewAllHref !== "#" && (
          <Button variant="ghost" size="sm" className="text-primary" onClick={handleViewAll}>
            View All
            <ArrowUpRight className="w-4 h-4 ml-1" />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {activities.map((activity) => (
            <div
              key={activity.id}
              className="flex items-start gap-4 p-3 rounded-lg hover:bg-muted/50 transition-colors"
            >
              <div className="w-2 h-2 rounded-full bg-accent mt-2 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-foreground font-body">{activity.message}</p>
                <p className="text-xs text-muted-foreground font-body flex items-center gap-1 mt-1">
                  <Clock className="w-3 h-3" />
                  {activity.time}
                </p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
