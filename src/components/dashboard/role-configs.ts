import { Code2, Shield, GraduationCap, Users, UserCog, Crown } from "lucide-react";
import type { UserRole } from "@/contexts/auth-state";

interface RoleConfig {
  label: string;
  icon: typeof Code2;
  color: string;
  description: string;
}

export const roleConfigs: Record<UserRole, RoleConfig> = {
  developer: { label: "Developer", icon: Code2, color: "bg-purple-500/10 text-purple-500 border-purple-500/20", description: "Full system access with dev tools" },
  owner: { label: "Owner", icon: Crown, color: "bg-rose-500/10 text-rose-500 border-rose-500/20", description: "Platform owner & business management" },
  master: { label: "Master", icon: Crown, color: "bg-amber-500/10 text-amber-500 border-amber-500/20", description: "Multi-school administrator" },
  admin: { label: "Admin", icon: Shield, color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20", description: "School administrator" },
  teacher: { label: "Teacher", icon: GraduationCap, color: "bg-blue-500/10 text-blue-500 border-blue-500/20", description: "Educator with class access" },
  student: { label: "Student", icon: Users, color: "bg-cyan-500/10 text-cyan-500 border-cyan-500/20", description: "Student portal access" },
  parent: { label: "Parent", icon: UserCog, color: "bg-pink-500/10 text-pink-500 border-pink-500/20", description: "Parent/Guardian portal" },
  driver: { label: "Driver", icon: UserCog, color: "bg-blue-500/10 text-blue-500", description: "Transport driver portal" },
  staff: { label: "Staff", icon: UserCog, color: "bg-orange-500/10 text-orange-500 border-orange-500/20", description: "Non-teaching staff portal" },
};
