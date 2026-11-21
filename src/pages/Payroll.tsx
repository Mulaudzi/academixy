import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Download,
  DollarSign,
  Users,
  FileText,
  CheckCircle,
  Clock,
  AlertCircle,
  MoreVertical,
  Eye,
  Send,
  Printer,
  TrendingUp,
  TrendingDown,
  Calculator,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import api from "@/lib/api";

interface PayrollRecord {
  entity_code: string;
  employee_id: string;
  employee_name: string;
  employee_type: "teacher" | "staff";
  department: string;
  position: string;
  base_salary: number;
  allowances: { name: string; amount: number }[];
  deductions: { name: string; amount: number }[];
  gross_pay: number;
  net_pay: number;
  pay_period: string;
  pay_date: string;
  status: "pending" | "processing" | "paid" | "failed";
  bank_name: string;
  account_number: string;
}

interface PayrollPeriod {
  entity_code: string;
  name: string;
  start_date: string;
  end_date: string;
  pay_date: string;
  total_employees: number;
  total_gross: number;
  total_net: number;
  status: "draft" | "processing" | "completed";
}

interface PayrollStats {
  total_employees: number;
  total_gross: number;
  total_net: number;
  pending: number;
  processing: number;
  paid: number;
}

const Payroll = () => {
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [stats, setStats] = useState<PayrollStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<PayrollRecord | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isRunPayrollOpen, setIsRunPayrollOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [periodsRes, statsRes] = await Promise.all([
        api.getPayrollPeriods({ school_id: 1 }),
        api.getPayrollStats({ school_id: 1 })
      ]);

      if (periodsRes.success) {
        const periodsData = (periodsRes.data as PayrollPeriod[]) || [];
        setPeriods(periodsData);
        if (periodsData.length > 0) {
          setPeriodFilter((currentPeriod) => currentPeriod || periodsData[0].name);
        }
      }
      if (statsRes.success) {
        setStats(statsRes.data as PayrollStats);
      }
    } catch (error) {
      console.error("Failed to fetch payroll data:", error);
      toast.error("Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRecords = useCallback(async () => {
    try {
      const response = await api.getPayrollRecords({ period: periodFilter, school_id: 1 });
      if (response.success) {
        setRecords((response.data as PayrollRecord[]) || []);
      }
    } catch (error) {
      console.error("Failed to fetch payroll records:", error);
    }
  }, [periodFilter]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (periodFilter) {
      void fetchRecords();
    }
  }, [fetchRecords, periodFilter]);

  const filteredRecords = records.filter((record) => {
    const matchesSearch =
      record.employee_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.employee_id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || record.employee_type === typeFilter;
    return matchesSearch && matchesType;
  });

  const currentPeriod = periods.find((p) => p.name === periodFilter);

  const displayStats = {
    totalEmployees: stats?.total_employees || currentPeriod?.total_employees || 0,
    totalGross: stats?.total_gross || currentPeriod?.total_gross || 0,
    totalNet: stats?.total_net || currentPeriod?.total_net || 0,
    pending: stats?.pending || records.filter((r) => r.status === "pending").length,
    processing: stats?.processing || records.filter((r) => r.status === "processing").length,
    paid: stats?.paid || records.filter((r) => r.status === "paid").length,
  };

  const formatCurrency = (amount: number) => `R ${amount.toLocaleString("en-ZA", { minimumFractionDigits: 2 })}`;

  const getStatusBadge = (status: PayrollRecord["status"] | PayrollPeriod["status"]) => {
    const styles: Record<string, string> = {
      pending: "bg-muted text-muted-foreground",
      draft: "bg-muted text-muted-foreground",
      processing: "bg-warning/10 text-warning",
      paid: "bg-success/10 text-success",
      completed: "bg-success/10 text-success",
      failed: "bg-destructive/10 text-destructive",
    };
    return <Badge className={styles[status]}>{status}</Badge>;
  };

  const handleRunPayroll = async () => {
    setIsRunning(true);
    try {
      const response = await api.runPayroll({
        period: periodFilter,
        pay_date: new Date().toISOString().split("T")[0]
      });

      if (response.success) {
        toast.success("Payroll processing started");
        setIsRunPayrollOpen(false);
        fetchData();
        fetchRecords();
      } else {
        toast.error(response.message || "Failed to run payroll");
      }
    } catch (error) {
      console.error("Failed to run payroll:", error);
      toast.error("Failed to run payroll");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Payroll</h1>
            <p className="text-muted-foreground mt-1">
              Manage salaries, allowances, and deductions
            </p>
          </div>
          <div className="flex gap-2">
            <Dialog open={isRunPayrollOpen} onOpenChange={setIsRunPayrollOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Calculator className="w-4 h-4 mr-2" />
                  Run Payroll
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Run Payroll</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div>
                    <Label>Pay Period</Label>
                    <Select value={periodFilter} onValueChange={setPeriodFilter}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {periods.map((period) => (
                          <SelectItem key={period.entity_code} value={period.name}>
                            {period.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Pay Date</Label>
                    <Input type="date" defaultValue={new Date().toISOString().split("T")[0]} />
                  </div>
                  <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Total Employees</span>
                      <span className="font-medium">{displayStats.totalEmployees}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Estimated Gross</span>
                      <span className="font-medium">{formatCurrency(displayStats.totalGross)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Estimated Net</span>
                      <span className="font-medium">{formatCurrency(displayStats.totalNet)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <AlertCircle className="w-4 h-4" />
                    <span>This will process payments for all active employees</span>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setIsRunPayrollOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="gold" onClick={handleRunPayroll} disabled={isRunning}>
                    {isRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Process Payroll
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <Button variant="outline">
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{displayStats.totalEmployees}</p>}
                  <p className="text-xs text-muted-foreground">Employees</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-accent" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-6 w-24" /> : <p className="text-lg font-bold">{formatCurrency(displayStats.totalGross)}</p>}
                  <p className="text-xs text-muted-foreground">Gross Pay</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-success" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-6 w-24" /> : <p className="text-lg font-bold">{formatCurrency(displayStats.totalNet)}</p>}
                  <p className="text-xs text-muted-foreground">Net Pay</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <TrendingDown className="w-5 h-5 text-warning" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-6 w-24" /> : (
                    <p className="text-lg font-bold">
                      {formatCurrency(displayStats.totalGross - displayStats.totalNet)}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">Deductions</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="records">
          <TabsList>
            <TabsTrigger value="records">Payroll Records</TabsTrigger>
            <TabsTrigger value="periods">Pay Periods</TabsTrigger>
            <TabsTrigger value="summary">Summary</TabsTrigger>
          </TabsList>

          <TabsContent value="records" className="space-y-4">
            {/* Filters */}
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by name or employee ID..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      <SelectItem value="teacher">Teachers</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={periodFilter} onValueChange={setPeriodFilter}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="Period" />
                    </SelectTrigger>
                    <SelectContent>
                      {periods.map((period) => (
                        <SelectItem key={period.entity_code} value={period.name}>
                          {period.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Table */}
            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 space-y-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="flex items-center gap-4">
                        <Skeleton className="h-12 w-48" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-20" />
                      </div>
                    ))}
                  </div>
                ) : filteredRecords.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <DollarSign className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No payroll records found</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead className="hidden md:table-cell">Department</TableHead>
                        <TableHead>Gross Pay</TableHead>
                        <TableHead className="hidden sm:table-cell">Deductions</TableHead>
                        <TableHead>Net Pay</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRecords.map((record) => (
                        <TableRow key={record.entity_code}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{record.employee_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {record.employee_id} • {record.position}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <Badge variant="outline">{record.department}</Badge>
                          </TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(record.gross_pay)}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell font-mono text-destructive">
                            -{formatCurrency(record.gross_pay - record.net_pay)}
                          </TableCell>
                          <TableCell className="font-mono font-medium">
                            {formatCurrency(record.net_pay)}
                          </TableCell>
                          <TableCell>{getStatusBadge(record.status)}</TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreVertical className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => { setSelectedRecord(record); setIsViewOpen(true); }}>
                                  <Eye className="w-4 h-4 mr-2" /> View Payslip
                                </DropdownMenuItem>
                                <DropdownMenuItem>
                                  <Printer className="w-4 h-4 mr-2" /> Print
                                </DropdownMenuItem>
                                <DropdownMenuItem>
                                  <Send className="w-4 h-4 mr-2" /> Email Payslip
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="periods" className="space-y-4">
            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 space-y-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center gap-4">
                        <Skeleton className="h-12 w-32" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-20" />
                      </div>
                    ))}
                  </div>
                ) : periods.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <Clock className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No pay periods found</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Period</TableHead>
                        <TableHead>Pay Date</TableHead>
                        <TableHead>Employees</TableHead>
                        <TableHead>Total Gross</TableHead>
                        <TableHead>Total Net</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {periods.map((period) => (
                        <TableRow key={period.entity_code}>
                          <TableCell className="font-medium">{period.name}</TableCell>
                          <TableCell>{new Date(period.pay_date).toLocaleDateString()}</TableCell>
                          <TableCell>{period.total_employees}</TableCell>
                          <TableCell className="font-mono">{formatCurrency(period.total_gross)}</TableCell>
                          <TableCell className="font-mono">{formatCurrency(period.total_net)}</TableCell>
                          <TableCell>{getStatusBadge(period.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="summary" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-success" />
                    Paid
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{displayStats.paid}</p>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Clock className="w-4 h-4 text-warning" />
                    Processing
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{displayStats.processing}</p>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-muted-foreground" />
                    Pending
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{displayStats.pending}</p>}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* View Payslip Dialog */}
        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Payslip Details</DialogTitle>
            </DialogHeader>
            {selectedRecord && (
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-semibold">{selectedRecord.employee_name}</h3>
                    <p className="text-sm text-muted-foreground">{selectedRecord.employee_id} • {selectedRecord.position}</p>
                  </div>
                  {getStatusBadge(selectedRecord.status)}
                </div>
                <Separator />
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span>Base Salary</span>
                    <span className="font-mono">{formatCurrency(selectedRecord.base_salary)}</span>
                  </div>
                  {selectedRecord.allowances.map((a, i) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-muted-foreground">+ {a.name}</span>
                      <span className="font-mono text-success">{formatCurrency(a.amount)}</span>
                    </div>
                  ))}
                  <Separator />
                  <div className="flex justify-between font-medium">
                    <span>Gross Pay</span>
                    <span className="font-mono">{formatCurrency(selectedRecord.gross_pay)}</span>
                  </div>
                  <Separator />
                  {selectedRecord.deductions.map((d, i) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-muted-foreground">- {d.name}</span>
                      <span className="font-mono text-destructive">{formatCurrency(d.amount)}</span>
                    </div>
                  ))}
                  <Separator />
                  <div className="flex justify-between font-bold text-lg">
                    <span>Net Pay</span>
                    <span className="font-mono">{formatCurrency(selectedRecord.net_pay)}</span>
                  </div>
                </div>
                <div className="text-sm text-muted-foreground">
                  <p>Bank: {selectedRecord.bank_name}</p>
                  <p>Account: {selectedRecord.account_number}</p>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Payroll;
