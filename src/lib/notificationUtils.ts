/**
 * Notification Utility Module
 * Provides helper functions for managing notifications in localStorage
 */

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: "announcement" | "alert" | "message" | "system";
  read: boolean;
  timestamp: string;
  source?: string;
}

/**
 * Add a new notification to localStorage and return updated notifications
 */
export const addNotification = (
  notification: Omit<Notification, "id" | "timestamp" | "read">
): Notification => {
  const newNotification: Notification = {
    ...notification,
    id: String(Math.random()),
    timestamp: new Date().toISOString(),
    read: false,
  };

  const stored = localStorage.getItem("notifications");
  const notifications: Notification[] = stored ? JSON.parse(stored) : [];
  const updated = [newNotification, ...notifications];
  localStorage.setItem("notifications", JSON.stringify(updated));

  return newNotification;
};

/**
 * Get all notifications from localStorage
 */
export const getNotifications = (): Notification[] => {
  const stored = localStorage.getItem("notifications");
  return stored ? JSON.parse(stored) : [];
};

/**
 * Get unread notification count
 */
export const getUnreadCount = (): number => {
  const notifications = getNotifications();
  return notifications.filter((n) => !n.read).length;
};

/**
 * Mark notification as read
 */
export const markAsRead = (id: string): void => {
  const stored = localStorage.getItem("notifications");
  const notifications: Notification[] = stored ? JSON.parse(stored) : [];
  const updated = notifications.map((n) =>
    n.id === id ? { ...n, read: true } : n
  );
  localStorage.setItem("notifications", JSON.stringify(updated));
};

/**
 * Delete notification
 */
export const deleteNotification = (id: string): void => {
  const stored = localStorage.getItem("notifications");
  const notifications: Notification[] = stored ? JSON.parse(stored) : [];
  const updated = notifications.filter((n) => n.id !== id);
  localStorage.setItem("notifications", JSON.stringify(updated));
};

/**
 * Clear all notifications
 */
export const clearAllNotifications = (): void => {
  localStorage.setItem("notifications", JSON.stringify([]));
};
