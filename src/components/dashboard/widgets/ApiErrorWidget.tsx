import { AlertTriangle, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ApiError {
  id: number;
  code: number;
  endpoint: string;
  message: string;
  time: string;
}

interface ApiErrorWidgetProps {
  errors?: ApiError[];
  onRefresh?: () => void;
  onViewAll?: () => void;
}

export const ApiErrorWidget = ({
  errors = [
    { id: 1, code: 500, endpoint: "/api/students", message: "Database timeout", time: "5m ago" },
    { id: 2, code: 401, endpoint: "/api/auth/verify", message: "Token expired", time: "12m ago" },
    { id: 3, code: 404, endpoint: "/api/grades/123", message: "Not found", time: "1h ago" },
  ],
  onRefresh,
  onViewAll,
}: ApiErrorWidgetProps) => {
  const getErrorColor = (code: number) => {
    if (code >= 500) return "destructive";
    if (code >= 400) return "secondary";
    return "outline";
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-destructive" />
          API Errors
          {errors.length > 0 && (
            <Badge variant="destructive" className="ml-2">
              {errors.length}
            </Badge>
          )}
        </CardTitle>
        <Button variant="ghost" size="icon" onClick={onRefresh} className="h-8 w-8">
          <RefreshCw className="w-4 h-4" />
        </Button>
      </CardHeader>
      <CardContent>
        {errors.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground">
            <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No recent errors</p>
          </div>
        ) : (
          <ScrollArea className="h-[180px]">
            <div className="space-y-2">
              {errors.map((error) => (
                <div
                  key={error.id}
                  className="p-2 rounded-lg border border-border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Badge variant={getErrorColor(error.code)} className="text-xs">
                      {error.code}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{error.time}</span>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground truncate">{error.endpoint}</p>
                  <p className="text-sm truncate">{error.message}</p>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
};
