import { useRequestLease } from '@/hooks/useRequestLease';
import { useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";

import {AuthContext,type User,type UserRole} from "./auth-state";
import type {SchoolType} from "@/lib/schoolProfile";
import {applyBranding} from '@/lib/branding';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem("academixy_user");
    try {
      const cached = stored ? JSON.parse(stored) as User : null;
      return cached ? { ...cached, navigation: undefined } : null;
    } catch { return null; }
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
      if (!controller.signal.aborted && sessionRequest.current === controller) {
        setUser(null);
        // A failed preview stays restricted until the user chooses to leave it.
        if (!api.getSchoolTestToken()) api.clearToken();
      }
    }).finally(() => { if (!controller.signal.aborted && sessionRequest.current === controller) setIsLoading(false); });
    return () => { controller.abort(); sessionRequest.current?.abort(); };
  }, []);

  useEffect(() => {
    const leaveSignedOut = () => {
      const { pathname } = window.location;
      if (pathname.startsWith('/dashboard') || pathname.startsWith('/communications')) {
        beginSessionRequest();
        api.exitSchoolTestRole();
        window.location.replace('/login?signed_out=1');
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'auth_token' || event.newValue === event.oldValue) return;
      if (!event.newValue && !api.getToken()) leaveSignedOut();
      else if (/^\/(dashboard|communications)(\/|$)/i.test(window.location.pathname)) window.location.reload();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (!api.getToken()) leaveSignedOut();
      else if (/^\/(dashboard|communications)(\/|$)/i.test(window.location.pathname)) window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [beginSessionRequest]);

  const isAuthenticated = !!user;
  const isDeveloper = user?.role === "developer";

  useEffect(() => {
    if (user) {
      applyBranding(user.branding);
      if (!api.getSchoolTestToken()) localStorage.setItem("academixy_user", JSON.stringify({ ...user, navigation: undefined }));
      if (!isDeveloper || user.school_test_role_active) {
        setCurrentViewRole(user.role);
      }
    } else {
      applyBranding(null);
      localStorage.removeItem("academixy_user");
    }
  }, [user, isDeveloper]);

  useEffect(() => {
    if (!api.getSchoolTestToken()) localStorage.setItem("academixy_view_role", currentViewRole);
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
        if (!response.data.token) return false;
        api.setToken(response.data.token);
        const profile = await api.me(controller.signal);
        if (controller.signal.aborted || sessionRequest.current !== controller) return false;
        const apiUser = profile.data;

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

  const logoutInProgress = useRef(false);
  const logout = async () => {
    if (logoutInProgress.current) return;
    logoutInProgress.current = true;
    beginSessionRequest();
    const revoke = api.logout().catch((): void => undefined);
    localStorage.removeItem("academixy_user");
    localStorage.removeItem("academixy_view_role");
    localStorage.removeItem("isDeveloper");
    api.clearToken();

    let timer: number | undefined;
    try {
      await Promise.race([revoke, new Promise(resolve => { timer = window.setTimeout(resolve, 6000); })]);
    } finally {
      window.clearTimeout(timer);
      window.location.replace('/login?signed_out=1');
    }
  };

  const switchRole = (role: UserRole) => {
    if (isDeveloper) {
      setCurrentViewRole(role);
      toast.success(`Switched to ${role} view`);
    }
  };

  const refreshUser = useCallback(async () => {
    const token = api.getToken();
    const [profile, schools] = await Promise.all([
      api.me(),
      api.get<{id:number;name:string;school_type:SchoolType|null}[]>('/auth/schools'),
    ]);
    if (!token || token !== api.getToken()) return;
    setUser(profile.data);
    if (profile.data.school_id) setCurrentSchoolId(profile.data.school_id);
    setAvailableSchools(Array.isArray(schools.data) ? schools.data : []);
  }, []);

  const switchSchool = async (schoolId: number) => {
    if (isLoading || user?.school_test_role_active || schoolId === currentSchoolId
      || !availableSchools.some(school => school.id === schoolId)) return;
    const controller = beginSessionRequest();
    // Suspend protected views and school metadata before changing authority.
    // The hard navigation rehydrates /auth/me; do not start new-scope reads
    // immediately before unloading the document.
    setIsLoading(true);
    setAvailableSchools([]);
    try {
      const response = await api.post<{token:string;refresh_token:string;school_id:number}>('/auth/switch-school',{school_id:schoolId},{signal:controller.signal});
      if (controller.signal.aborted || sessionRequest.current !== controller) return;
      if (Number(response.data.school_id) !== schoolId || !response.data.token || !response.data.refresh_token) throw new Error('The school switch could not be confirmed.');
      api.setToken(response.data.token);
      localStorage.setItem('refresh_token', response.data.refresh_token);
      localStorage.setItem('academixy_school_id', String(schoolId));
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

