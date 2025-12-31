import { Calendar, Clock, MapPin } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ScheduleItem {
  id: number;
  subject: string;
  time: string;
  room: string;
  teacher?: string;
  type: "class" | "exam" | "event" | "meeting";
}

interface ScheduleWidgetProps {
  items?: ScheduleItem[];
  title?: string;
  onViewAll?: () => void;
}

export const ScheduleWidget = ({
  items = [
    { id: 1, subject: "Mathematics", time: "08:00 - 09:30", room: "Room 101", type: "class" },
    { id: 2, subject: "Physics", time: "10:00 - 11:30", room: "Lab 3", type: "class" },
    { id: 3, subject: "English", time: "12:00 - 13:00", room: "Room 205", type: "class" },
    { id: 4, subject: "Staff Meeting", time: "14:00 - 15:00", room: "Conference A", type: "meeting" },
  ],
  title = "Today's Schedule",
  onViewAll,
}: ScheduleWidgetProps) => {
  const getTypeColor = (type: string) => {
    switch (type) {
      case "exam": return "destructive";
      case "event": return "secondary";
      case "meeting": return "outline";
      default: return "default";
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Calendar className="w-5 h-5" />
          {title}
        </CardTitle>
        {onViewAll && (
          <Button variant="ghost" size="sm" onClick={onViewAll}>
            View All
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[200px]">
          <div className="space-y-3">
            {items.map((item, index) => (
              <div
                key={item.id}
                className={`p-3 rounded-lg border-l-4 ${
                  index === 0 ? "border-l-primary bg-primary/5" : "border-l-muted bg-muted/30"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h4 className="font-medium text-sm">{item.subject}</h4>
                  <Badge variant={getTypeColor(item.type)} className="text-xs capitalize">
                    {item.type}
                  </Badge>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {item.time}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {item.room}
                  </span>
                </div>
                {item.teacher && (
                  <p className="text-xs text-muted-foreground mt-1">Teacher: {item.teacher}</p>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
