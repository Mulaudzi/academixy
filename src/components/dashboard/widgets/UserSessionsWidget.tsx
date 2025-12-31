import { Users, UserCheck, Clock, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";

interface Session {
  id: number;
  user: string;
  role: string;
  device: string;
  ip: string;
  lastActive: string;
  status: "active" | "idle" | "offline";
}

interface UserSessionsWidgetProps {
  sessions?: Session[];
  totalActive?: number;
  onViewAll?: () => void;
}

export const UserSessionsWidget = ({
  sessions = [
    { id: 1, user: "John Admin", role: "admin", device: "Chrome/Windows", ip: "192.168.1.1", lastActive: "Now", status: "active" },
    { id: 2, user: "Sarah Teacher", role: "teacher", device: "Safari/Mac", ip: "192.168.1.15", lastActive: "5m ago", status: "active" },
    { id: 3, user: "Mike Student", role: "student", device: "Mobile/iOS", ip: "192.168.1.42", lastActive: "15m ago", status: "idle" },
    { id: 4, user: "Lisa Parent", role: "parent", device: "Chrome/Android", ip: "192.168.1.88", lastActive: "1h ago", status: "offline" },
  ],
  totalActive = 45,
  onViewAll,
}: UserSessionsWidgetProps) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-success";
      case "idle": return "bg-yellow-500";
      default: return "bg-muted";
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Users className="w-5 h-5" />
          Active Sessions
          <Badge variant="outline" className="ml-2 bg-success/10 text-success">
            {totalActive} online
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[180px]">
          <div className="space-y-2">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between p-2 rounded-lg border border-border hover:bg-muted/50"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${getStatusColor(session.status)}`} />
                  <div>
                    <p className="text-sm font-medium">{session.user}</p>
                    <p className="text-xs text-muted-foreground">{session.device}</p>
                  </div>
                </div>
                <div className="text-right">
                  <Badge variant="outline" className="text-xs capitalize">
                    {session.role}
                  </Badge>
                  <p className="text-xs text-muted-foreground mt-1">{session.lastActive}</p>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
