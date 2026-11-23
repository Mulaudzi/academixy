import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  Menu,
  X,
  Search,
  User,
  LogOut,
  MessageSquare,
  Moon,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { RoleSwitcher } from "./RoleSwitcher";
import { roleConfigs } from "./role-configs";
import { NotificationDropdown } from "./NotificationDropdown";
import { useAuth } from "@/contexts/AuthContext";
import { getMenuItemsForRole } from "@/config/roleMenuConfig";
import ChatPanelWithPolling from "@/components/chat/ChatPanelWithPolling";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";
import {PageHelpButton} from '@/components/help/PageHelpButton';

interface DashboardLayoutProps {
  children: ReactNode;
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
  const navigate = useNavigate();
  
  const { user, currentViewRole, isDeveloper, logout, switchRole, currentSchoolId, availableSchools } = useAuth();

  // Get menu items based on current view role
  const schoolType = availableSchools.find(school => school.id === currentSchoolId)?.school_type ?? user?.school_type;
  const menuItems = getMenuItemsForRole(currentViewRole, schoolType, user?.capabilities);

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

  const isActive = (href: string) => location.pathname === href;
  const isParentActive = (children: { href: string }[]) =>
    children?.some((child) => location.pathname === child.href);

  const handleLogout = () => {
    logout();
    navigate("/login");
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
            <Link to="/dashboard" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center p-1 flex-shrink-0">
                <AcademixyIcon className="w-full h-full" decorative />
              </div>
              {user?.branding?.logo&&<img src={user.branding.logo} alt="School logo" referrerPolicy="no-referrer" className="h-9 w-9 rounded object-contain bg-white" onError={event=>{event.currentTarget.hidden=true;}}/>}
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
          <nav className="flex-1 overflow-y-auto py-4 px-3">
            <ul className="space-y-1">
              {menuItems.map((item) => (
                <li key={item.label}>
                  {item.children ? (
                    <div>
                      <button
                        onClick={() => toggleMenu(item.label)}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
                          isParentActive(item.children)
                            ? "bg-sidebar-primary text-sidebar-primary-foreground"
                            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                        )}
                      >
                        <item.icon className="w-5 h-5 flex-shrink-0" />
                        {sidebarOpen && (
                          <>
                            <span className="flex-1 text-left text-sm font-medium">
                              {item.label}
                            </span>
                            <ChevronDown
                              className={cn(
                                "w-4 h-4 transition-transform",
                                expandedMenus.includes(item.label) && "rotate-180"
                              )}
                            />
                          </>
                        )}
                      </button>
                      <AnimatePresence>
                        {sidebarOpen && expandedMenus.includes(item.label) && (
                          <motion.ul
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden ml-4 mt-1 space-y-1"
                          >
                            {item.children.map((child) => (
                              <li key={child.href}>
                                <Link
                                  to={child.href}
                                  className={cn(
                                    "block px-3 py-2 rounded-lg text-sm transition-colors",
                                    isActive(child.href)
                                      ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                      : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                                  )}
                                >
                                  {child.label}
                                </Link>
                              </li>
                            ))}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>
                  ) : (
                    <Link
                      to={item.href!}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
                        isActive(item.href!)
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                      )}
                    >
                      <item.icon className="w-5 h-5 flex-shrink-0" />
                      {sidebarOpen && (
                        <span className="text-sm font-medium">{item.label}</span>
                      )}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {/* Logout */}
          <div className="p-4 border-t border-sidebar-border">
            <button
              onClick={handleLogout}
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
                <Link to="/dashboard" className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center p-1">
                    <AcademixyIcon className="w-full h-full" decorative />
                  </div>
                  {user?.branding?.logo&&<img src={user.branding.logo} alt="School logo" referrerPolicy="no-referrer" className="h-9 w-9 rounded object-contain bg-white" onError={event=>{event.currentTarget.hidden=true;}}/>}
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
              <nav className="flex-1 overflow-y-auto py-4 px-3">
                <ul className="space-y-1">
                  {menuItems.map((item) => (
                    <li key={item.label}>
                      {item.children ? (
                        <div>
                          <button
                            onClick={() => toggleMenu(item.label)}
                            className={cn(
                              "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
                              isParentActive(item.children)
                                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                                : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                            )}
                          >
                            <item.icon className="w-5 h-5" />
                            <span className="flex-1 text-left text-sm font-medium">
                              {item.label}
                            </span>
                            <ChevronDown
                              className={cn(
                                "w-4 h-4 transition-transform",
                                expandedMenus.includes(item.label) && "rotate-180"
                              )}
                            />
                          </button>
                          <AnimatePresence>
                            {expandedMenus.includes(item.label) && (
                              <motion.ul
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden ml-4 mt-1 space-y-1"
                              >
                                {item.children.map((child) => (
                                  <li key={child.href}>
                                    <Link
                                      to={child.href}
                                      onClick={() => setMobileMenuOpen(false)}
                                      className={cn(
                                        "block px-3 py-2 rounded-lg text-sm transition-colors",
                                        isActive(child.href)
                                          ? "bg-sidebar-accent text-sidebar-primary font-medium"
                                          : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                                      )}
                                    >
                                      {child.label}
                                    </Link>
                                  </li>
                                ))}
                              </motion.ul>
                            )}
                          </AnimatePresence>
                        </div>
                      ) : (
                        <Link
                          to={item.href!}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
                            isActive(item.href!)
                              ? "bg-sidebar-primary text-sidebar-primary-foreground"
                              : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                          )}
                        >
                          <item.icon className="w-5 h-5" />
                          <span className="text-sm font-medium">{item.label}</span>
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="p-4 border-t border-sidebar-border">
                <button
                  onClick={handleLogout}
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
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </Button>

            {/* Search */}
            <div className="hidden md:flex items-center flex-1 max-w-md">
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search students, classes, reports..."
                  className="pl-10 bg-muted/50 border-0 focus-visible:ring-1"
                />
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2">
              <PageHelpButton />
              {/* Developer Role Switcher */}
              <RoleSwitcher
                currentRole={currentViewRole}
                onRoleChange={handleRoleChange}
                isDeveloper={isDeveloper}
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
              <Button 
                variant="ghost" 
                size="icon" 
                className="relative"
                onClick={() => setChatOpen(!chatOpen)}
              >
                <MessageSquare className="w-5 h-5" />
              </Button>

              {/* Notifications */}
              <NotificationDropdown />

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

        {/* Page Content */}
        <main className="p-4 lg:p-6">{children}</main>

        {/* Chat Panel */}
        <ChatPanelWithPolling isOpen={chatOpen} onClose={() => setChatOpen(false)} />
      </div>
    </div>
  );
}
