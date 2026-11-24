import { useRequestLease } from '@/hooks/useRequestLease';
import { useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";

import {AuthContext,type User,type UserRole} from "./auth-state";
import type {SchoolType} from "@/lib/schoolProfile";
import {applyBranding} from '@/lib/branding';

// Role visibility definitions
const roleVisibility: Record<UserRole, {
  sidebar: string[];
  widgets: string[];
  canManage: string[];
  canView: string[];
}> = {
  developer: {
    sidebar: ["all"],
    widgets: ["all"],
    canManage: ["all"],
    canView: ["all"],
  },
  owner: {
    sidebar: ["dashboard", "school_groups", "people", "academics", "finance", "communication", "settings", "reports", "subscriptions"],
    widgets: ["all_schools_stats", "school_groups", "subscriptions", "platform_analytics"],
    canManage: ["school_groups", "subscriptions", "users", "settings"],
    canView: ["all_schools", "all_students", "all_parents", "all_staff", "all_teachers", "financial_reports", "platform_reports"],
  },
  master: {
    sidebar: ["dashboard", "people", "academics", "attendance", "finance", "communication", "campus", "advanced", "settings", "schools"],
    widgets: ["all_schools_stats", "cross_school_reports", "system_health"],
    canManage: ["schools", "admins", "settings", "reports"],
    canView: ["all"],
  },
  admin: {
    sidebar: ["dashboard", "people", "admissions", "academics", "attendance", "finance", "communication", "campus", "advanced", "settings"],
    widgets: ["total_students", "teachers", "fee_collection", "attendance", "recent_activity", "events", "grade_performance"],
    canManage: ["students", "teachers", "parents", "staff", "classes", "subjects", "exams", "grades", "invoices", "payments", "events", "library", "transport", "discipline", "health"],
    canView: ["all"],
  },
  teacher: {
    sidebar: ["dashboard", "academics", "attendance", "communication", "campus"],
    widgets: ["my_classes", "student_grades", "assignments_due", "my_timetable", "notifications"],
    canManage: ["own_classes", "grades", "assignments", "attendance"],
    canView: ["students_in_class", "class_performance", "events", "discipline"],
  },
  student: {
    sidebar: ["dashboard", "academics_view", "attendance_view", "communication_view", "campus_view"],
    widgets: ["my_grades", "my_attendance", "my_assignments", "my_timetable", "linked_parents", "health_notes"],
    canManage: [],
    canView: ["own_grades", "own_attendance", "own_assignments", "events", "library", "transport"],
  },
  parent: {
    sidebar: ["dashboard", "children", "finance_view", "communication_view"],
    widgets: ["child_grades", "child_attendance", "child_fees", "overdue_invoices", "notifications", "events"],
    canManage: [],
    canView: ["linked_children", "child_grades", "child_attendance", "child_health", "child_discipline", "fees", "payments"],
  },
  driver: { sidebar:['dashboard','transport'],widgets:['transport'],canManage:[],canView:['own_transport'] },
  staff: {
    sidebar: ["dashboard", "people_view", "finance", "campus", "advanced", "tasks"],
    widgets: ["tasks", "activities", "payroll_summary", "notifications"],
    canManage: ["tasks", "library", "transport", "events"],
    canView: ["staff", "students", "invoices", "payments", "reports", "alumni"],
  },
};

// Sidebar items per role
const getSidebarItemsForRole = (role: UserRole): string[] => {
  const visibility = roleVisibility[role];
  if (visibility.sidebar.includes("all")) {
    return ["dashboard", "people", "admissions", "academics", "attendance", "finance", "communication", "campus", "advanced", "settings", "developer"];
  }
  return visibility.sidebar;
};

// No demo users - use real API authentication only

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem("academixy_user");
    try { return stored ? JSON.parse(stored) : null; } catch { return null; }
  });
  
  const [currentViewRole, setCurrentViewRole] = useState<UserRole>(() => {
    const stored = localStorage.getItem("academixy_view_role");
    return (stored as UserRole) || "admin";
  });

  const [currentSchoolId, setCurrentSchoolId] = useState<number>(() => {
    const stored = localStorage.getItem("academixy_school_id");
    return stored ? parseInt(stored) : 1;
  });

  const [isLoading, setIsLoading] = useState(true);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const sessionRequest = useRef<AbortController | null>(null);
  const beginSessionRequest = useCallback(() => {
    sessionRequest.current?.abort();
    const controller = new AbortController();
    sessionRequest.current = controller;
    setSessionEpoch(value => value + 1);
    return controller;
  }, []);
  const userId = user?.id;
  const beginSchools = useRequestLease(`${userId ?? 'anonymous'}:${currentSchoolId}:${sessionEpoch}`);
  const [availableSchools,setAvailableSchools] = useState<{id:number;name:string;school_type:SchoolType|null}[]>([]);
  useEffect(() => {
    setAvailableSchools([]);
    if (!userId || isLoading) return;
    const lease = beginSchools();
    api.get<{id:number;name:string;school_type:SchoolType|null}[]>('/auth/schools', {signal: lease.signal})
      .then(response => { if (lease.current()) setAvailableSchools(response.data); })
      .catch(() => { if (lease.current()) setAvailableSchools([]); })
      .finally(lease.finish);
    return lease.cancel;
  }, [userId, beginSchools, isLoading]);

  useEffect(() => {
    const controller = new AbortController();
    sessionRequest.current = controller;
    // The callback page owns the one-time token handoff. Starting the global
    // session bootstrap in the same document can race its full-page redirect:
    // an aborted /auth/me request may clear the token that was just stored.
    // The destination document performs the normal authoritative bootstrap.
    if (window.location.pathname === '/auth/callback') {
      return () => { controller.abort(); sessionRequest.current?.abort(); };
    }
    if (!api.getToken()) { setUser(null); setIsLoading(false); }
    else api.me(controller.signal).then(response => {
      if (!controller.signal.aborted && sessionRequest.current === controller) {
        setUser(response.data); if (response.data.school_id) setCurrentSchoolId(response.data.school_id);
      }
    }).catch(() => {
      if (!controller.signal.aborted && sessionRequest.current === controller) { setUser(null); api.clearToken(); }
    }).finally(() => { if (!controller.signal.aborted && sessionRequest.current === controller) setIsLoading(false); });
    return () => { controller.abort(); sessionRequest.current?.abort(); };
  }, []);

  const isAuthenticated = !!user;
  const isDeveloper = user?.role === "developer";

  useEffect(() => {
    if (user) {
      applyBranding(user.branding);
      localStorage.setItem("academixy_user", JSON.stringify(user));
      if (!isDeveloper) {
        setCurrentViewRole(user.role);
      }
    } else {
      applyBranding(null);
      localStorage.removeItem("academixy_user");
    }
  }, [user, isDeveloper]);

  useEffect(() => {
    localStorage.setItem("academixy_view_role", currentViewRole);
  }, [currentViewRole]);

  useEffect(() => {
    localStorage.setItem("academixy_school_id", currentSchoolId.toString());
  }, [currentSchoolId]);

  const login = async (email: string, password: string): Promise<boolean> => {
    const controller = beginSessionRequest();
    setIsLoading(true);
    try {
      // Use real API authentication
      const response = await api.login(email, password, controller.signal);
      if (controller.signal.aborted || sessionRequest.current !== controller) return false;
      if (response.success && response.data?.user) {
        const apiUser: User = {
          id: response.data.user.id,
          email: response.data.user.email,
          first_name: response.data.user.first_name,
          last_name: response.data.user.last_name,
          role: response.data.user.role as UserRole,
          school_id: response.data.user.school_id,
          school_name: response.data.user.school_name,
          school_type: response.data.user.school_type,
          branding: response.data.user.branding,
          capabilities: response.data.user.capabilities,
        };
        
        // Set auth token if provided
        if (response.data.token) {
          api.setToken(response.data.token);
        }
        
        setUser(apiUser);
        setCurrentViewRole(apiUser.role);
        if (apiUser.school_id) {
          setCurrentSchoolId(apiUser.school_id);
        }
        if (apiUser.role === "developer") {
          localStorage.setItem("isDeveloper", "true");
        }
        return true;
      }
      
      return false;
    } catch (error) {
      if (!controller.signal.aborted) console.error("Login failed:", error);
      if (!controller.signal.aborted) throw error;
      return false;
    } finally {
      if (!controller.signal.aborted && sessionRequest.current === controller) setIsLoading(false);
    }
  };

  const logout = () => {
    beginSessionRequest();
    setAvailableSchools([]);
    setIsLoading(false);
    void api.logout().catch((): void => undefined);
    setUser(null);
    setCurrentViewRole("admin");
    localStorage.removeItem("academixy_user");
    localStorage.removeItem("academixy_view_role");
    localStorage.removeItem("isDeveloper");
    localStorage.removeItem("auth_token");
    api.clearToken();
  };

  const switchRole = (role: UserRole) => {
    if (isDeveloper) {
      setCurrentViewRole(role);
      toast.success(`Switched to ${role} view`);
    }
  };

  const refreshUser = useCallback(async () => {
    const [profile, schools] = await Promise.all([
      api.me(),
      api.get<{id:number;name:string;school_type:SchoolType|null}[]>('/auth/schools'),
    ]);
    setUser(profile.data);
    if (profile.data.school_id) setCurrentSchoolId(profile.data.school_id);
    setAvailableSchools(Array.isArray(schools.data) ? schools.data : []);
  }, []);

  const switchSchool = async (schoolId: number) => {
    const controller = beginSessionRequest();
    // Suspend protected views and school metadata before changing authority.
    // The hard navigation rehydrates /auth/me; do not start new-scope reads
    // immediately before unloading the document.
    setIsLoading(true);
    setAvailableSchools([]);
    try {
      const response = await api.post<{token:string;refresh_token:string;school_id:number}>('/auth/switch-school',{school_id:schoolId});
      if (controller.signal.aborted || sessionRequest.current !== controller) return;
      api.setToken(response.data.token);
      localStorage.setItem('refresh_token', response.data.refresh_token);
      localStorage.setItem('academixy_school_id', String(response.data.school_id));
      toast.success('School switched');
      window.location.assign('/dashboard');
    } catch (error) {
      if (!controller.signal.aborted && sessionRequest.current === controller) {
        setIsLoading(false);
        toast.error(error instanceof Error ? error.message : 'Unable to switch school');
      }
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      currentViewRole,
      isAuthenticated,
      isDeveloper,
      isLoading,
      login,
      logout,
      switchRole,
      switchSchool,
      refreshUser,
      currentSchoolId,
      availableSchools,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

