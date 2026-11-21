import { useState } from "react";
import { Check, ChevronDown, Code2, Shield, GraduationCap, Users, UserCog, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export type UserRole = "developer" | "owner" | "master" | "admin" | "teacher" | "student" | "parent" | "staff" | "driver";

interface RoleConfig {
  label: string;
  icon: typeof Code2;
  color: string;
  description: string;
}

const roleConfigs: Record<UserRole, RoleConfig> = {
  developer: {
    label: "Developer",
    icon: Code2,
    color: "bg-purple-500/10 text-purple-500 border-purple-500/20",
    description: "Full system access with dev tools",
  },
  owner: {
    label: "Owner",
    icon: Crown,
    color: "bg-rose-500/10 text-rose-500 border-rose-500/20",
    description: "Platform owner & business management",
  },
  master: {
    label: "Master",
    icon: Crown,
    color: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    description: "Multi-school administrator",
  },
  admin: {
    label: "Admin",
    icon: Shield,
    color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    description: "School administrator",
  },
  teacher: {
    label: "Teacher",
    icon: GraduationCap,
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    description: "Educator with class access",
  },
  student: {
    label: "Student",
    icon: Users,
    color: "bg-cyan-500/10 text-cyan-500 border-cyan-500/20",
    description: "Student portal access",
  },
  parent: {
    label: "Parent",
    icon: UserCog,
    color: "bg-pink-500/10 text-pink-500 border-pink-500/20",
    description: "Parent/Guardian portal",
  },
  driver: {label:'Driver',icon:UserCog,color:'bg-blue-500/10 text-blue-500',description:'Transport driver portal'},
  staff: {
    label: "Staff",
    icon: UserCog,
    color: "bg-orange-500/10 text-orange-500 border-orange-500/20",
    description: "Non-teaching staff portal",
  },
};

interface RoleSwitcherProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  isDeveloper: boolean;
}

export function RoleSwitcher({ currentRole, onRoleChange, isDeveloper }: RoleSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!isDeveloper) return null;

  const handleRoleSwitch = (role: UserRole) => {
    onRoleChange(role);
    setIsOpen(false);
    toast.success(`Switched to ${roleConfigs[role].label} view`, {
      description: "Dashboard and permissions updated for this role.",
    });
  };

  const CurrentIcon = roleConfigs[currentRole].icon;

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="gap-2 border-dashed border-purple-500/50 hover:border-purple-500 hover:bg-purple-500/5"
        >
          <Code2 className="w-4 h-4 text-purple-500" />
          <span className="text-xs font-medium">DEV MODE</span>
          <Badge variant="outline" className={roleConfigs[currentRole].color}>
            <CurrentIcon className="w-3 h-3 mr-1" />
            {roleConfigs[currentRole].label}
          </Badge>
          <ChevronDown className="w-3 h-3 ml-1" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-purple-500" />
          Switch Role View
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {(Object.keys(roleConfigs) as UserRole[]).map((role) => {
          const config = roleConfigs[role];
          const Icon = config.icon;
          const isSelected = role === currentRole;

          return (
            <DropdownMenuItem
              key={role}
              onClick={() => handleRoleSwitch(role)}
              className="flex items-center gap-3 py-3 cursor-pointer"
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${config.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium">{config.label}</p>
                <p className="text-xs text-muted-foreground">{config.description}</p>
              </div>
              {isSelected && <Check className="w-4 h-4 text-primary" />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <div className="px-2 py-2 text-xs text-muted-foreground">
          <p className="flex items-center gap-1">
            <Shield className="w-3 h-3" />
            Role switching is for testing only
          </p>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { roleConfigs };
