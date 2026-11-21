import React from 'react';
import { X, CheckCircle, AlertCircle, InfoIcon, Trash2 } from 'lucide-react';

interface Notification {
  id: number;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'error';
  read: boolean;
  created_at: string;
}

interface NotificationCenterProps {
  notifications: Notification[];
  onClose: () => void;
}

export default function NotificationCenter({ notifications, onClose }: NotificationCenterProps) {
  const markAsRead = async (notificationId: number) => {
    try {
      await fetch(`/api/notifications/${notificationId}/read`, { method: 'PUT' });
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }
  };

  const deleteNotification = async (notificationId: number) => {
    try {
      await fetch(`/api/notifications/${notificationId}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Error deleting notification:', err);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle size={20} className="text-green-600" />;
      case 'warning':
        return <AlertCircle size={20} className="text-yellow-600" />;
      case 'error':
        return <AlertCircle size={20} className="text-red-600" />;
      default:
        return <InfoIcon size={20} className="text-blue-600" />;
    }
  };

  return (
    <>
    <div className="fixed inset-0 bg-black bg-opacity-50 z-40" onClick={onClose}></div>
    
    <div className="fixed top-24 right-6 bg-white rounded-lg shadow-2xl max-w-md w-full max-h-96 overflow-hidden z-50">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b bg-gray-50">
        <h3 className="font-bold text-gray-800">Notifications</h3>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-gray-700 transition"
        >
          <X size={20} />
        </button>
      </div>

      {/* Notifications List */}
      <div className="overflow-y-auto max-h-80 space-y-2 p-2">
        {notifications.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p>No notifications</p>
          </div>
        ) : (
          notifications.map(notif => (
            <div
              key={notif.id}
              onClick={() => markAsRead(notif.id)}
              className={`p-3 rounded-lg border-l-4 cursor-pointer transition ${
                notif.read ? 'bg-gray-50 border-gray-300' : 'bg-blue-50 border-blue-600'
              }`}
            >
              <div className="flex items-start space-x-3">
                {getIcon(notif.type)}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-gray-800 truncate">{notif.title}</p>
                  <p className="text-xs text-gray-600 mt-1 line-clamp-2">{notif.message}</p>
                  <p className="text-xs text-gray-500 mt-2">
                    {new Date(notif.created_at).toLocaleTimeString()}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteNotification(notif.id);
                  }}
                  className="text-gray-400 hover:text-gray-600 flex-shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
    </>
  );
}
