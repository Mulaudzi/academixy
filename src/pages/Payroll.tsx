import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Download,
  DollarSign,
  Users,
  Calendar,
  FileText,
  CheckCircle,
  Clock,
  AlertCircle,
  MoreVertical,
  Eye,
  Edit,
  Send,
  Printer,
  TrendingUp,
  TrendingDown,
  Calculator,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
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
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";

interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeType: "teacher" | "staff";
  department: string;
  position: string;
  baseSalary: number;
  allowances: { name: string; amount: number }[];
  deductions: { name: string; amount: number }[];
  grossPay: number;
  netPay: number;
  payPeriod: string;
  payDate: string;
  status: "pending" | "processing" | "paid" | "failed";
  bankName: string;
  accountNumber: string;
}

interface PayrollPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  payDate: string;
  totalEmployees: number;
  totalGross: number;
  totalNet: number;
  status: "draft" | "processing" | "completed";
}

const mockPayrollRecords: PayrollRecord[] = [
  {
    id: "1",
    employeeId: "TCH001",
    employeeName: "Dr. Sarah van der Berg",
    employeeType: "teacher",
    department: "Mathematics",
    position: "Senior Teacher",
    baseSalary: 45000,
    allowances: [
      { name: "Housing", amount: 5000 },
      { name: "Transport", amount: 2500 },
    ],
    deductions: [
      { name: "Tax (PAYE)", amount: 8500 },
      { name: "UIF", amount: 177.12 },
      { name: "Pension", amount: 3375 },
    ],
    grossPay: 52500,
    netPay: 40447.88,
    payPeriod: "January 2024",
    payDate: "2024-01-25",
    status: "paid",
    bankName: "First National Bank",
    accountNumber: "****4567",
  },
  {
    id: "2",
    employeeId: "TCH002",
    employeeName: "Mr. Thabo Molefe",
    employeeType: "teacher",
    department: "Science",
    position: "Teacher",
    baseSalary: 38000,
    allowances: [
      { name: "Housing", amount: 4000 },
      { name: "Transport", amount: 2000 },
    ],
    deductions: [
      { name: "Tax (PAYE)", amount: 6800 },
      { name: "UIF", amount: 177.12 },
      { name: "Pension", amount: 2850 },
    ],
    grossPay: 44000,
    netPay: 34172.88,
    payPeriod: "January 2024",
    payDate: "2024-01-25",
    status: "paid",
    bankName: "Standard Bank",
    accountNumber: "****7890",
  },
  {
    id: "3",
    employeeId: "ST001",
    employeeName: "John Smith",
    employeeType: "staff",
    department: "Administration",
    position: "Administrator",
    baseSalary: 35000,
    allowances: [{ name: "Transport", amount: 1500 }],
    deductions: [
      { name: "Tax (PAYE)", amount: 5200 },
      { name: "UIF", amount: 177.12 },
      { name: "Pension", amount: 2625 },
    ],
    grossPay: 36500,
    netPay: 28497.88,
    payPeriod: "January 2024",
    payDate: "2024-01-25",
    status: "processing",
    bankName: "ABSA",
    accountNumber: "****1234",
  },
];

const mockPayrollPeriods: PayrollPeriod[] = [
  {
    id: "1",
    name: "January 2024",
    startDate: "2024-01-01",
    endDate: "2024-01-31",
    payDate: "2024-01-25",
    totalEmployees: 45,
    totalGross: 1850000,
    totalNet: 1425000,
    status: "completed",
  },
  {
    id: "2",
    name: "February 2024",
    startDate: "2024-02-01",
    endDate: "2024-02-29",
    payDate: "2024-02-25",
    totalEmployees: 45,
    totalGross: 1855000,
    totalNet: 1428000,
    status: "processing",
  },
  {
    id: "3",
    name: "March 2024",
    startDate: "2024-03-01",
    endDate: "2024-03-31",
    payDate: "2024-03-25",
    totalEmployees: 46,
    totalGross: 0,
    totalNet: 0,
    status: "draft",
  },
];

const Payroll = () => {
  const [records, setRecords] = useState<PayrollRecord[]>(mockPayrollRecords);
  const [periods, setPeriods] = useState<PayrollPeriod[]>(mockPayrollPeriods);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("January 2024");
  const [selectedRecord, setSelectedRecord] = useState<PayrollRecord | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isRunPayrollOpen, setIsRunPayrollOpen] = useState(false);

  const filteredRecords = records.filter((record) => {
    const matchesSearch =
      record.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.employeeId.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || record.employeeType === typeFilter;
    const matchesPeriod = record.payPeriod === periodFilter;
    return matchesSearch && matchesType && matchesPeriod;
  });

  const currentPeriod = periods.find((p) => p.name === periodFilter);

  const stats = {
    totalEmployees: currentPeriod?.totalEmployees || 0,
    totalGross: currentPeriod?.totalGross || 0,
    totalNet: currentPeriod?.totalNet || 0,
    pending: records.filter((r) => r.payPeriod === periodFilter && r.status === "pending").length,
    processing: records.filter((r) => r.payPeriod === periodFilter && r.status === "processing").length,
    paid: records.filter((r) => r.payPeriod === periodFilter && r.status === "paid").length,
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

  const handleRunPayroll = () => {
    toast.success("Payroll processing started");
    setIsRunPayrollOpen(false);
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
                    <Select defaultValue="February 2024">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {periods.map((period) => (
                          <SelectItem key={period.id} value={period.name}>
                            {period.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Pay Date</Label>
                    <Input type="date" defaultValue="2024-02-25" />
                  </div>
                  <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Total Employees</span>
                      <span className="font-medium">45</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Estimated Gross</span>
                      <span className="font-medium">{formatCurrency(1855000)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Estimated Net</span>
                      <span className="font-medium">{formatCurrency(1428000)}</span>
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
                  <Button variant="gold" onClick={handleRunPayroll}>
                    <Send className="w-4 h-4 mr-2" />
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
                  <p className="text-2xl font-bold">{stats.totalEmployees}</p>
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
                  <p className="text-lg font-bold">{formatCurrency(stats.totalGross)}</p>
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
                  <p className="text-lg font-bold">{formatCurrency(stats.totalNet)}</p>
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
                  <p className="text-lg font-bold">
                    {formatCurrency(stats.totalGross - stats.totalNet)}
                  </p>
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
                        <SelectItem key={period.id} value={period.name}>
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
                      <TableRow key={record.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{record.employeeName}</p>
                            <p className="text-xs text-muted-foreground">
                              {record.employeeId} • {record.position}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="outline">{record.department}</Badge>
                        </TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(record.grossPay)}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell font-mono text-destructive">
                          -{formatCurrency(record.grossPay - record.netPay)}
                        </TableCell>
                        <TableCell className="font-mono font-medium">
                          {formatCurrency(record.netPay)}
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
                              <DropdownMenuItem
                                onClick={() => {
                                  setSelectedRecord(record);
                                  setIsViewOpen(true);
                                }}
                              >
                                <Eye className="w-4 h-4 mr-2" />
                                View Payslip
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Printer className="w-4 h-4 mr-2" />
                                Print Payslip
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Send className="w-4 h-4 mr-2" />
                                Email Payslip
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Edit className="w-4 h-4 mr-2" />
                                Edit
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="periods" className="space-y-4">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead>Date Range</TableHead>
                      <TableHead>Pay Date</TableHead>
                      <TableHead>Employees</TableHead>
                      <TableHead>Total Gross</TableHead>
                      <TableHead>Total Net</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {periods.map((period) => (
                      <TableRow key={period.id}>
                        <TableCell className="font-medium">{period.name}</TableCell>
                        <TableCell>
                          {period.startDate} - {period.endDate}
                        </TableCell>
                        <TableCell>{period.payDate}</TableCell>
                        <TableCell>{period.totalEmployees}</TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(period.totalGross)}
                        </TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(period.totalNet)}
                        </TableCell>
                        <TableCell>{getStatusBadge(period.status)}</TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setPeriodFilter(period.name)}>
                                <Eye className="w-4 h-4 mr-2" />
                                View Records
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Download className="w-4 h-4 mr-2" />
                                Export
                              </DropdownMenuItem>
                              {period.status === "draft" && (
                                <DropdownMenuItem>
                                  <Calculator className="w-4 h-4 mr-2" />
                                  Run Payroll
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="summary" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Payroll by Department</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {[
                    { dept: "Mathematics", amount: 180000, count: 4 },
                    { dept: "Science", amount: 152000, count: 4 },
                    { dept: "Languages", amount: 128000, count: 3 },
                    { dept: "Administration", amount: 140000, count: 4 },
                    { dept: "Support Staff", amount: 72000, count: 4 },
                  ].map((item) => (
                    <div key={item.dept} className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>
                          {item.dept} ({item.count})
                        </span>
                        <span className="font-medium">{formatCurrency(item.amount)}</span>
                      </div>
                      <Progress value={(item.amount / 180000) * 100} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Deductions Breakdown</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {[
                    { name: "PAYE Tax", amount: 285000, percentage: 67 },
                    { name: "Pension Fund", amount: 92000, percentage: 22 },
                    { name: "UIF", amount: 8000, percentage: 2 },
                    { name: "Medical Aid", amount: 38000, percentage: 9 },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-primary" />
                        <span className="text-sm">{item.name}</span>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{formatCurrency(item.amount)}</p>
                        <p className="text-xs text-muted-foreground">{item.percentage}%</p>
                      </div>
                    </div>
                  ))}
                  <Separator />
                  <div className="flex justify-between font-medium">
                    <span>Total Deductions</span>
                    <span>{formatCurrency(423000)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* View Payslip Dialog */}
        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Payslip - {selectedRecord?.payPeriod}</DialogTitle>
            </DialogHeader>
            {selectedRecord && (
              <div className="space-y-6">
                <div className="bg-muted/50 rounded-lg p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-medium">{selectedRecord.employeeName}</p>
                      <p className="text-sm text-muted-foreground">{selectedRecord.position}</p>
                      <p className="text-xs text-muted-foreground">{selectedRecord.employeeId}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground">Pay Date</p>
                      <p className="font-medium">{selectedRecord.payDate}</p>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium mb-2">Earnings</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Basic Salary</span>
                      <span>{formatCurrency(selectedRecord.baseSalary)}</span>
                    </div>
                    {selectedRecord.allowances.map((a, i) => (
                      <div key={i} className="flex justify-between text-sm">
                        <span>{a.name} Allowance</span>
                        <span>{formatCurrency(a.amount)}</span>
                      </div>
                    ))}
                    <Separator />
                    <div className="flex justify-between font-medium">
                      <span>Gross Pay</span>
                      <span>{formatCurrency(selectedRecord.grossPay)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium mb-2">Deductions</h4>
                  <div className="space-y-2">
                    {selectedRecord.deductions.map((d, i) => (
                      <div key={i} className="flex justify-between text-sm text-destructive">
                        <span>{d.name}</span>
                        <span>-{formatCurrency(d.amount)}</span>
                      </div>
                    ))}
                    <Separator />
                    <div className="flex justify-between font-medium text-destructive">
                      <span>Total Deductions</span>
                      <span>
                        -{formatCurrency(selectedRecord.grossPay - selectedRecord.netPay)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-success/10 rounded-lg p-4">
                  <div className="flex justify-between items-center">
                    <span className="font-medium text-lg">Net Pay</span>
                    <span className="text-2xl font-bold text-success">
                      {formatCurrency(selectedRecord.netPay)}
                    </span>
                  </div>
                </div>

                <div className="text-sm text-muted-foreground">
                  <p>
                    Bank: {selectedRecord.bankName} • Account: {selectedRecord.accountNumber}
                  </p>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setIsViewOpen(false)}>
                    Close
                  </Button>
                  <Button variant="outline">
                    <Printer className="w-4 h-4 mr-2" />
                    Print
                  </Button>
                  <Button variant="gold">
                    <Send className="w-4 h-4 mr-2" />
                    Email
                  </Button>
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
