import type { ChatThread, ChatMessage } from "@/lib/chat-types";
import { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '@/lib/api';

interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

// Helper function to extract data from nested API response structure
// The API returns: { success, data: { data: { data: [] } }, meta: { total, page, limit, pages } }
function extractApiData(response: { data?: unknown; meta?: { total?: number; page?: number; limit?: number; pages?: number } }): { items: Record<string, unknown>[]; pagination: { total?: number; page?: number; limit?: number; pages?: number } } {
  if (!response || !response.data) {
    return { items: [], pagination: null };
  }

  let data = response.data as Record<string, unknown>;
  
  // Unwrap nested data structure (data.data.data pattern)
  if (data && typeof data === 'object' && data.data && !Array.isArray(data)) {
    data = data.data as Record<string, unknown>;
  }
  if (data && typeof data === 'object' && data.data && !Array.isArray(data)) {
    data = data.data as Record<string, unknown>;
  }

  // Extract array (could be the data itself or in a named property)
  let items: Record<string, unknown>[] = [];
  if (Array.isArray(data)) {
    items = data;
  } else if (data && typeof data === 'object') {
    // Try common property names for the array
    items = (data.students || data.teachers || data.parents || data.staff ||
            data.drivers || data.data || data.items || []) as Record<string, unknown>[];
  }

  // Get pagination from meta
  const pagination = response.meta || null;

  return { items, pagination };
}

export function useApiMutation<T, P = unknown>() {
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
  const [students, setStudents] = useState<Record<string, unknown>[]>([]);
  const [pagination, setPagination] = useState<{ total?: number; page?: number; limit?: number; pages?: number }>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStudents = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getStudents({ 
        page: params?.page || 1, 
        limit: params?.limit || 500,
        ...params 
      });
      if (response.success) {
        const { items, pagination } = extractApiData(response);
        setStudents(items);
        setPagination(pagination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch students');
    } finally {
      setLoading(false);
    }
  }, []);

  const createStudent = useCallback(async (data: unknown) => {
    try {
      const response = await api.createStudent(data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create student' };
    }
  }, []);

  const updateStudent = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateStudent(code, data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update student' };
    }
  }, []);

  const deleteStudent = useCallback(async (code: string) => {
    try {
      const response = await api.deleteStudent(code);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete student' };
    }
  }, []);

  return { students, pagination, loading, error, fetchStudents, createStudent, updateStudent, deleteStudent };
}

export function useTeachers() {
  const [teachers, setTeachers] = useState<Record<string, unknown>[]>([]);
  const [pagination, setPagination] = useState<{ total?: number; page?: number; limit?: number; pages?: number }>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTeachers = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getTeachers({ 
        page: params?.page || 1, 
        limit: params?.limit || 500,
        ...params 
      });
      if (response.success) {
        const { items, pagination } = extractApiData(response);
        setTeachers(items);
        setPagination(pagination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch teachers');
    } finally {
      setLoading(false);
    }
  }, []);

  const createTeacher = useCallback(async (data: unknown) => {
    try {
      const response = await api.createTeacher(data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create teacher' };
    }
  }, []);

  const updateTeacher = useCallback(async (id: number, data: unknown) => {
    try {
      const response = await api.updateTeacher(id, data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update teacher' };
    }
  }, []);

  return { teachers, pagination, loading, error, fetchTeachers, createTeacher, updateTeacher };
}

export function useParents() {
  const [parents, setParents] = useState<Record<string, unknown>[]>([]);
  const [pagination, setPagination] = useState<{ total?: number; page?: number; limit?: number; pages?: number }>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchParents = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getParents({ 
        page: params?.page || 1, 
        limit: params?.limit || 500,
        ...params 
      });
      if (response.success) {
        const { items, pagination } = extractApiData(response);
        setParents(items);
        setPagination(pagination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch parents');
    } finally {
      setLoading(false);
    }
  }, []);

  const createParent = useCallback(async (data: unknown) => {
    try {
      const response = await api.createParent(data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create parent' };
    }
  }, []);

  const updateParent = useCallback(async (id: number, data: unknown) => {
    try {
      const response = await api.updateParent(id, data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update parent' };
    }
  }, []);

  const linkParentToStudent = useCallback(async (parentId: number, data: { student_id: number | string; relation: string }) => {
    try {
      // Send student_id directly (not student_code)
      const parentCode = String(parentId);
      
      const response = await api.linkParentToStudent(parentCode, {
        student_id: Number(data.student_id),
        relation: data.relation,
      });
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to link parent' };
    }
  }, []);

  return { parents, pagination, loading, error, fetchParents, createParent, updateParent, linkParentToStudent };
}

export function useStaff() {
  const [staff, setStaff] = useState<Record<string, unknown>[]>([]);
  const [pagination, setPagination] = useState<{ total?: number; page?: number; limit?: number; pages?: number }>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStaff = useCallback(async (params?: { page?: number; limit?: number; search?: string; department?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getStaff({ 
        page: params?.page || 1, 
        limit: params?.limit || 500,
        ...params 
      });
      if (response.success) {
        const { items, pagination } = extractApiData(response);
        setStaff(items);
        setPagination(pagination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch staff');
    } finally {
      setLoading(false);
    }
  }, []);

  const createStaff = useCallback(async (data: unknown) => {
    try {
      const response = await api.createStaff(data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create staff' };
    }
  }, []);

  const updateStaff = useCallback(async (id: number, data: unknown) => {
    try {
      const response = await api.updateStaff(id, data);
      if (response.success) {
        // Don't fetch here - let component handle pagination-aware refetch
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update staff' };
    }
  }, []);

  return { staff, pagination, loading, error, fetchStaff, createStaff, updateStaff };
}

export function useChat() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const threadsRequest=useRef<AbortController|null>(null);
  const messagesRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>{threadsRequest.current?.abort();messagesRequest.current?.abort();},[]);

  const fetchThreads = useCallback(async () => {
    threadsRequest.current?.abort();const controller=new AbortController();threadsRequest.current=controller;
    try {
      const response = await api.getChatThreads(controller.signal);
      if (!controller.signal.aborted && threadsRequest.current===controller && response.success && response.data) {
        setThreads(Array.isArray(response.data) ? response.data : []);
      }
    } catch (err) {
      if(!controller.signal.aborted)console.error('Failed to fetch chat threads:', err);
    } finally {
      if(threadsRequest.current===controller)threadsRequest.current=null;
    }
  }, []);

  const fetchMessages = useCallback(async (threadId: number, params?: { limit?: number; before?: number }) => {
    messagesRequest.current?.abort();const controller=new AbortController();messagesRequest.current=controller;
    setLoading(true);
    try {
      const response = await api.getChatMessages(threadId, params, controller.signal);
      if (!controller.signal.aborted && messagesRequest.current===controller && response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setMessages((data?.messages || (Array.isArray(data) ? data : [])) as ChatMessage[]);
      }
    } catch (err) {
      if(!controller.signal.aborted)console.error('Failed to fetch messages:', err);
    } finally {
      if(messagesRequest.current===controller){messagesRequest.current=null;setLoading(false);}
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

// ============================================================================
// MISSING HOOKS - Added for complete API coverage
// ============================================================================

export function useClasses() {
  const [classes, setClasses] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchClasses = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getClasses(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setClasses(data?.classes || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch classes');
    } finally {
      setLoading(false);
    }
  }, []);

  const createClass = useCallback(async (data: unknown) => {
    try {
      const response = await api.createClass(data);
      if (response.success) {
        await fetchClasses();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create class' };
    }
  }, [fetchClasses]);

  const updateClass = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateClass(code, data);
      if (response.success) {
        await fetchClasses();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update class' };
    }
  }, [fetchClasses]);

  const deleteClass = useCallback(async (code: string) => {
    try {
      const response = await api.deleteClass(code);
      if (response.success) {
        await fetchClasses();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete class' };
    }
  }, [fetchClasses]);

  return { classes, loading, error, fetchClasses, createClass, updateClass, deleteClass };
}

export function useSubjects() {
  const [subjects, setSubjects] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSubjects = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getSubjects(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setSubjects(data?.subjects || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch subjects');
    } finally {
      setLoading(false);
    }
  }, []);

  const createSubject = useCallback(async (data: unknown) => {
    try {
      const response = await api.createSubject(data);
      if (response.success) {
        await fetchSubjects();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create subject' };
    }
  }, [fetchSubjects]);

  const updateSubject = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateSubject(code, data);
      if (response.success) {
        await fetchSubjects();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update subject' };
    }
  }, [fetchSubjects]);

  const deleteSubject = useCallback(async (code: string) => {
    try {
      const response = await api.deleteSubject(code);
      if (response.success) {
        await fetchSubjects();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete subject' };
    }
  }, [fetchSubjects]);

  return { subjects, loading, error, fetchSubjects, createSubject, updateSubject, deleteSubject };
}

export function useSchools() {
  const [schools, setSchools] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSchools = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getSchools(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setSchools(data?.schools || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch schools');
    } finally {
      setLoading(false);
    }
  }, []);

  const createSchool = useCallback(async (data: unknown) => {
    try {
      const response = await api.createSchool(data);
      if (response.success) {
        await fetchSchools();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create school' };
    }
  }, [fetchSchools]);

  const updateSchool = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateSchool(code, data);
      if (response.success) {
        await fetchSchools();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update school' };
    }
  }, [fetchSchools]);

  const deleteSchool = useCallback(async (code: string) => {
    try {
      const response = await api.deleteSchool(code);
      if (response.success) {
        await fetchSchools();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete school' };
    }
  }, [fetchSchools]);

  return { schools, loading, error, fetchSchools, createSchool, updateSchool, deleteSchool };
}

export function useExams() {
  const [exams, setExams] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchExams = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getExams(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setExams(data?.exams || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch exams');
    } finally {
      setLoading(false);
    }
  }, []);

  const createExam = useCallback(async (data: unknown) => {
    try {
      const response = await api.createExam(data);
      if (response.success) {
        await fetchExams();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create exam' };
    }
  }, [fetchExams]);

  const updateExam = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateExam(code, data);
      if (response.success) {
        await fetchExams();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update exam' };
    }
  }, [fetchExams]);

  const deleteExam = useCallback(async (code: string) => {
    try {
      const response = await api.deleteExam(code);
      if (response.success) {
        await fetchExams();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete exam' };
    }
  }, [fetchExams]);

  return { exams, loading, error, fetchExams, createExam, updateExam, deleteExam };
}

export function useGrades() {
  const [grades, setGrades] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchGrades = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getGrades(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setGrades(data?.grades || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch grades');
    } finally {
      setLoading(false);
    }
  }, []);

  const createGrade = useCallback(async (data: unknown) => {
    try {
      const response = await api.createGrade(data);
      if (response.success) {
        await fetchGrades();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create grade' };
    }
  }, [fetchGrades]);

  const updateGrade = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateGrade(code, data);
      if (response.success) {
        await fetchGrades();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update grade' };
    }
  }, [fetchGrades]);

  const deleteGrade = useCallback(async (code: string) => {
    try {
      const response = await api.deleteGrade(code);
      if (response.success) {
        await fetchGrades();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete grade' };
    }
  }, [fetchGrades]);

  return { grades, loading, error, fetchGrades, createGrade, updateGrade, deleteGrade };
}

export function useInvoices() {
  const [invoices, setInvoices] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchInvoices = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getInvoices(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setInvoices(data?.invoices || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch invoices');
    } finally {
      setLoading(false);
    }
  }, []);

  const createInvoice = useCallback(async (data: unknown) => {
    try {
      const response = await api.createInvoice(data);
      if (response.success) {
        await fetchInvoices();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create invoice' };
    }
  }, [fetchInvoices]);

  const updateInvoice = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateInvoice(code, data);
      if (response.success) {
        await fetchInvoices();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update invoice' };
    }
  }, [fetchInvoices]);

  const deleteInvoice = useCallback(async (code: string) => {
    try {
      const response = await api.deleteInvoice(code);
      if (response.success) {
        await fetchInvoices();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete invoice' };
    }
  }, [fetchInvoices]);

  return { invoices, loading, error, fetchInvoices, createInvoice, updateInvoice, deleteInvoice };
}

export function usePayments() {
  const [payments, setPayments] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPayments = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getPayments(params);
      if (response.success && response.data) {
        const data = response.data as Record<string, Record<string, unknown>[]>;
        setPayments(data?.payments || (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch payments');
    } finally {
      setLoading(false);
    }
  }, []);

  const createPayment = useCallback(async (data: unknown) => {
    try {
      const response = await api.createPayment(data);
      if (response.success) {
        await fetchPayments();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create payment' };
    }
  }, [fetchPayments]);

  const updatePayment = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updatePayment(code, data);
      if (response.success) {
        await fetchPayments();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update payment' };
    }
  }, [fetchPayments]);

  const deletePayment = useCallback(async (code: string) => {
    try {
      const response = await api.deletePayment(code);
      if (response.success) {
        await fetchPayments();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete payment' };
    }
  }, [fetchPayments]);

  return { payments, loading, error, fetchPayments, createPayment, updatePayment, deletePayment };
}

export function useDrivers() {
  const [drivers, setDrivers] = useState<Record<string, unknown>[]>([]);
  const [pagination, setPagination] = useState<{ total?: number; page?: number; limit?: number; pages?: number }>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDrivers = useCallback(async (params?: { page?: number; limit?: number; search?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getDrivers({ 
        page: params?.page || 1, 
        limit: params?.limit || 500,
        ...params 
      });
      if (response.success) {
        const { items, pagination } = extractApiData(response);
        setDrivers(items);
        setPagination(pagination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch drivers');
    } finally {
      setLoading(false);
    }
  }, []);

  const createDriver = useCallback(async (data: unknown) => {
    try {
      const response = await api.createDriver(data);
      if (response.success) {
        await fetchDrivers();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create driver' };
    }
  }, [fetchDrivers]);

  const updateDriver = useCallback(async (code: string, data: unknown) => {
    try {
      const response = await api.updateDriver(code, data);
      if (response.success) {
        await fetchDrivers();
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update driver' };
    }
  }, [fetchDrivers]);

  const deleteDriver = useCallback(async (code: string) => {
    try {
      const response = await api.deleteDriver(code);
      if (response.success) {
        await fetchDrivers();
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete driver' };
    }
  }, [fetchDrivers]);

  return { drivers, pagination, loading, error, fetchDrivers, createDriver, updateDriver, deleteDriver };
}
