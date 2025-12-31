import { useState, useEffect, createContext, useContext } from "react";
import type { UserRole } from "@/components/dashboard/RoleSwitcher";

interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  schoolId?: string;
  avatar?: string;
}

interface AuthContextType {
  user: User | null;
  currentViewRole: UserRole;
  isDeveloper: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
}

const defaultUser: User = {
  id: "1",
  email: "developer@academixy.com",
  name: "Developer Admin",
  role: "developer",
  schoolId: "school-1",
};

export function useAuth() {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem("academixy_user");
    return stored ? JSON.parse(stored) : defaultUser;
  });

  const [currentViewRole, setCurrentViewRole] = useState<UserRole>(() => {
    const stored = localStorage.getItem("academixy_view_role");
    return (stored as UserRole) || user?.role || "admin";
  });

  const isDeveloper = user?.role === "developer";
  const isAuthenticated = !!user;

  useEffect(() => {
    if (user) {
      localStorage.setItem("academixy_user", JSON.stringify(user));
    } else {
      localStorage.removeItem("academixy_user");
    }
  }, [user]);

  useEffect(() => {
    localStorage.setItem("academixy_view_role", currentViewRole);
  }, [currentViewRole]);

  const login = async (email: string, password: string): Promise<boolean> => {
    // Mock login - in production, this would call PHP backend
    const mockUsers: Record<string, User> = {
      "developer@academixy.com": { id: "1", email: "developer@academixy.com", name: "Developer Admin", role: "developer" },
      "master@academixy.com": { id: "2", email: "master@academixy.com", name: "Master Admin", role: "master" },
      "admin@academixy.com": { id: "3", email: "admin@academixy.com", name: "School Admin", role: "admin" },
      "teacher@academixy.com": { id: "4", email: "teacher@academixy.com", name: "John Teacher", role: "teacher" },
      "student@academixy.com": { id: "5", email: "student@academixy.com", name: "Sarah Student", role: "student" },
      "parent@academixy.com": { id: "6", email: "parent@academixy.com", name: "Mary Parent", role: "parent" },
    };

    const foundUser = mockUsers[email.toLowerCase()];
    if (foundUser && password.length >= 4) {
      setUser(foundUser);
      setCurrentViewRole(foundUser.role);
      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
    setCurrentViewRole("admin");
    localStorage.removeItem("academixy_user");
    localStorage.removeItem("academixy_view_role");
  };

  const switchRole = (role: UserRole) => {
    if (isDeveloper) {
      setCurrentViewRole(role);
    }
  };

  return {
    user,
    currentViewRole,
    isDeveloper,
    isAuthenticated,
    login,
    logout,
    switchRole,
  };
}
