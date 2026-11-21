import {createContext} from "react";
export type UserRole = "developer" | "owner" | "master" | "admin" | "teacher" | "student" | "parent" | "staff" | "driver";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  school_id?: number;
  avatar?: string;
}

export interface AuthContextType {
  user: User | null;
  currentViewRole: UserRole;
  isAuthenticated: boolean;
  isDeveloper: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  switchSchool: (schoolId: number) => Promise<void>;
  currentSchoolId: number;
  availableSchools: { id: number; name: string }[];
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
