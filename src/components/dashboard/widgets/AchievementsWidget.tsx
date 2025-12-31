import { Trophy, Star, Award, Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Achievement {
  id: number;
  title: string;
  description: string;
  icon: "trophy" | "star" | "award" | "target";
  earned: boolean;
  date?: string;
}

interface AchievementsWidgetProps {
  achievements?: Achievement[];
  title?: string;
}

export const AchievementsWidget = ({
  achievements = [
    { id: 1, title: "Perfect Attendance", description: "No absences this term", icon: "trophy", earned: true, date: "Nov 2024" },
    { id: 2, title: "Top Performer", description: "Top 10% in class", icon: "star", earned: true, date: "Oct 2024" },
    { id: 3, title: "Assignment Streak", description: "10 on-time submissions", icon: "target", earned: false },
    { id: 4, title: "Honor Roll", description: "Average above 85%", icon: "award", earned: false },
  ],
  title = "My Achievements",
}: AchievementsWidgetProps) => {
  const getIcon = (icon: string) => {
    switch (icon) {
      case "trophy": return <Trophy className="w-5 h-5" />;
      case "star": return <Star className="w-5 h-5" />;
      case "award": return <Award className="w-5 h-5" />;
      default: return <Target className="w-5 h-5" />;
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Trophy className="w-5 h-5 text-yellow-500" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3">
          {achievements.map((achievement) => (
            <div
              key={achievement.id}
              className={`p-3 rounded-lg border text-center transition-all ${
                achievement.earned
                  ? "bg-primary/5 border-primary/20"
                  : "bg-muted/30 border-muted opacity-60"
              }`}
            >
              <div className={`mx-auto mb-2 ${achievement.earned ? "text-primary" : "text-muted-foreground"}`}>
                {getIcon(achievement.icon)}
              </div>
              <h4 className="text-xs font-medium truncate">{achievement.title}</h4>
              {achievement.earned ? (
                <Badge variant="outline" className="text-xs mt-1 bg-success/10 text-success border-success/20">
                  Earned
                </Badge>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">In Progress</p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
