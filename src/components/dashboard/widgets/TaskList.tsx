import { Clock, ArrowUpRight, CheckCircle, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Task {
  id: string | number;
  title: string;
  due: string;
  status: "pending" | "in_progress" | "completed" | "overdue";
  assignee?: string;
  priority?: "low" | "medium" | "high";
}

interface TaskListProps {
  title: string;
  tasks: Task[];
  onViewAll?: () => void;
  showAssignee?: boolean;
}

const statusColors = {
  pending: "bg-muted text-muted-foreground",
  in_progress: "bg-primary/10 text-primary",
  completed: "bg-success/10 text-success",
  overdue: "bg-destructive/10 text-destructive",
};

const statusLabels = {
  pending: "Pending",
  in_progress: "In Progress",
  completed: "Completed",
  overdue: "Overdue",
};

const priorityColors = {
  low: "border-muted",
  medium: "border-warning/50",
  high: "border-destructive/50",
};

export const TaskList = ({ title, tasks, onViewAll, showAssignee = false }: TaskListProps) => {
  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="font-display text-lg">{title}</CardTitle>
        {onViewAll && (
          <Button variant="ghost" size="sm" className="text-primary" onClick={onViewAll}>
            View All
            <ArrowUpRight className="w-4 h-4 ml-1" />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No tasks</p>
          ) : (
            tasks.map((task) => (
              <div
                key={task.id}
                className={`flex items-center justify-between p-3 rounded-lg border ${
                  task.priority ? priorityColors[task.priority] : "border-border"
                } hover:bg-muted/50 transition-colors`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  {task.status === "completed" ? (
                    <CheckCircle className="w-4 h-4 text-success flex-shrink-0" />
                  ) : task.status === "overdue" ? (
                    <AlertCircle className="w-4 h-4 text-destructive flex-shrink-0" />
                  ) : (
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      task.status === "in_progress" ? "bg-primary" : "bg-muted-foreground"
                    }`} />
                  )}
                  <div className="min-w-0">
                    <span className="font-medium text-sm block truncate">{task.title}</span>
                    {showAssignee && task.assignee && (
                      <span className="text-xs text-muted-foreground">{task.assignee}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {task.due}
                  </span>
                  <Badge variant="outline" className={statusColors[task.status]}>
                    {statusLabels[task.status]}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
};
