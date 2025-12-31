import { Server, HardDrive, Wifi, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface SystemHealthWidgetProps {
  uptime?: string;
  activeSessions?: number;
  apiCalls?: number;
  cpuUsage?: number;
  memoryUsage?: number;
  lastBackup?: string;
}

export const SystemHealthWidget = ({
  uptime = "99.9%",
  activeSessions = 45,
  apiCalls = 1200,
  cpuUsage = 35,
  memoryUsage = 62,
  lastBackup = "2 hours ago",
}: SystemHealthWidgetProps) => {
  return (
    <Card className="border-border h-full">
      <CardHeader className="pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Server className="w-5 h-5" />
          System Health
          <Badge variant="outline" className="ml-2 text-xs bg-success/10 text-success border-success/20">
            ONLINE
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="text-center p-2 rounded-lg bg-muted/50">
            <p className="text-2xl font-bold text-primary">{uptime}</p>
            <p className="text-xs text-muted-foreground">Uptime</p>
          </div>
          <div className="text-center p-2 rounded-lg bg-muted/50">
            <p className="text-2xl font-bold text-primary">{activeSessions}</p>
            <p className="text-xs text-muted-foreground">Sessions</p>
          </div>
          <div className="text-center p-2 rounded-lg bg-muted/50">
            <p className="text-2xl font-bold text-primary">{apiCalls.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">API Calls</p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-muted-foreground">CPU Usage</span>
              <span className="font-medium">{cpuUsage}%</span>
            </div>
            <Progress value={cpuUsage} className="h-2" />
          </div>
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-muted-foreground">Memory</span>
              <span className="font-medium">{memoryUsage}%</span>
            </div>
            <Progress value={memoryUsage} className="h-2" />
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm text-muted-foreground pt-2 border-t">
          <HardDrive className="w-4 h-4" />
          <span>Last backup: {lastBackup}</span>
        </div>
      </CardContent>
    </Card>
  );
};
