import { useAuth } from '@/contexts/AuthContext';
import { Link } from "react-router-dom";
import { useRequestLease } from "@/hooks/useRequestLease";
import { canAct } from '@/config/navigationAccess';
import { useState, useEffect, useCallback } from "react";
import { Bell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import api from "@/lib/api";

interface Notification {
  id: number;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "error";
  read: boolean;
  created_at: string;
}

export function NotificationDropdown({onChat, inbox}: {onChat?: () => void; inbox?: boolean}) {
  const { user, currentSchoolId } = useAuth();
  const scope = JSON.stringify([user?.id,currentSchoolId,user?.role,api.getToken()]);
  return user && <ScopedNotificationDropdown key={scope} scope={scope} inbox={inbox} onChat={onChat} />;
}

function ScopedNotificationDropdown({ scope, inbox, onChat }: { scope: string; inbox?: boolean; onChat?: () => void }) {
  const { user } = useAuth();
  const begin = useRequestLease(scope);
  const canWrite = canAct(user, 'notifications:write');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState(false);

  const [chatUnread,setChatUnread]=useState(0);
  const includeChat=!!onChat;
  const fetchNotifications = useCallback(async (initial = false) => {
    const lease = begin('list');
    if (initial) setIsLoading(true);
    setError(false);
    try {
      const response = user?.role==='student'
        ? await api.post<Notification[]>('/notifications/sync',{}, {signal:lease.signal})
        : await api.get<Notification[]>('/notifications', { signal: lease.signal });
      if (lease.current()) setNotifications(Array.isArray(response.data) ? response.data : []);
      if (includeChat) {
        const threads=await api.get<{unread_count:number}[]>('/chat/threads',{signal:lease.signal}).catch(():null=>null);
        if (lease.current() && threads) setChatUnread(threads.data.reduce((count,t)=>count+Number(t.unread_count),0));
      }
    } catch {
      if (lease.current()) { setNotifications([]); setError(true); }
    } finally {
      if (lease.current()) setIsLoading(false);
      lease.finish();
    }
  }, [begin,user?.role,includeChat]);

  useEffect(() => {
    void fetchNotifications(isOpen);
    const interval = setInterval(() => void fetchNotifications(), 30000);
    return () => { clearInterval(interval); };
  }, [isOpen, fetchNotifications]);

  const alertsUnread = notifications.filter((n) => !n.read).length;
  const unreadCount = alertsUnread + chatUnread;

  const markAsRead = async (id: number) => {
    if (!canWrite) return;
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
    }
  };

  const markAllAsRead = async () => {
    if (!canWrite) return;
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (error) {
      console.error("Failed to mark all as read:", error);
    }
  };

  const getTypeStyles = (type: Notification["type"]) => {
    switch (type) {
      case "success":
        return "border-l-success bg-success/5";
      case "warning":
        return "border-l-warning bg-warning/5";
      case "error":
        return "border-l-destructive bg-destructive/5";
      default:
        return "border-l-primary bg-primary/5";
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Communications and notifications" className="relative">
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-destructive-foreground text-xs font-bold rounded-full flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        {(inbox || onChat) && <div className="flex gap-2 border-b p-2">
          {inbox && <Button asChild variant="outline"><Link to="/dashboard/school-inbox" onClick={() => setIsOpen(false)}>Inbox</Link></Button>}
          {onChat && <Button variant="outline" onClick={() => { setIsOpen(false); onChat(); }}>School chat {chatUnread || ''}</Button>}
        </div>}
        <div className="flex items-center justify-between p-3 border-b">
          <h4 className="font-semibold text-sm">Notifications</h4>
          {canWrite && alertsUnread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7"
              onClick={markAllAsRead}
            >
              Mark all as read
            </Button>
          )}
        </div>
        <ScrollArea className="h-[300px]">
          {isLoading ? (
            <div className="flex items-center justify-center h-[200px]">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <div className="space-y-2 p-4" role="alert">
              <p className="text-sm">Notifications could not be loaded.</p>
              <Button variant="outline" size="sm" onClick={() => void fetchNotifications(true)}>Retry</Button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground">
              <Bell className="w-10 h-10 mb-2 opacity-20" />
              <p className="text-sm">No notifications</p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={cn(
                    "p-3 border-l-2 transition-colors cursor-pointer hover:bg-muted/50",
                    getTypeStyles(notification.type),
                    !notification.read && "bg-accent/30"
                  )}
                  onClick={canWrite ? () => !notification.read && markAsRead(notification.id) : undefined}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className={cn(
                        "text-sm truncate",
                        !notification.read && "font-medium"
                      )}>
                        {notification.title}
                      </p>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                        {notification.message}
                      </p>
                      <p className="text-xs text-muted-foreground/70 mt-1">
                        {formatTime(notification.created_at)}
                      </p>
                    </div>
                    {!notification.read && (
                      <div className="w-2 h-2 bg-primary rounded-full flex-shrink-0 mt-1.5" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
        <div className="p-2 border-t">
          <Button variant="ghost" size="sm" className="w-full text-xs" asChild>
            <Link to="/dashboard/notifications" onClick={() => setIsOpen(false)}>View all notifications</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
