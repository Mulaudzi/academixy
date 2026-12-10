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
import { activeMenuGroups, WorkspaceMenu } from "./WorkspaceMenu";
import { WorkspaceSearch } from "./WorkspaceSearch";
import ChatPanelWithPolling from "@/components/chat/ChatPanelWithPolling";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";
import {PageHelpButton} from '@/components/help/PageHelpButton';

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
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  useEffect(()=>{const open=()=>setChatOpen(true);window.addEventListener('academixy:open-chat',open);return()=>window.removeEventListener('academixy:open-chat',open);},[]);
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

  const menuItems = menuForSession(isLoading ? null : user);
  const activeGroups = activeMenuGroups(menuItems, location.pathname).join('\u001f');
  useEffect(() => {
    if (!activeGroups) return;
    setExpandedMenus(previous => [...new Set([...previous, ...activeGroups.split('\u001f')])]);
  }, [activeGroups]);
  const canChat = !isLoading && canAct(user, 'chat:read');

  const toggleMenu = (label: string) => {
    setExpandedMenus((prev) =>
      prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]
    );
  };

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

  const CurrentRoleIcon = roleConfigs[currentViewRole]?.icon || User;

  return (
    <div className="min-h-screen bg-background">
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
            <Link to="/dashboard" aria-label="Academixy dashboard" className="flex items-center gap-3">
              <SidebarLogo key={user?.branding?.logo} logo={user?.branding?.logo} />
              {sidebarOpen && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-lg font-medium text-sidebar-foreground"
                >
                  Academixy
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
          <WorkspaceMenu items={menuItems} pathname={location.pathname} expanded={expandedMenus}
            labelsVisible={sidebarOpen} toggle={id => { if (!sidebarOpen) setSidebarOpen(true); toggleMenu(id); }} />

          {/* Logout */}
          <div className="p-4 border-t border-sidebar-border">
            <button
              onClick={logout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors"
            >
              <LogOut className="w-5 h-5 flex-shrink-0" />
              {sidebarOpen && <span className="text-sm font-medium">Logout</span>}
            </button>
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
                <Link to="/dashboard" aria-label="Academixy dashboard" className="flex items-center gap-3">
                  <SidebarLogo key={user?.branding?.logo} logo={user?.branding?.logo} />
                  <span className="text-lg font-medium text-sidebar-foreground">
                    Academixy
                  </span>
                </Link>
                <Button
                  variant="ghost"
                  size="iconSm"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sidebar-foreground/70"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <WorkspaceMenu items={menuItems} pathname={location.pathname} expanded={expandedMenus}
                  labelsVisible toggle={toggleMenu} onNavigate={() => setMobileMenuOpen(false)} />
              <div className="p-4 border-t border-sidebar-border">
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
          "transition-all duration-300 min-h-screen",
          sidebarOpen ? "lg:ml-64" : "lg:ml-20"
        )}
      >
        {/* Top Header - Material Design Style */}
        <header className="sticky top-0 z-30 h-16 bg-card border-b border-border shadow-elevation-1">
          <div className="h-full flex items-center justify-between px-4 lg:px-6">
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

            <WorkspaceSearch key={location.key} items={menuItems} />

            {/* Right Actions */}
            <div className="flex items-center gap-2">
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
                onClick={toggleDarkMode}
                className="text-muted-foreground hover:text-foreground"
              >
                {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </Button>

              {/* Chat */}
              {canChat && <Button aria-label="School chat"
                variant="ghost" 
                size="icon" 
                className="relative"
                onClick={() => setChatOpen(!chatOpen)}
              >
                <MessageSquare className="w-5 h-5" />
              </Button>}

              {/* Notifications */}
              {canOpen(user, '/dashboard/notifications') && <NotificationDropdown />}

              {/* User Menu */}
              <div className="flex items-center gap-3 pl-3 border-l border-border">
                <div className="hidden sm:block text-right">
                  <p className="text-sm font-medium text-foreground">
                    {user?.first_name || roleConfigs[currentViewRole]?.label || "User"}
                  </p>
                  <p className="text-xs text-muted-foreground">{roleConfigs[currentViewRole]?.description}</p>
                </div>
                <div className={cn(
                  "w-10 h-10 rounded-full flex items-center justify-center",
                  isDeveloper ? "bg-info/20" : "bg-primary"
                )}>
                  <CurrentRoleIcon className={cn(
                    "w-5 h-5",
                    isDeveloper ? "text-info" : "text-primary-foreground"
                  )} />
                </div>
              </div>
            </div>
          </div>
        </header>

        {user && <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 text-sm lg:px-6">
          <span id="school-workspace-label" className="font-medium">School workspace</span>
          {availableSchools.length > 1 && !user.school_test_role_active ? (
            <select
              aria-labelledby="school-workspace-label"
              className="max-w-full rounded-md border bg-background px-2 py-1.5"
              disabled={isLoading}
              value={currentSchoolId}
              onChange={event => void switchSchool(Number(event.target.value))}
            >
              {availableSchools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
            </select>
          ) : <span className="text-muted-foreground">{availableSchools[0]?.id === currentSchoolId ? availableSchools[0].name : user.school_name}</span>}
        </div>}

        {/* Page Content */}
        <main className="p-4 lg:p-6">
          {user?.school_test_role_active && <p role="status" className="mb-4 rounded-md border bg-muted p-3 text-sm">
            {user.school_test_workspace_active ? 'School test role' : 'Read-only school test role'} · {roleConfigs[user.role].label}
            {user.school_test_workspace_active && ' · Changes save in this test school.'}
          </p>}
          {location.state?.workspaceAccessDenied && <p role="alert" className="mb-4 rounded-md border bg-muted p-3 text-sm">Your current school role cannot open that page.</p>}
          {children}
        </main>

        {/* Chat Panel */}
        {canChat && <ChatPanelWithPolling isOpen={chatOpen} onClose={() => setChatOpen(false)} />}
      </div>
    </div>
  );
}
