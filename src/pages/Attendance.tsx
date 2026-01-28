import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Users,
  BarChart3,
  Filter,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ExportDropdown } from "@/components/export/ExportDropdown";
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
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { StudentAttendanceView } from "@/components/dashboard/StudentAttendanceView";

interface AttendanceRecord {
  entity_code: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  class: string;
  date: string;
  status: "present" | "absent" | "late" | "excused";
  remarks?: string;
  markedBy?: string;
}

interface StudentAttendance {
  entity_code: string;
  studentId: string;
  name: string;
  class: string;
  status: "present" | "absent" | "late" | "excused" | "unmarked";
}

const classes = ["Grade 8A", "Grade 9A", "Grade 10A", "Grade 11A", "Grade 12A"];

const mockStudents: StudentAttendance[] = [
  { id: "1", studentId: "STU001", name: "Sarah Johnson", class: "Grade 10A", status: "unmarked" },
  { id: "2", studentId: "STU002", name: "Thabo Molefe", class: "Grade 10A", status: "unmarked" },
  { id: "3", studentId: "STU003", name: "Emma Van Der Berg", class: "Grade 10A", status: "unmarked" },
  { id: "4", studentId: "STU004", name: "Sipho Nkosi", class: "Grade 10A", status: "unmarked" },
  { id: "5", studentId: "STU005", name: "Anika Patel", class: "Grade 10A", status: "unmarked" },
  { id: "6", studentId: "STU006", name: "David Botha", class: "Grade 10A", status: "unmarked" },
  { id: "7", studentId: "STU007", name: "Nomsa Dlamini", class: "Grade 10A", status: "unmarked" },
  { id: "8", studentId: "STU008", name: "Michael Kruger", class: "Grade 10A", status: "unmarked" },
];

const mockAttendanceHistory: AttendanceRecord[] = [
  { id: "1", studentId: "STU001", studentName: "Sarah Johnson", studentCode: "STU001", class: "Grade 10A", date: "2024-01-15", status: "present", markedBy: "Dr. van der Berg" },
  { id: "2", studentId: "STU002", studentName: "Thabo Molefe", studentCode: "STU002", class: "Grade 10A", date: "2024-01-15", status: "present", markedBy: "Dr. van der Berg" },
  { id: "3", studentId: "STU003", studentName: "Emma Van Der Berg", studentCode: "STU003", class: "Grade 10A", date: "2024-01-15", status: "absent", remarks: "Sick", markedBy: "Dr. van der Berg" },
  { id: "4", studentId: "STU004", studentName: "Sipho Nkosi", studentCode: "STU004", class: "Grade 10A", date: "2024-01-15", status: "late", remarks: "Traffic", markedBy: "Dr. van der Berg" },
  { id: "5", studentId: "STU005", studentName: "Anika Patel", studentCode: "STU005", class: "Grade 10A", date: "2024-01-15", status: "present", markedBy: "Dr. van der Berg" },
];

const Attendance = () => {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [selectedClass, setSelectedClass] = useState<string>("Grade 10A");
  const [students, setStudents] = useState<StudentAttendance[]>(mockStudents);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const { toast } = useToast();

  // If user is a student, show student attendance view
  if (user?.role === "student") {
    return <StudentAttendanceView />;
  }

  // Otherwise show teacher/staff view

  const filteredStudents = students.filter((student) => {
    const matchesSearch = student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.studentId.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || student.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: students.length,
    present: students.filter((s) => s.status === "present").length,
    absent: students.filter((s) => s.status === "absent").length,
    late: students.filter((s) => s.status === "late").length,
    unmarked: students.filter((s) => s.status === "unmarked").length,
  };

  const markAttendance = (studentId: string, status: StudentAttendance["status"]) => {
    setStudents(students.map((s) => 
      s.id === studentId ? { ...s, status } : s
    ));
  };

  const markAllPresent = () => {
    setStudents(students.map((s) => ({ ...s, status: "present" as const })));
    toast({
      title: "Attendance Marked",
      description: "All students marked as present.",
    });
  };

  const saveAttendance = () => {
    const unmarked = students.filter((s) => s.status === "unmarked").length;
    if (unmarked > 0) {
      toast({
        title: "Incomplete Attendance",
        description: `${unmarked} students still unmarked.`,
        variant: "destructive",
      });
      return;
    }
    toast({
      title: "Attendance Saved",
      description: `Attendance for ${selectedClass} on ${selectedDate} has been saved.`,
    });
  };

  const getStatusIcon = (status: StudentAttendance["status"]) => {
    switch (status) {
      case "present":
        return <CheckCircle2 className="w-5 h-5 text-success" />;
      case "absent":
        return <XCircle className="w-5 h-5 text-destructive" />;
      case "late":
        return <Clock className="w-5 h-5 text-warning" />;
      case "excused":
        return <AlertCircle className="w-5 h-5 text-accent" />;
      default:
        return <div className="w-5 h-5 rounded-full border-2 border-muted-foreground/30" />;
    }
  };

  const getStatusBadge = (status: AttendanceRecord["status"]) => {
    const styles = {
      present: "bg-success/10 text-success border-success/20",
      absent: "bg-destructive/10 text-destructive border-destructive/20",
      late: "bg-warning/10 text-warning border-warning/20",
      excused: "bg-accent/10 text-accent border-accent/20",
    };
    return <Badge className={styles[status]}>{status}</Badge>;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Attendance</h1>
            <p className="text-muted-foreground font-body mt-1">
              Mark and manage student attendance records
            </p>
          </div>
          <div className="flex gap-3">
            <ExportDropdown 
              module="attendance" 
              data={students.map(s => ({
                studentId: s.studentId,
                name: s.name,
                class: s.class,
                date: selectedDate,
                status: s.status,
              }))} 
              filename="attendance_export" 
            />
            <Button variant="gold" onClick={saveAttendance}>
              Save Attendance
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <Users className="w-8 h-8 text-primary" />
              <div>
                <p className="text-xl font-display font-bold">{stats.total}</p>
                <p className="text-xs text-muted-foreground">Total</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <CheckCircle2 className="w-8 h-8 text-success" />
              <div>
                <p className="text-xl font-display font-bold">{stats.present}</p>
                <p className="text-xs text-muted-foreground">Present</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <XCircle className="w-8 h-8 text-destructive" />
              <div>
                <p className="text-xl font-display font-bold">{stats.absent}</p>
                <p className="text-xs text-muted-foreground">Absent</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <Clock className="w-8 h-8 text-warning" />
              <div>
                <p className="text-xl font-display font-bold">{stats.late}</p>
                <p className="text-xs text-muted-foreground">Late</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <AlertCircle className="w-8 h-8 text-muted-foreground" />
              <div>
                <p className="text-xl font-display font-bold">{stats.unmarked}</p>
                <p className="text-xs text-muted-foreground">Unmarked</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="mark" className="space-y-6">
          <TabsList>
            <TabsTrigger value="mark">Mark Attendance</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
          </TabsList>

          <TabsContent value="mark" className="space-y-6">
            {/* Filters */}
            <Card className="border-border">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <Input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-40"
                    />
                  </div>
                  <Select value={selectedClass} onValueChange={setSelectedClass}>
                    <SelectTrigger className="w-48">
                      <SelectValue placeholder="Select class" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map((cls) => (
                        <SelectItem key={cls} value={cls}>{cls}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="Search students..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Button variant="outline" onClick={markAllPresent}>
                    Mark All Present
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Attendance Marking */}
            <Card className="border-border">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead className="hidden sm:table-cell">ID</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStudents.map((student, index) => (
                      <motion.tr
                        key={student.entity_code}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.03 }}
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-hero flex items-center justify-center text-primary-foreground text-sm font-medium">
                              {student.name.split(" ").map(n => n[0]).join("")}
                            </div>
                            <span className="font-medium">{student.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell font-mono text-sm">
                          {student.studentId}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getStatusIcon(student.status)}
                            <span className="capitalize text-sm">{student.status}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant={student.status === "present" ? "default" : "outline"}
                              className={student.status === "present" ? "bg-success hover:bg-success/90" : ""}
                              onClick={() => markAttendance(student.id, "present")}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant={student.status === "absent" ? "default" : "outline"}
                              className={student.status === "absent" ? "bg-destructive hover:bg-destructive/90" : ""}
                              onClick={() => markAttendance(student.id, "absent")}
                            >
                              <XCircle className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant={student.status === "late" ? "default" : "outline"}
                              className={student.status === "late" ? "bg-warning hover:bg-warning/90" : ""}
                              onClick={() => markAttendance(student.id, "late")}
                            >
                              <Clock className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant={student.status === "excused" ? "default" : "outline"}
                              className={student.status === "excused" ? "bg-accent hover:bg-accent/90" : ""}
                              onClick={() => markAttendance(student.id, "excused")}
                            >
                              <AlertCircle className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </motion.tr>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history" className="space-y-6">
            <Card className="border-border">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Search records..." className="pl-10" />
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="present">Present</SelectItem>
                      <SelectItem value="absent">Absent</SelectItem>
                      <SelectItem value="late">Late</SelectItem>
                      <SelectItem value="excused">Excused</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden md:table-cell">Remarks</TableHead>
                      <TableHead className="hidden lg:table-cell">Marked By</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mockAttendanceHistory.map((record, index) => (
                      <motion.tr
                        key={record.entity_code}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.03 }}
                      >
                        <TableCell className="font-mono text-sm">{record.date}</TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{record.studentName}</p>
                            <p className="text-xs text-muted-foreground">{record.studentCode}</p>
                          </div>
                        </TableCell>
                        <TableCell>{record.class}</TableCell>
                        <TableCell>{getStatusBadge(record.status)}</TableCell>
                        <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                          {record.remarks || "-"}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-sm">
                          {record.markedBy}
                        </TableCell>
                      </motion.tr>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="reports" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="font-display text-lg flex items-center gap-2">
                    <BarChart3 className="w-5 h-5" />
                    Weekly Summary
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, i) => (
                      <div key={day} className="flex items-center gap-4">
                        <span className="w-10 text-sm text-muted-foreground">{day}</span>
                        <div className="flex-1 h-4 bg-muted rounded-full overflow-hidden flex">
                          <div 
                            className="bg-success h-full" 
                            style={{ width: `${85 + Math.random() * 10}%` }}
                          />
                          <div 
                            className="bg-warning h-full" 
                            style={{ width: `${3 + Math.random() * 2}%` }}
                          />
                          <div 
                            className="bg-destructive h-full" 
                            style={{ width: `${2 + Math.random() * 3}%` }}
                          />
                        </div>
                        <span className="text-sm font-medium w-12 text-right">
                          {Math.round(90 + Math.random() * 8)}%
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-4 mt-4 pt-4 border-t">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-success" />
                      <span className="text-xs text-muted-foreground">Present</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-warning" />
                      <span className="text-xs text-muted-foreground">Late</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-destructive" />
                      <span className="text-xs text-muted-foreground">Absent</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="font-display text-lg">Class Comparison</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {classes.map((cls) => {
                      const rate = 85 + Math.random() * 12;
                      return (
                        <div key={cls} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span>{cls}</span>
                            <span className="font-medium">{rate.toFixed(1)}%</span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${rate >= 95 ? 'bg-success' : rate >= 90 ? 'bg-accent' : rate >= 85 ? 'bg-warning' : 'bg-destructive'}`}
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Attendance;
