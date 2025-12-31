import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  BookOpen,
  Calendar,
  FileText,
  CreditCard,
  MessageSquare,
  BarChart3,
  Settings,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Bell,
  Search,
  User,
  Bus,
  Heart,
  Library,
  Shield,
  CalendarDays,
  UserCheck,
  Wallet,
  Mail,
  Send,
  FileBarChart,
  TrendingUp,
  Award,
  Briefcase,
  UserPlus,
  DollarSign,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { RoleSwitcher, UserRole, roleConfigs } from "./RoleSwitcher";

interface DashboardLayoutProps {
  children: ReactNode;
}

const menuItems = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
  {
    icon: Users,
    label: "People",
    children: [
      { label: "Students", href: "/dashboard/students" },
      { label: "Teachers", href: "/dashboard/teachers" },
      { label: "Parents", href: "/dashboard/parents" },
      { label: "Staff", href: "/dashboard/staff" },
    ],
  },
  { icon: UserPlus, label: "Admissions", href: "/dashboard/admissions" },
  {
    icon: BookOpen,
    label: "Academics",
    children: [
      { label: "Classes", href: "/dashboard/classes" },
      { label: "Subjects", href: "/dashboard/subjects" },
      { label: "Timetable", href: "/dashboard/timetable" },
      { label: "Exams", href: "/dashboard/exams" },
      { label: "Grades", href: "/dashboard/grades" },
      { label: "Assignments", href: "/dashboard/assignments" },
    ],
  },
  { icon: FileText, label: "Attendance", href: "/dashboard/attendance" },
  {
    icon: CreditCard,
    label: "Finance",
    children: [
      { label: "Fee Structures", href: "/dashboard/fees" },
      { label: "Invoices", href: "/dashboard/invoices" },
      { label: "Payments", href: "/dashboard/payments" },
      { label: "Payroll", href: "/dashboard/payroll" },
      { label: "Accounting Ledger", href: "/dashboard/accounting" },
    ],
  },
  {
    icon: MessageSquare,
    label: "Communication",
    children: [
      { label: "Templates", href: "/dashboard/templates" },
      { label: "Bulk Messaging", href: "/dashboard/bulk-messaging" },
      { label: "Notification Logs", href: "/dashboard/notification-logs" },
    ],
  },
  {
    icon: Award,
    label: "Campus Life",
    children: [
      { label: "Library", href: "/dashboard/library" },
      { label: "Transport", href: "/dashboard/transport" },
      { label: "Events", href: "/dashboard/events" },
      { label: "Health Records", href: "/dashboard/health" },
      { label: "Discipline", href: "/dashboard/discipline" },
    ],
  },
  {
    icon: TrendingUp,
    label: "Advanced",
    children: [
      { label: "Alumni", href: "/dashboard/alumni" },
      { label: "Reports", href: "/dashboard/reports" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
  { icon: Settings, label: "Settings", href: "/dashboard/settings" },
];

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [currentRole, setCurrentRole] = useState<UserRole>("admin");
  const [isDeveloper, setIsDeveloper] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const devMode = localStorage.getItem("isDeveloper") === "true";
    setIsDeveloper(devMode);
    if (devMode) {
      setCurrentRole("developer");
    }
  }, []);

  const handleRoleChange = (role: UserRole) => {
    setCurrentRole(role);
  };

  const toggleMenu = (label: string) => {
    setExpandedMenus((prev) =>
      prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]
    );
  };

  const isActive = (href: string) => location.pathname === href;
  const isParentActive = (children: { href: string }[]) =>
    children?.some((child) => location.pathname === child.href);

  const handleLogout = () => {
    localStorage.removeItem("isDeveloper");
    navigate("/login");
  };

  const CurrentRoleIcon = roleConfigs[currentRole].icon;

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
          <div className="h-20 flex items-center justify-between px-4 border-b border-sidebar-border">
            <Link to="/dashboard" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sidebar-primary flex items-center justify-center flex-shrink-0">
                <GraduationCap className="w-6 h-6 text-sidebar-primary-foreground" />
              </div>
              {sidebarOpen && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="font-display text-xl font-bold text-sidebar-foreground"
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
                                      ? "bg-sidebar-accent text-accent"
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
              <div className="h-20 flex items-center justify-between px-4 border-b border-sidebar-border">
                <Link to="/dashboard" className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sidebar-primary flex items-center justify-center">
                    <GraduationCap className="w-6 h-6 text-sidebar-primary-foreground" />
                  </div>
                  <span className="font-display text-xl font-bold text-sidebar-foreground">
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
                                          ? "bg-sidebar-accent text-accent"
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
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-20 bg-card/80 backdrop-blur-lg border-b border-border">
          <div className="h-full flex items-center justify-between px-4 lg:px-8">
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
            <div className="flex items-center gap-3">
              {/* Developer Role Switcher */}
              <RoleSwitcher
                currentRole={currentRole}
                onRoleChange={handleRoleChange}
                isDeveloper={isDeveloper}
              />

              {/* Notifications */}
              <Button variant="ghost" size="icon" className="relative">
                <Bell className="w-5 h-5" />
                <span className="absolute top-2 right-2 w-2 h-2 bg-destructive rounded-full" />
              </Button>

              {/* User Menu */}
              <div className="flex items-center gap-3 pl-3 border-l border-border">
                <div className="hidden sm:block text-right">
                  <p className="text-sm font-medium text-foreground">
                    {isDeveloper ? "Developer" : roleConfigs[currentRole].label} User
                  </p>
                  <p className="text-xs text-muted-foreground">{roleConfigs[currentRole].description}</p>
                </div>
                <div className={cn(
                  "w-10 h-10 rounded-full flex items-center justify-center",
                  isDeveloper ? "bg-purple-500/20" : "bg-gradient-hero"
                )}>
                  <CurrentRoleIcon className={cn(
                    "w-5 h-5",
                    isDeveloper ? "text-purple-500" : "text-primary-foreground"
                  )} />
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}