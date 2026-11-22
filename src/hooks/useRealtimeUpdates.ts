interface ActivityRow { id: number; action?: string; message?: string; first_name?: string; last_name?: string; created_at: string }
import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

interface UnreadMessages {
  unread_count: number;
  recent_messages: Array<{
    id: number;
    message: string;
    created_at: string;
    first_name: string;
    last_name: string;
  }>;
}

interface RealtimeData {
  unreadMessages: UnreadMessages | null;
  recentActivity: ActivityRow[];
  lastUpdated: Date | null;
  isPolling: boolean;
  error: string | null;
}

export function useRealtimeUpdates(intervalMs: number = 10000) {
  const { user, currentSchoolId, currentViewRole } = useAuth();
  const scope = `${user?.id ?? 'none'}:${currentSchoolId ?? 'none'}:${currentViewRole ?? 'none'}`;
  const [data, setData] = useState<RealtimeData>({
    unreadMessages: null,
    recentActivity: [],
    lastUpdated: null,
    isPolling: false,
    error: null,
  });

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const fetchUpdates = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const token = api.getToken();
    const requestScope = scope;

    try {
      const [messagesRes, activityRes] = await Promise.allSettled([
        api.getUnreadMessages(controller.signal),
        api.getRecentActivity(5, controller.signal),
      ]);
      if (
        controller.signal.aborted ||
        requestRef.current !== controller ||
        api.getToken() !== token ||
        scopeRef.current !== requestScope
      ) return;
      setData(prev => {
        const messagesData = messagesRes.status === 'fulfilled' && messagesRes.value.success 
          ? messagesRes.value.data as UnreadMessages
          : prev.unreadMessages;
        const activityData = activityRes.status === 'fulfilled' && activityRes.value.success
          ? activityRes.value.data as ActivityRow[]
          : prev.recentActivity;

        return {
          ...prev,
          unreadMessages: messagesData,
          recentActivity: activityData,
          lastUpdated: new Date(),
          error: null,
        };
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller ||
        api.getToken() !== token ||
        scopeRef.current !== requestScope
      ) return;
      console.error('Realtime update error:', err);
      setData(prev => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Update failed',
      }));
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
    }
  }, [scope]);

  const startPolling = useCallback(() => {
    if (intervalRef.current) return;
    
    setData(prev => ({ ...prev, isPolling: true }));
    fetchUpdates(); // Initial fetch
    
    intervalRef.current = setInterval(fetchUpdates, intervalMs);
  }, [fetchUpdates, intervalMs]);

  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setData(prev => ({ ...prev, isPolling: false }));
  }, []);

  useEffect(() => {
    setData({
      unreadMessages: null,
      recentActivity: [],
      lastUpdated: null,
      isPolling: false,
      error: null,
    });
    startPolling();
    return () => {
      requestRef.current?.abort();
      stopPolling();
    };
  }, [startPolling, stopPolling]);

  return {
    ...data,
    refetch: fetchUpdates,
    startPolling,
    stopPolling,
  };
}

// Hook for message-specific polling
export function useUnreadMessages(intervalMs: number = 10000) {
  const { user, currentSchoolId, currentViewRole } = useAuth();
  const scope = `${user?.id ?? 'none'}:${currentSchoolId ?? 'none'}:${currentViewRole ?? 'none'}`;
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentMessages, setRecentMessages] = useState<UnreadMessages['recent_messages']>([]);
  const [loading, setLoading] = useState(true);
  const requestRef = useRef<AbortController | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const fetchMessages = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const token = api.getToken();
    const requestScope = scope;

    try {
      const response = await api.getUnreadMessages(controller.signal);
      if (
        !controller.signal.aborted &&
        requestRef.current === controller &&
        api.getToken() === token &&
        scopeRef.current === requestScope &&
        response.success &&
        response.data
      ) {
        const data = response.data as UnreadMessages;
        setUnreadCount(data.unread_count || 0);
        setRecentMessages(data.recent_messages || []);
      }
    } catch (err) {
      if (
        !controller.signal.aborted &&
        requestRef.current === controller &&
        api.getToken() === token &&
        scopeRef.current === requestScope
      ) {
        console.error('Failed to fetch unread messages:', err);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [scope]);

  useEffect(() => {
    setUnreadCount(0);
    setRecentMessages([]);
    setLoading(true);
    fetchMessages();
    const interval = setInterval(fetchMessages, intervalMs);
    return () => {
      requestRef.current?.abort();
      clearInterval(interval);
    };
  }, [fetchMessages, intervalMs]);

  return { unreadCount, recentMessages, loading, refetch: fetchMessages };
}

// Hook for activity feed polling
export function useActivityFeed(limit: number = 10, intervalMs: number = 15000) {
  const { user, currentSchoolId, currentViewRole } = useAuth();
  const scope = `${user?.id ?? 'none'}:${currentSchoolId ?? 'none'}:${currentViewRole ?? 'none'}`;
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const requestRef = useRef<AbortController | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const fetchActivities = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const token = api.getToken();
    const requestScope = scope;

    try {
      const response = await api.getRecentActivity(limit, controller.signal);
      if (
        !controller.signal.aborted &&
        requestRef.current === controller &&
        api.getToken() === token &&
        scopeRef.current === requestScope &&
        response.success &&
        response.data
      ) {
        setActivities(Array.isArray(response.data) ? response.data : []);
      }
    } catch (err) {
      if (
        !controller.signal.aborted &&
        requestRef.current === controller &&
        api.getToken() === token &&
        scopeRef.current === requestScope
      ) {
        console.error('Failed to fetch activities:', err);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [limit, scope]);

  useEffect(() => {
    setActivities([]);
    setLoading(true);
    fetchActivities();
    const interval = setInterval(fetchActivities, intervalMs);
    return () => {
      requestRef.current?.abort();
      clearInterval(interval);
    };
  }, [fetchActivities, intervalMs]);

  return { activities, loading, refetch: fetchActivities };
}
