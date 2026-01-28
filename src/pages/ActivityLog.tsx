import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Search,
  Filter,
  Calendar,
  User,
  Clock,
  FileText,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";

interface ActivityLog {
  entity_code: string;
  timestamp: string;
  user: string;
  userRole: string;
  action: string;
  module: string;
  details: string;
  ipAddress?: string;
}

const mockActivityLogs: ActivityLog[] = [
  { id: "1", timestamp: "2024-03-15 14:32:15", user: "Admin User", userRole: "admin", action: "Created", module: "Students", details: "Added new student: Sarah Johnson (STU001)" },
  { id: "2", timestamp: "2024-03-15 14:28:00", user: "Teacher Demo", userRole: "teacher", action: "Updated", module: "Grades", details: "Updated grades for Grade 10A Mathematics" },
  { id: "3", timestamp: "2024-03-15 14:15:30", user: "Admin User", userRole: "admin", action: "Deleted", module: "Events", details: "Removed cancelled event: Sports Day" },
  { id: "4", timestamp: "2024-03-15 13:45:00", user: "Developer", userRole: "developer", action: "System", module: "Database", details: "Database backup completed successfully" },
  { id: "5", timestamp: "2024-03-15 13:30:00", user: "Staff User", userRole: "staff", action: "Created", module: "Invoices", details: "Generated 45 invoices for Term 2 fees" },
  { id: "6", timestamp: "2024-03-15 12:00:00", user: "Teacher Demo", userRole: "teacher", action: "Updated", module: "Attendance", details: "Marked attendance for Grade 10A - 32 students" },
  { id: "7", timestamp: "2024-03-15 11:30:00", user: "Admin User", userRole: "admin", action: "Created", module: "Classes", details: "Created new class: Grade 12B" },
  { id: "8", timestamp: "2024-03-15 10:15:00", user: "Developer", userRole: "developer", action: "System", module: "Settings", details: "Updated notification settings" },
  { id: "9", timestamp: "2024-03-14 16:45:00", user: "Parent Demo", userRole: "parent", action: "Viewed", module: "Grades", details: "Viewed report card for James Johnson" },
  { id: "10", timestamp: "2024-03-14 15:30:00", user: "Student Demo", userRole: "student", action: "Submitted", module: "Assignments", details: "Submitted Mathematics Assignment 3" },
  { id: "11", timestamp: "2024-03-14 14:00:00", user: "Admin User", userRole: "admin", action: "Updated", module: "Teachers", details: "Updated teacher profile: Dr. Thabo Mokoena" },
  { id: "12", timestamp: "2024-03-14 12:30:00", user: "Staff User", userRole: "staff", action: "Created", module: "Transport", details: "Added new route: Northern Suburbs" },
  { id: "13", timestamp: "2024-03-14 11:00:00", user: "Teacher Demo", userRole: "teacher", action: "Created", module: "Assignments", details: "Created new assignment: Essay on Climate Change" },
  { id: "14", timestamp: "2024-03-14 09:30:00", user: "Developer", userRole: "developer", action: "System", module: "Security", details: "Security audit completed - no issues found" },
  { id: "15", timestamp: "2024-03-13 16:00:00", user: "Admin User", userRole: "admin", action: "Exported", module: "Reports", details: "Exported attendance report for March 2024" },
];

const modules = ["All", "Students", "Teachers", "Classes", "Grades", "Attendance", "Invoices", "Events", "Assignments", "Settings", "Security", "Database", "Transport", "Reports"];
const actions = ["All", "Created", "Updated", "Deleted", "Viewed", "Exported", "Submitted", "System"];
const roles = ["All", "developer", "master", "admin", "teacher", "student", "parent", "staff"];

const ActivityLog = () => {
  const { currentViewRole } = useAuth();
  const navigate = useNavigate();
  const [logs, setLogs] = useState<ActivityLog[]>(mockActivityLogs);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [moduleFilter, setModuleFilter] = useState("All");
  const [actionFilter, setActionFilter] = useState("All");
  const [roleFilter, setRoleFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Filter logs
  const filteredLogs = logs.filter((log) => {
    const matchesSearch = 
      log.user.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.module.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesModule = moduleFilter === "All" || log.module === moduleFilter;
    const matchesAction = actionFilter === "All" || log.action === actionFilter;
    const matchesRole = roleFilter === "All" || log.userRole === roleFilter;
    
    let matchesDate = true;
    if (dateFrom) {
      matchesDate = matchesDate && log.timestamp >= dateFrom;
    }
    if (dateTo) {
      matchesDate = matchesDate && log.timestamp <= dateTo + " 23:59:59";
    }
    
    return matchesSearch && matchesModule && matchesAction && matchesRole && matchesDate;
  });

  // Pagination
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage);
  const paginatedLogs = filteredLogs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const response = await api.getRecentActivity(100);
      if (response.success && Array.isArray(response.data)) {
        // Transform API data if available
        setLogs(response.data);
      }
    } catch (error) {
      // Use mock data as fallback
      console.log("Using mock activity data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const getActionColor = (action: string) => {
    switch (action) {
      case "Created": return "bg-success/10 text-success border-success/20";
      case "Updated": return "bg-primary/10 text-primary border-primary/20";
      case "Deleted": return "bg-destructive/10 text-destructive border-destructive/20";
      case "Viewed": return "bg-accent/10 text-accent border-accent/20";
      case "Exported": return "bg-warning/10 text-warning border-warning/20";
      case "Submitted": return "bg-success/10 text-success border-success/20";
      case "System": return "bg-muted text-muted-foreground";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "developer": return "default";
      case "admin": return "secondary";
      case "teacher": return "outline";
      default: return "outline";
    }
  };

  // Check access - only certain roles can view full activity log
  const allowedRoles = ["developer", "master", "admin", "teacher"];
  if (!allowedRoles.includes(currentViewRole)) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-[50vh]">
          <Card className="p-8 text-center">
            <Activity className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2">Access Restricted</h2>
            <p className="text-muted-foreground">You don't have permission to view the activity log.</p>
            <Button className="mt-4" onClick={() => navigate("/dashboard")}>
              Back to Dashboard
            </Button>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Activity Log</h1>
            <p className="text-muted-foreground font-body mt-1">
              View all system activity and audit trail
            </p>
          </div>
          <Button variant="outline" onClick={fetchLogs} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Activity className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{logs.length}</p>
                <p className="text-sm text-muted-foreground">Total Events</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                <FileText className="w-5 h-5 text-success" />
              </div>
              <div>
                <p className="text-2xl font-bold">{logs.filter(l => l.action === "Created").length}</p>
                <p className="text-sm text-muted-foreground">Created</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                <Clock className="w-5 h-5 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-bold">{logs.filter(l => l.action === "Updated").length}</p>
                <p className="text-sm text-muted-foreground">Updated</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                <User className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold">{new Set(logs.map(l => l.user)).size}</p>
                <p className="text-sm text-muted-foreground">Users</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by user, details, or module..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-muted-foreground" />
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-36"
                    placeholder="From"
                  />
                  <span className="text-muted-foreground">to</span>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-36"
                    placeholder="To"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <Select value={moduleFilter} onValueChange={setModuleFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Module" />
                </SelectTrigger>
                <SelectContent>
                  {modules.map((m) => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={actionFilter} onValueChange={setActionFilter}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Action" />
                </SelectTrigger>
                <SelectContent>
                  {actions.map((a) => (
                    <SelectItem key={a} value={a}>{a}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r} value={r}>{r === "All" ? "All Roles" : r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(searchTerm || moduleFilter !== "All" || actionFilter !== "All" || roleFilter !== "All" || dateFrom || dateTo) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchTerm("");
                    setModuleFilter("All");
                    setActionFilter("All");
                    setRoleFilter("All");
                    setDateFrom("");
                    setDateTo("");
                  }}
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Activity Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead className="hidden md:table-cell">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      No activity logs found matching your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedLogs.map((log) => (
                    <TableRow key={log.entity_code}>
                      <TableCell>
                        <div className="flex items-center gap-2 text-sm">
                          <Clock className="w-3 h-3 text-muted-foreground" />
                          <span className="font-mono">{log.timestamp}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-hero flex items-center justify-center text-primary-foreground text-xs">
                            {log.user.split(" ").map(n => n[0]).join("").slice(0, 2)}
                          </div>
                          <div>
                            <p className="font-medium text-sm">{log.user}</p>
                            <Badge variant={getRoleBadge(log.userRole)} className="text-xs">
                              {log.userRole}
                            </Badge>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={getActionColor(log.action)}>
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">{log.module}</span>
                      </TableCell>
                      <TableCell className="hidden md:table-cell max-w-xs">
                        <p className="text-sm text-muted-foreground truncate" title={log.details}>
                          {log.details}
                        </p>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filteredLogs.length)} of {filteredLogs.length} entries
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(currentPage - 1)}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-sm">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(currentPage + 1)}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default ActivityLog;
