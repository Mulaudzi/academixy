import { useState, useCallback } from 'react';
import { api } from '@/lib/api';

interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function useApiMutation<T, P = any>() {
  const [state, setState] = useState<UseApiState<T>>({
    data: null,
    loading: false,
    error: null,
  });

  const mutate = useCallback(async (
    apiCall: (params: P) => Promise<{ success: boolean; data: T; message: string }>,
    params: P
  ) => {
    setState({ data: null, loading: true, error: null });
    try {
      const response = await apiCall(params);
      if (response.success) {
        setState({ data: response.data, loading: false, error: null });
        return { success: true, data: response.data };
      } else {
        setState({ data: null, loading: false, error: response.message });
        return { success: false, error: response.message };
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setState({ data: null, loading: false, error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, []);

  return { ...state, mutate };
}

export function useStudents() {
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStudents = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getStudents(params);
      if (response.success && response.data) {
        const data = response.data as any;
        setStudents(data?.students || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch students');
    } finally {
      setLoading(false);
    }
  }, []);

  const createStudent = useCallback(async (data: any) => {
    try {
      const response = await api.createStudent(data);
      if (response.success) {
        await fetchStudents();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create student' };
    }
  }, [fetchStudents]);

  const updateStudent = useCallback(async (id: number, data: any) => {
    try {
      const response = await api.updateStudent(id, data);
      if (response.success) {
        await fetchStudents();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update student' };
    }
  }, [fetchStudents]);

  const deleteStudent = useCallback(async (id: number) => {
    try {
      const response = await api.deleteStudent(id);
      if (response.success) {
        await fetchStudents();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete student' };
    }
  }, [fetchStudents]);

  return { students, loading, error, fetchStudents, createStudent, updateStudent, deleteStudent };
}

export function useTeachers() {
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTeachers = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getTeachers(params);
      if (response.success && response.data) {
        const data = response.data as any;
        setTeachers(data?.teachers || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch teachers');
    } finally {
      setLoading(false);
    }
  }, []);

  const createTeacher = useCallback(async (data: any) => {
    try {
      const response = await api.createTeacher(data);
      if (response.success) {
        await fetchTeachers();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create teacher' };
    }
  }, [fetchTeachers]);

  const updateTeacher = useCallback(async (id: number, data: any) => {
    try {
      const response = await api.updateTeacher(id, data);
      if (response.success) {
        await fetchTeachers();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update teacher' };
    }
  }, [fetchTeachers]);

  return { teachers, loading, error, fetchTeachers, createTeacher, updateTeacher };
}

export function useParents() {
  const [parents, setParents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchParents = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getParents(params);
      if (response.success && response.data) {
        const data = response.data as any;
        setParents(data?.parents || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch parents');
    } finally {
      setLoading(false);
    }
  }, []);

  const createParent = useCallback(async (data: any) => {
    try {
      const response = await api.createParent(data);
      if (response.success) {
        await fetchParents();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create parent' };
    }
  }, [fetchParents]);

  const updateParent = useCallback(async (id: number, data: any) => {
    try {
      const response = await api.updateParent(id, data);
      if (response.success) {
        await fetchParents();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update parent' };
    }
  }, [fetchParents]);

  const linkParentToStudent = useCallback(async (parentId: number, data: { student_id: number; relation: string }) => {
    try {
      const response = await api.linkParentToStudent(parentId, data);
      if (response.success) {
        await fetchParents();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to link parent' };
    }
  }, [fetchParents]);

  return { parents, loading, error, fetchParents, createParent, updateParent, linkParentToStudent };
}

export function useStaff() {
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStaff = useCallback(async (params?: { page?: number; limit?: number; search?: string; department?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getStaff(params);
      if (response.success && response.data) {
        const data = response.data as any;
        setStaff(data?.staff || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch staff');
    } finally {
      setLoading(false);
    }
  }, []);

  const createStaff = useCallback(async (data: any) => {
    try {
      const response = await api.createStaff(data);
      if (response.success) {
        await fetchStaff();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create staff' };
    }
  }, [fetchStaff]);

  const updateStaff = useCallback(async (id: number, data: any) => {
    try {
      const response = await api.updateStaff(id, data);
      if (response.success) {
        await fetchStaff();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update staff' };
    }
  }, [fetchStaff]);

  return { staff, loading, error, fetchStaff, createStaff, updateStaff };
}

export function useChat() {
  const [threads, setThreads] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchThreads = useCallback(async () => {
    try {
      const response = await api.getChatThreads();
      if (response.success && response.data) {
        setThreads(Array.isArray(response.data) ? response.data : []);
      }
    } catch (err) {
      console.error('Failed to fetch chat threads:', err);
    }
  }, []);

  const fetchMessages = useCallback(async (threadId: number, params?: { limit?: number; before?: number }) => {
    setLoading(true);
    try {
      const response = await api.getChatMessages(threadId, params);
      if (response.success && response.data) {
        const data = response.data as any;
        setMessages(data?.messages || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const sendMessage = useCallback(async (threadId: number, message: string, attachment?: string) => {
    try {
      const response = await api.sendChatMessage(threadId, message, attachment);
      if (response.success) {
        await fetchMessages(threadId);
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to send message' };
    }
  }, [fetchMessages]);

  const createThread = useCallback(async (participantIds: number[], name?: string) => {
    try {
      const response = await api.createChatThread(participantIds, name);
      if (response.success) {
        await fetchThreads();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create thread' };
    }
  }, [fetchThreads]);

  return { threads, messages, loading, fetchThreads, fetchMessages, sendMessage, createThread };
}
