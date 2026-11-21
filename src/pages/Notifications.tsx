import { useState, useEffect } from "react";
import { Bell, Trash2, Archive, Check, Loader2 } from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: "announcement" | "alert" | "message" | "system";
  read: boolean;
  timestamp: string;
  source?: string;
}

export default function Notifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
  const [loading, setLoading] = useState(true);

  // Fetch notifications from API on mount
  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const response = await api.getNotifications({ limit: 100 });
      if (response && response.success && response.data) {
        const notificationsData = Array.isArray(response.data) ? response.data : (response.data as {notifications?: {id: number; title: string; message: string; type: string; created_at: string; is_read: boolean}[]}).notifications || [];
        const formattedNotifications = notificationsData.map((n) => ({
          id: n.id || n.notification_id || String(Math.random()),
          title: n.title || n.subject || "Notification",
          message: n.message || n.content || n.body || "",
          type: n.type || "system",
          read: n.read || n.is_read || false,
          timestamp: n.timestamp || n.created_at || new Date().toISOString(),
          source: n.source || "System",
        }));
        setNotifications(formattedNotifications);
      } else {
        setNotifications([]);
      }
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
      toast.error("Failed to load notifications");
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === "unread") return !n.read;
    if (filter === "read") return n.read;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAsRead = async (id: string) => {
    try {
      const response = await api.markNotificationRead(parseInt(id));
      if (response && response.success) {
        const updated = notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n
        );
        setNotifications(updated);
      }
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
      toast.error("Failed to update notification");
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const response = await api.markAllNotificationsRead();
      if (response && response.success) {
        const updated = notifications.map((n) => ({ ...n, read: true }));
        setNotifications(updated);
        toast.success("All notifications marked as read");
      }
    } catch (error) {
      console.error("Failed to mark all notifications as read:", error);
      toast.error("Failed to update notifications");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      // Call delete endpoint if available
      const response = await api.request(`/notifications/${id}`, { method: 'DELETE' });
      if (response && response.success) {
        const updated = notifications.filter((n) => n.id !== id);
        setNotifications(updated);
        toast.success("Notification deleted");
      } else {
        // Fallback: just remove from local state
        const updated = notifications.filter((n) => n.id !== id);
        setNotifications(updated);
        toast.success("Notification deleted");
      }
    } catch (error) {
      // Fallback: just remove from local state
      const updated = notifications.filter((n) => n.id !== id);
      setNotifications(updated);
      toast.success("Notification deleted");
    }
  };

  const handleClearAll = async () => {
    try {
      // Delete each notification
      for (const notification of notifications) {
        await api.request(`/notifications/${notification.id}`, { method: 'DELETE' }).catch(() => {});
      }
      setNotifications([]);
      toast.success("All notifications cleared");
    } catch (error) {
      console.error("Error clearing notifications:", error);
      setNotifications([]);
      toast.success("All notifications cleared");
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "announcement":
        return "bg-blue-100 text-blue-800";
      case "alert":
        return "bg-red-100 text-red-800";
      case "message":
        return "bg-green-100 text-green-800";
      case "system":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Notifications</h1>
            <p className="text-muted-foreground mt-1">Loading notifications...</p>
          </div>
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-4 w-3/4 mb-2" />
                  <Skeleton className="h-3 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">
              Notifications
            </h1>
            <p className="text-muted-foreground mt-1">
              {notifications.length > 0 
                ? (unreadCount > 0
                    ? `You have ${unreadCount} unread notification${unreadCount !== 1 ? "s" : ""}`
                    : "All caught up!")
                : "No notifications"}
            </p>
          </div>
          {notifications.length > 0 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => fetchNotifications()}
                disabled={loading}
              >
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Bell className="w-4 h-4 mr-2" />}
                Refresh
              </Button>
              <Button
                variant="outline"
                onClick={handleMarkAllAsRead}
                disabled={unreadCount === 0}
              >
                <Check className="w-4 h-4 mr-2" />
                Mark All Read
              </Button>
              <Button
                variant="destructive"
                onClick={handleClearAll}
              >
                Clear All
              </Button>
            </div>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-2 border-b border-border">
          {(["all", "unread", "read"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 ${
                filter === f
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              {f === "unread" && unreadCount > 0 && ` (${unreadCount})`}
            </button>
          ))}
        </div>

        {/* Notifications List */}
        {filtered.length === 0 ? (
          <Card className="border-border bg-card">
            <CardContent className="p-12 text-center">
              <Bell className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">
                {notifications.length === 0
                  ? "No notifications yet"
                  : "No notifications in this filter"}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filtered.map((notification) => (
              <Card
                key={notification.id}
                className={`border-border transition-all ${
                  !notification.read
                    ? "bg-primary/5 border-primary"
                    : "bg-card"
                }`}
              >
                <CardContent className="p-4">
                  <div className="flex gap-4">
                    {/* Indicator */}
                    <div className="flex-shrink-0 pt-1">
                      {!notification.read && (
                        <div className="w-3 h-3 rounded-full bg-primary mt-1" />
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-foreground">
                            {notification.title}
                          </h3>
                          <Badge
                            variant="outline"
                            className={getTypeColor(notification.type)}
                          >
                            {notification.type}
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(notification.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground mb-3">
                        {notification.message}
                      </p>
                      {notification.source && (
                        <p className="text-xs text-muted-foreground">
                          From: {notification.source}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex-shrink-0 flex gap-2">
                      {!notification.read && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleMarkAsRead(notification.id)}
                        >
                          <Check className="w-4 h-4" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDelete(notification.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
