import { Mail, ArrowUpRight, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useUnreadMessages } from "@/hooks/useRealtimeUpdates";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";

interface MessagesWidgetProps {
  onViewAll?: () => void;
}

export const MessagesWidget = ({ onViewAll }: MessagesWidgetProps) => {
  const navigate = useNavigate();
  const { unreadCount, recentMessages, loading } = useUnreadMessages();

  const handleViewAll = () => {
    if (onViewAll) {
      onViewAll();
    } else {
      navigate("/dashboard/notification-logs");
    }
  };

  if (loading) {
    return (
      <Card className="border-border h-full">
        <CardHeader className="flex flex-row items-center justify-between">
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <Mail className="w-5 h-5" />
          Messages
          {unreadCount > 0 && (
            <Badge variant="destructive" className="ml-2">
              {unreadCount}
            </Badge>
          )}
        </CardTitle>
        <Button variant="ghost" size="sm" className="text-primary" onClick={handleViewAll}>
          View All
          <ArrowUpRight className="w-4 h-4 ml-1" />
        </Button>
      </CardHeader>
      <CardContent>
        {recentMessages.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground">
            <Mail className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No unread messages</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recentMessages.slice(0, 4).map((message) => (
              <div
                key={message.id}
                className="flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                onClick={handleViewAll}
              >
                <Avatar className="w-8 h-8">
                  <AvatarFallback className="text-xs bg-primary/10 text-primary">
                    {message.first_name?.[0]}{message.last_name?.[0]}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {message.first_name} {message.last_name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {message.message}
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3" />
                    {new Date(message.created_at).toLocaleTimeString([], { 
                      hour: '2-digit', 
                      minute: '2-digit' 
                    })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
