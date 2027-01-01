import '@/components/core/collections.css'
import { trackWorkspace } from '@/lib/rememberWorkspace';
import {GuideSpotlight} from '@/components/help/GuidedHelp'
import {useProfileAvatar} from '@/hooks/useProfileAvatar';
import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Menu,
  X,
  User,
  LogOut,
  MessageSquare,
  Moon,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RoleSwitcher } from "./RoleSwitcher";
import { roleConfigs } from "./role-configs";
import { SchoolTestRoleSwitcher } from "./SchoolTestRoleSwitcher";
import { NotificationDropdown } from "./NotificationDropdown";
import { useAuth } from "@/contexts/AuthContext";
import { menuForSession } from "@/config/roleMenuConfig";
import { canAct, canOpen } from "@/config/navigationAccess";
import { PhoneDock, WorkspaceMenu } from "./WorkspaceMenu";
import { WorkspaceSearch } from "./WorkspaceSearch";
import ChatPanelWithPolling from "@/components/chat/ChatPanelWithPolling";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";
import {PageHelpButton} from '@/components/help/PageHelpButton';
import api from '@/lib/api';
import { toast } from 'sonner';

interface DashboardLayoutProps {
  children: ReactNode;
}

function SidebarLogo({ logo }: { logo?: string | null }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary p-1">
      {logo && !failed ? (
        <img
          src={logo}
          alt="School logo"
          referrerPolicy="no-referrer"
          className="h-full w-full rounded bg-white object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <AcademixyIcon className="h-full w-full" decorative />
      )}
    </div>
  );
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [focusedThread,setFocusedThread] = useState<number>();
  useEffect(()=>{
    const open=(event: Event)=>{
      const thread = (event as CustomEvent<number>).detail;
      setFocusedThread(Number.isSafeInteger(thread) && thread > 0 ? thread : undefined);
      setChatOpen(true);
    };
    window.addEventListener('academixy:open-chat',open);
    return()=>window.removeEventListener('academixy:open-chat',open);
  },[]);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('theme-mode');
      if (stored === 'dark') return true;
      if (stored === 'light') return false;
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });
  const location = useLocation();
  
  const { user, currentViewRole, isDeveloper, logout, switchRole, currentSchoolId, availableSchools, switchSchool, isLoading } = useAuth();
  const profileAvatar = useProfileAvatar(user?.id, user?.avatar, String(currentSchoolId));
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const [schoolEntryPending, setSchoolEntryPending] = useState(false);
  const ownerSchools = user?.role === 'owner' && !user.school_test_role_active
    ? user.open_admin_schools ?? availableSchools.filter(school => school.can_open_as_admin)
    : [];

  async function changeOwnerWorkspace(schoolId?: number) {
    if (schoolEntryPending) return;
    setSchoolEntryPending(true);
    try {
      if (schoolId) await api.openOwnerSchool(schoolId);
      else await api.closeOwnerSchool();
      if (user) trackWorkspace(user.id, schoolId ?? null);
      if (!schoolId) window.location.replace('/dashboard');
      else if (window.location.pathname === '/dashboard' && !window.location.search) window.location.reload();
      else window.location.replace('/dashboard');
    } catch (error) {
      setSchoolEntryPending(false);
      toast.error(error instanceof Error ? error.message : 'School workspace could not be opened.');
    }
  }


  const schoolBrandName = user && !user.platform_owner_workspace && user.role !== 'developer'
    ? user.school_name || 'Academixy' : 'Academixy';
  const schoolLogo = !user?.platform_owner_workspace && user?.role !== 'developer' ? user?.branding?.logo : undefined;
  const menuItems = menuForSession(isLoading ? null : user);
  const canChat = !isLoading && canAct(user, 'chat:read');

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    if (newMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme-mode', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme-mode', 'light');
    }
  };

  const handleRoleChange = (role: typeof currentViewRole) => {
    switchRole(role);
  };

  if (isLoading || !user) return <main role="status" className="p-6">Loading workspace…</main>;
  const CurrentRoleIcon = roleConfigs[currentViewRole]?.icon || User;

  return (
    <div className="school-workspace min-h-screen bg-background" data-level={user?.role==='student' ? user.school_type : 'staff'}>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 z-40 h-screen transition-all duration-300 hidden lg:block",
          sidebarOpen ? "w-64" : "w-20"
        )}
      >
        <div className="h-full bg-sidebar flex flex-col border-r border-sidebar-border">
          {/* Logo */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border">
            <Link to="/dashboard" aria-label={schoolBrandName + " home"} className="flex min-w-0 items-center gap-3">
              <SidebarLogo key={schoolLogo} logo={schoolLogo} />
              {sidebarOpen && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="truncate text-lg font-medium text-sidebar-foreground"
                >
                  {schoolBrandName}
                </motion.span>
              )}
            </Link>
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
            >
              <Menu className="w-5 h-5" />
            </Button>
          </div>

          {/* Navigation */}
          <WorkspaceMenu items={menuItems} pathname={(location.pathname === '/guymhan' ? '/dashboard' : location.pathname) + location.search + location.hash}
            labelsVisible={sidebarOpen} />

          {/* Logout */}
          <div className="p-4 border-t border-sidebar-border">
            <button
              onClick={logout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors"
            >
              <LogOut className="w-5 h-5 flex-shrink-0" />
              {sidebarOpen && <span className="text-sm font-medium">Logout</span>}
            </button>
            {sidebarOpen && schoolBrandName !== "Academixy" && <p className="px-3 pt-2 text-xs text-sidebar-foreground/70">Powered by Academixy</p>}
          </div>
        </div>
      </aside>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-foreground/50 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            className="fixed top-0 left-0 z-50 h-screen w-64 bg-sidebar lg:hidden"
          >
            <div className="h-full flex flex-col border-r border-sidebar-border">
              <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border">
                <Link to="/dashboard" aria-label={schoolBrandName + " home"} className="flex items-center gap-3">
                  <SidebarLogo key={schoolLogo} logo={schoolLogo} />
                  <span className="truncate text-lg font-medium text-sidebar-foreground">
                    {schoolBrandName}
                  </span>
                </Link>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label="Close navigation"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sidebar-foreground/70"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <WorkspaceMenu items={menuItems} pathname={(location.pathname === '/guymhan' ? '/dashboard' : location.pathname) + location.search + location.hash}
                  labelsVisible onNavigate={() => setMobileMenuOpen(false)} />
              <div className="p-4 border-t border-sidebar-border">
                {schoolBrandName !== "Academixy" && <p className="mb-2 text-xs text-sidebar-foreground/80">Powered by Academixy</p>}
                <button
                  onClick={logout}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors"
                >
                  <LogOut className="w-5 h-5" />
                  <span className="text-sm font-medium">Logout</span>
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div
        className={cn(
          "min-h-screen",
          sidebarOpen ? "workspace-expanded" : "workspace-compact"
        )}
      >
        {/* Top Header - Material Design Style */}
        <header data-workspace-header className="sticky top-0 z-30 min-h-16 lg:h-16 bg-card border-b border-border shadow-elevation-1">
          <div className="min-h-16 flex flex-wrap items-center justify-between px-2 lg:px-6">
            {/* Mobile Menu Button */}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </Button>

            <WorkspaceSearch key={JSON.stringify([location.key, user?.id, user?.role, currentSchoolId, user?.school_test_role_active])} items={menuItems} />

            {/* Right Actions */}
            <div className="flex flex-wrap items-center gap-1 lg:gap-2">
              <PageHelpButton />
              {/* Developer Role Switcher */}
              <SchoolTestRoleSwitcher />
              <RoleSwitcher
                currentRole={currentViewRole}
                onRoleChange={handleRoleChange}
                isDeveloper={isDeveloper && !user?.school_test_role_active}
              />

              {/* Dark Mode Toggle */}
              <Button 
                variant="ghost" 
                size="icon"
                aria-label="Toggle appearance" onClick={toggleDarkMode}
                className="text-muted-foreground hover:text-foreground"
              >
                {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </Button>

              {/* Chat */}
              {canChat && !canOpen(user, '/dashboard/notifications') && <Button aria-label="School chat"
                variant="ghost" 
                size="icon" 
                className="relative"
                onClick={() => { setFocusedThread(undefined); setChatOpen(!chatOpen); }}
              >
                <MessageSquare className="w-5 h-5" />
              </Button>}

              {/* Notifications */}
              {canOpen(user, '/dashboard/notifications') && <NotificationDropdown
                onChat={canChat ? () => { setFocusedThread(undefined); setChatOpen(true); } : undefined}
                inbox={canOpen(user, '/dashboard/school-inbox')} />}

              {/* User Menu */}
              <div className="flex items-center gap-3 pl-3 border-l border-border">
                <div className="hidden sm:block text-right">
                  <p className="text-sm font-medium text-foreground">
                    {user?.first_name || roleConfigs[currentViewRole]?.label || "User"}
                  </p>
                  <p className="text-xs text-muted-foreground">{roleConfigs[currentViewRole]?.description}</p>
                </div>
                <div className={cn(
                  "w-10 h-10 overflow-hidden rounded-full flex items-center justify-center",
                  isDeveloper ? "bg-info/20" : "bg-primary"
                )}>
                  {profileAvatar && profileAvatar !== failedAvatar
                    ? <img src={profileAvatar} alt="Your profile picture" className="h-full w-full object-cover"
                        onError={() => setFailedAvatar(profileAvatar)} />
                    : <CurrentRoleIcon className={cn(
                    "w-5 h-5",
                    isDeveloper ? "text-info" : "text-primary-foreground"
                  )} />}
                </div>
              </div>
            </div>
          </div>
        </header>

        {user && <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 text-sm lg:px-6">
          {user.platform_owner_workspace ? <span className="font-medium">Platform workspace · Academixy</span>
            : <span id="school-workspace-label" className="font-medium">School workspace</span>}
          {!user.platform_owner_workspace && (availableSchools.length > 1 && !user.school_test_role_active ? (
            <select
              aria-labelledby="school-workspace-label"
              className="max-w-full rounded-md border bg-background px-2 py-1.5"
              disabled={isLoading}
              value={currentSchoolId}
              onChange={event => void switchSchool(Number(event.target.value))}
            >
              {availableSchools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
            </select>
          ) : <span className="text-muted-foreground">{availableSchools[0]?.id === currentSchoolId ? availableSchools[0].name : user.school_name}</span>)}
          {ownerSchools.length > 0 && <label className="flex min-w-0 flex-wrap items-center gap-2">
            <span>Open a school</span>
            <select id="open-school" className="max-w-xs rounded-md border bg-background px-2 py-1.5"
              disabled={schoolEntryPending} value="" onChange={event => void changeOwnerWorkspace(Number(event.target.value))}>
              <option value="" disabled>Choose a school</option>
              {ownerSchools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
            </select>
          </label>}
          {user.owner_school_workspace_active && <Button size="sm" variant="outline" disabled={schoolEntryPending}
            onClick={() => void changeOwnerWorkspace()}>Return to platform</Button>}
        </div>}

        {/* Page Content */}
        <main className="min-w-0 p-4 pb-28 lg:px-6 lg:pt-6">
          {user.school_test_role_active && !user.school_test_workspace_active && <p role="status" className="mb-4 rounded-md border bg-muted p-3">Read-only school test role · Changes are disabled.</p>}
          {location.state?.workspaceAccessDenied && <p role="alert" className="mb-4 rounded-md border bg-muted p-3 text-sm">Your current school role cannot open that page.</p>}
          <GuideSpotlight/>{children}
        </main>

        <PhoneDock items={menuItems} pathname={location.pathname+location.search+location.hash} more={()=>setMobileMenuOpen(true)}/>
        {/* Chat Panel */}
        {canChat && <ChatPanelWithPolling key={JSON.stringify([user?.id, currentSchoolId, user?.role])} initialThread={focusedThread} isOpen={chatOpen} onClose={() => setChatOpen(false)} />}
      </div>
    </div>
  );
}
