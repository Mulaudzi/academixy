import { useState } from "react";
import { motion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  TrendingUp,
  ArrowRight,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

interface StudentAttendanceRecord {
  id: string;
  date: string;
  class: string;
  status: "present" | "absent" | "late" | "excused";
  remarks?: string;
  markedBy?: string;
}

interface AttendanceStats {
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  excusedDays: number;
  attendancePercentage: number;
}

const mockStudentAttendance: StudentAttendanceRecord[] = [
  { id: "1", date: "2024-01-22", class: "Mathematics", status: "present", markedBy: "Mr. Smith" },
  { id: "2", date: "2024-01-21", class: "Mathematics", status: "present", markedBy: "Mr. Smith" },
  { id: "3", date: "2024-01-20", class: "Mathematics", status: "absent", remarks: "Sick leave", markedBy: "Mr. Smith" },
  { id: "4", date: "2024-01-19", class: "Mathematics", status: "late", remarks: "Late arrival", markedBy: "Mr. Smith" },
  { id: "5", date: "2024-01-18", class: "Mathematics", status: "present", markedBy: "Mr. Smith" },
  { id: "6", date: "2024-01-17", class: "Mathematics", status: "excused", remarks: "Medical appointment", markedBy: "Mr. Smith" },
  { id: "7", date: "2024-01-16", class: "Mathematics", status: "present", markedBy: "Mr. Smith" },
  { id: "8", date: "2024-01-15", class: "Mathematics", status: "present", markedBy: "Mr. Smith" },
];

export const StudentAttendanceView = () => {
  const { toast } = useToast();
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const calculateStats = (): AttendanceStats => {
    const records = mockStudentAttendance;
    const totalDays = records.length;
    const presentDays = records.filter((r) => r.status === "present").length;
    const absentDays = records.filter((r) => r.status === "absent").length;
    const lateDays = records.filter((r) => r.status === "late").length;
    const excusedDays = records.filter((r) => r.status === "excused").length;
    const attendancePercentage = totalDays > 0
      ? Math.round(((presentDays + excusedDays) / totalDays) * 100)
      : 0;

    return {
      totalDays,
      presentDays,
      absentDays,
      lateDays,
      excusedDays,
      attendancePercentage,
    };
  };

  const stats = calculateStats();

  const getStatusIcon = (status: string) => {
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
        return null;
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      present: "bg-success/10 text-success border-success/20",
      absent: "bg-destructive/10 text-destructive border-destructive/20",
      late: "bg-warning/10 text-warning border-warning/20",
      excused: "bg-accent/10 text-accent border-accent/20",
    };
    return styles[status] || "bg-muted/10 text-muted-foreground border-muted/20";
  };

  const getStatusLabel = (status: string) => {
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  return (
    <DashboardLayout>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="space-y-6"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold">My Attendance</h1>
            <p className="text-muted-foreground">Track your attendance records</p>
          </div>
        </div>

        {/* Attendance Overview Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground font-medium">Attendance Rate</p>
                <div className="flex items-baseline gap-2">
                  <p className="text-2xl font-display font-bold">{stats.attendancePercentage}%</p>
                  <TrendingUp className="w-4 h-4 text-success" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground font-medium">Total Days</p>
                <p className="text-2xl font-display font-bold">{stats.totalDays}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-success flex-shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Present</p>
                <p className="text-xl font-display font-bold">{stats.presentDays}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <XCircle className="w-6 h-6 text-destructive flex-shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Absent</p>
                <p className="text-xl font-display font-bold">{stats.absentDays}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <Clock className="w-6 h-6 text-warning flex-shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Late</p>
                <p className="text-xl font-display font-bold">{stats.lateDays}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Attendance History */}
        <Card className="border-border">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Attendance History</CardTitle>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-2 rounded-md border border-border bg-background text-sm"
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className="border border-border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 border-border hover:bg-muted/50">
                    <TableHead className="text-xs font-semibold">Date</TableHead>
                    <TableHead className="text-xs font-semibold">Class</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold">Remarks</TableHead>
                    <TableHead className="text-xs font-semibold">Marked By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockStudentAttendance.map((record, index) => (
                    <motion.tr
                      key={record.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="border-border hover:bg-muted/30 transition-colors"
                    >
                      <TableCell className="py-3 text-sm font-medium">
                        {new Date(record.date).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </TableCell>
                      <TableCell className="py-3 text-sm">{record.class}</TableCell>
                      <TableCell className="py-3">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(record.status)}
                          <Badge
                            variant="outline"
                            className={`${getStatusBadge(record.status)} border`}
                          >
                            {getStatusLabel(record.status)}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="py-3 text-sm text-muted-foreground">
                        {record.remarks || "-"}
                      </TableCell>
                      <TableCell className="py-3 text-sm text-muted-foreground">
                        {record.markedBy}
                      </TableCell>
                    </motion.tr>
                  ))}
                </TableBody>
              </Table>
            </div>

            {mockStudentAttendance.length === 0 && (
              <div className="text-center py-8">
                <Calendar className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                <p className="text-muted-foreground">No attendance records found</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Insights */}
        <Card className="border-border bg-gradient-to-br from-primary/5 to-accent/5">
          <CardHeader>
            <CardTitle>Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <ArrowRight className="w-5 h-5 text-primary mt-1 flex-shrink-0" />
                <div>
                  <p className="font-medium text-sm">Strong Attendance</p>
                  <p className="text-xs text-muted-foreground">
                    Your attendance rate is {stats.attendancePercentage}%, which is excellent. Keep it up!
                  </p>
                </div>
              </div>
              {stats.absentDays > 2 && (
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-warning mt-1 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Review Absences</p>
                    <p className="text-xs text-muted-foreground">
                      You have {stats.absentDays} absences. Ensure they are properly documented.
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-success mt-1 flex-shrink-0" />
                <div>
                  <p className="font-medium text-sm">Punctuality</p>
                  <p className="text-xs text-muted-foreground">
                    You have {stats.lateDays} late arrivals. Aim to arrive on time.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </DashboardLayout>
  );
};

export default StudentAttendanceView;
