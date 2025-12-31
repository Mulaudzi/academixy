import { Users, GraduationCap, BookOpen, ClipboardCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Child {
  id: number;
  name: string;
  grade: string;
  avgScore: number;
  attendance: number;
  assignmentsComplete: number;
  totalAssignments: number;
}

interface ChildOverviewWidgetProps {
  children?: Child[];
  onViewChild?: (childId: number) => void;
}

export const ChildOverviewWidget = ({
  children = [
    { id: 1, name: "John Smith", grade: "Grade 10", avgScore: 82, attendance: 96, assignmentsComplete: 8, totalAssignments: 10 },
    { id: 2, name: "Emma Smith", grade: "Grade 8", avgScore: 88, attendance: 98, assignmentsComplete: 12, totalAssignments: 12 },
  ],
  onViewChild,
}: ChildOverviewWidgetProps) => {
  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-success";
    if (score >= 60) return "text-yellow-500";
    return "text-destructive";
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Users className="w-5 h-5" />
          My Children Overview
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[220px]">
          <div className="space-y-4">
            {children.map((child) => (
              <div
                key={child.id}
                className="p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors cursor-pointer"
                onClick={() => onViewChild?.(child.id)}
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="font-medium">{child.name}</h4>
                    <p className="text-xs text-muted-foreground">{child.grade}</p>
                  </div>
                  <div className={`text-2xl font-bold ${getScoreColor(child.avgScore)}`}>
                    {child.avgScore}%
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded bg-muted/50">
                    <GraduationCap className="w-4 h-4 mx-auto mb-1 text-muted-foreground" />
                    <p className="text-xs font-medium">{child.avgScore}%</p>
                    <p className="text-xs text-muted-foreground">Avg Grade</p>
                  </div>
                  <div className="p-2 rounded bg-muted/50">
                    <ClipboardCheck className="w-4 h-4 mx-auto mb-1 text-muted-foreground" />
                    <p className="text-xs font-medium">{child.attendance}%</p>
                    <p className="text-xs text-muted-foreground">Attendance</p>
                  </div>
                  <div className="p-2 rounded bg-muted/50">
                    <BookOpen className="w-4 h-4 mx-auto mb-1 text-muted-foreground" />
                    <p className="text-xs font-medium">{child.assignmentsComplete}/{child.totalAssignments}</p>
                    <p className="text-xs text-muted-foreground">Tasks</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
