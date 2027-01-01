import {createContext} from "react";
import type {SchoolType} from "@/lib/schoolProfile";
import type {SchoolBranding} from '@/lib/branding';
import type {SchoolCapabilities} from '@/lib/schoolProfile';
import type { NavigationAccess } from '@/config/navigationAccess';
export type UserRole = "developer" | "owner" | "master" | "admin" | "teacher" | "student" | "parent" | "staff" | "driver";

export interface AvailableSchool {
  id: number;
  name: string;
  school_type: SchoolType | null;
  can_open_as_admin?: boolean;
}

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  school_id?: number;
  school_name?: string;
  finance_pilot?: boolean;
  navigation?: NavigationAccess | null;
  school_test_roles?: UserRole[];
  school_test_role_active?: boolean;
  school_governance_owner?: boolean;
  owner_school_workspace_active?: boolean;
  platform_owner_workspace?: boolean;
  open_admin_schools?: AvailableSchool[];
  school_test_workspace_enabled?: boolean;
  school_test_workspace_active?: boolean;
  school_test_source_role?: UserRole | null;
  school_access_level?: "view" | "edit" | "full";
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
  availableSchools: AvailableSchool[];
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
