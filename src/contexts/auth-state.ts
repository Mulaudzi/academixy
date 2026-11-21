import {createContext} from "react";
import type {SchoolType} from "@/lib/schoolProfile";
import type {SchoolBranding} from '@/lib/branding';
import type {SchoolCapabilities} from '@/lib/schoolProfile';
export type UserRole = "developer" | "owner" | "master" | "admin" | "teacher" | "student" | "parent" | "staff" | "driver";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  school_id?: number;
  school_name?: string;
  school_type?: SchoolType | null;
  branding?: SchoolBranding;
  capabilities?: SchoolCapabilities;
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
  refreshUser?: () => Promise<void>;
  currentSchoolId: number;
  availableSchools: { id: number; name: string; school_type: SchoolType | null }[];
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
