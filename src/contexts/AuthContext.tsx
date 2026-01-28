import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";

export type UserRole = "developer" | "owner" | "master" | "admin" | "teacher" | "student" | "parent" | "staff";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  school_id?: number;
  avatar?: string;
}

interface AuthContextType {
  user: User | null;
  currentViewRole: UserRole;
  isAuthenticated: boolean;
  isDeveloper: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  switchSchool: (schoolId: number) => void;
  currentSchoolId: number;
  availableSchools: { id: number; name: string }[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Role visibility definitions
export const roleVisibility: Record<UserRole, {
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
  staff: {
    sidebar: ["dashboard", "people_view", "finance", "campus", "advanced", "tasks"],
    widgets: ["tasks", "activities", "payroll_summary", "notifications"],
    canManage: ["tasks", "library", "transport", "events"],
    canView: ["staff", "students", "invoices", "payments", "reports", "alumni"],
  },
};

// Sidebar items per role
export const getSidebarItemsForRole = (role: UserRole): string[] => {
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
    return stored ? JSON.parse(stored) : null;
  });
  
  const [currentViewRole, setCurrentViewRole] = useState<UserRole>(() => {
    const stored = localStorage.getItem("academixy_view_role");
    return (stored as UserRole) || "admin";
  });

  const [currentSchoolId, setCurrentSchoolId] = useState<number>(() => {
    const stored = localStorage.getItem("academixy_school_id");
    return stored ? parseInt(stored) : 1;
  });

  const [availableSchools] = useState([
    { id: 1, name: "Greenwood Academy" },
    { id: 2, name: "Riverside High School" },
  ]);

  const [isLoading, setIsLoading] = useState(false);

  const isAuthenticated = !!user;
  const isDeveloper = user?.role === "developer";

  useEffect(() => {
    if (user) {
      localStorage.setItem("academixy_user", JSON.stringify(user));
      if (!isDeveloper) {
        setCurrentViewRole(user.role);
      }
    } else {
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
    setIsLoading(true);
    try {
      // Use real API authentication
      const response = await api.login(email, password);
      if (response.success && response.data?.user) {
        const apiUser: User = {
          id: response.data.user.id,
          email: response.data.user.email,
          first_name: response.data.user.first_name,
          last_name: response.data.user.last_name,
          role: response.data.user.role as UserRole,
          school_id: response.data.user.school_id,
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
      console.error("Login failed:", error);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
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

  const switchSchool = (schoolId: number) => {
    if (isDeveloper || user?.role === "master") {
      setCurrentSchoolId(schoolId);
      const school = availableSchools.find(s => s.id === schoolId);
      toast.success(`Switched to ${school?.name || "School " + schoolId}`);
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
      currentSchoolId,
      availableSchools,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
