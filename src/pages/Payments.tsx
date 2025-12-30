import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Download,
  DollarSign,
  CreditCard,
  CheckCircle2,
  Clock,
  MoreVertical,
  Eye,
  Receipt,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

interface Payment {
  id: string;
  receiptNumber: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  amount: number;
  method: "eft" | "card" | "cash" | "debit_order" | "cheque";
  reference: string;
  date: string;
  status: "completed" | "pending" | "failed" | "refunded";
  processedBy: string;
}

const mockPayments: Payment[] = [
  { id: "1", receiptNumber: "RCP-202401-001", invoiceNumber: "INV-202401-00001", studentId: "STU001", studentName: "Sarah Johnson", amount: 55775, method: "eft", reference: "EFT-789456", date: "2024-01-20", status: "completed", processedBy: "Admin" },
  { id: "2", receiptNumber: "RCP-202401-002", invoiceNumber: "INV-202401-00002", studentId: "STU002", studentName: "Thabo Molefe", amount: 30000, method: "card", reference: "CARD-456123", date: "2024-01-22", status: "completed", processedBy: "Admin" },
  { id: "3", receiptNumber: "RCP-202401-003", invoiceNumber: "INV-202401-00005", studentId: "STU005", studentName: "Anika Patel", amount: 20000, method: "debit_order", reference: "DO-123456", date: "2024-01-25", status: "pending", processedBy: "System" },
  { id: "4", receiptNumber: "RCP-202401-004", invoiceNumber: "INV-202401-00006", studentId: "STU006", studentName: "David Botha", amount: 15000, method: "cash", reference: "CASH-001", date: "2024-01-26", status: "completed", processedBy: "Bursar" },
];

const Payments = () => {
  const [payments, setPayments] = useState<Payment[]>(mockPayments);
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [newPayment, setNewPayment] = useState({ invoiceNumber: "", amount: 0, method: "eft", reference: "" });
  const { toast } = useToast();

  const filteredPayments = payments.filter(p => {
    const matchesSearch = p.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.receiptNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMethod = methodFilter === "all" || p.method === methodFilter;
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;
    return matchesSearch && matchesMethod && matchesStatus;
  });

  const stats = {
    total: payments.filter(p => p.status === "completed").reduce((s, p) => s + p.amount, 0),
    thisMonth: payments.filter(p => p.status === "completed" && p.date.startsWith("2024-01")).reduce((s, p) => s + p.amount, 0),
    pending: payments.filter(p => p.status === "pending").reduce((s, p) => s + p.amount, 0),
    count: payments.filter(p => p.status === "completed").length,
  };

  const formatCurrency = (amount: number) => `R ${amount.toLocaleString()}`;

  const getMethodIcon = (method: Payment["method"]) => {
    switch (method) {
      case "card": return <CreditCard className="w-4 h-4" />;
      case "eft": return <DollarSign className="w-4 h-4" />;
      default: return <DollarSign className="w-4 h-4" />;
    }
  };

  const getStatusBadge = (status: Payment["status"]) => {
    const styles: Record<string, string> = {
      completed: "bg-success/10 text-success",
      pending: "bg-warning/10 text-warning",
      failed: "bg-destructive/10 text-destructive",
      refunded: "bg-muted text-muted-foreground",
    };
    return <Badge className={styles[status]}>{status}</Badge>;
  };

  const handleRecordPayment = () => {
    const payment: Payment = {
      id: String(payments.length + 1),
      receiptNumber: `RCP-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(payments.length + 1).padStart(3, "0")}`,
      invoiceNumber: newPayment.invoiceNumber,
      studentId: "STU001",
      studentName: "New Student",
      amount: newPayment.amount,
      method: newPayment.method as Payment["method"],
      reference: newPayment.reference,
      date: new Date().toISOString().split("T")[0],
      status: "completed",
      processedBy: "Admin",
    };
    setPayments([payment, ...payments]);
    setNewPayment({ invoiceNumber: "", amount: 0, method: "eft", reference: "" });
    setIsRecordOpen(false);
    toast({ title: "Payment Recorded", description: `Receipt ${payment.receiptNumber} generated.` });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Payments</h1>
            <p className="text-muted-foreground font-body mt-1">Track and record all fee payments</p>
          </div>
          <Dialog open={isRecordOpen} onOpenChange={setIsRecordOpen}>
            <DialogTrigger asChild>
              <Button variant="gold"><Plus className="w-4 h-4 mr-2" />Record Payment</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader><DialogTitle>Record New Payment</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <div><Label>Invoice Number</Label>
                  <Select value={newPayment.invoiceNumber} onValueChange={v => setNewPayment({ ...newPayment, invoiceNumber: v })}>
                    <SelectTrigger><SelectValue placeholder="Select invoice" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INV-202401-00002">INV-202401-00002 - Thabo Molefe (R31,525 due)</SelectItem>
                      <SelectItem value="INV-202401-00003">INV-202401-00003 - Emma Van Der Berg (R55,775 due)</SelectItem>
                      <SelectItem value="INV-202401-00004">INV-202401-00004 - Sipho Nkosi (R58,075 due)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Amount (R)</Label><Input type="number" value={newPayment.amount} onChange={e => setNewPayment({ ...newPayment, amount: parseFloat(e.target.value) || 0 })} /></div>
                  <div><Label>Method</Label>
                    <Select value={newPayment.method} onValueChange={v => setNewPayment({ ...newPayment, method: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="eft">EFT</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="debit_order">Debit Order</SelectItem>
                        <SelectItem value="cheque">Cheque</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div><Label>Reference</Label><Input value={newPayment.reference} onChange={e => setNewPayment({ ...newPayment, reference: e.target.value })} placeholder="Bank reference / Transaction ID" /></div>
                <div><Label>Notes</Label><Textarea placeholder="Optional notes..." /></div>
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setIsRecordOpen(false)}>Cancel</Button>
                <Button variant="gold" onClick={handleRecordPayment}>Record Payment</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <DollarSign className="w-8 h-8 text-success" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.total)}</p>
                  <p className="text-xs text-muted-foreground">Total Collected</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-8 h-8 text-primary" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.thisMonth)}</p>
                  <p className="text-xs text-muted-foreground">This Month</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Clock className="w-8 h-8 text-warning" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.pending)}</p>
                  <p className="text-xs text-muted-foreground">Pending</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Receipt className="w-8 h-8 text-accent" />
                <div>
                  <p className="text-xl font-display font-bold">{stats.count}</p>
                  <p className="text-xs text-muted-foreground">Transactions</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search payments..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={methodFilter} onValueChange={setMethodFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Method" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Methods</SelectItem>
                  <SelectItem value="eft">EFT</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="debit_order">Debit Order</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline"><Download className="w-4 h-4 mr-2" />Export</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt #</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead className="hidden md:table-cell">Invoice</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead className="hidden sm:table-cell">Method</TableHead>
                  <TableHead className="hidden lg:table-cell">Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.map((payment, index) => (
                  <motion.tr key={payment.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                    <TableCell className="font-mono text-sm">{payment.receiptNumber}</TableCell>
                    <TableCell className="font-medium">{payment.studentName}</TableCell>
                    <TableCell className="hidden md:table-cell font-mono text-sm">{payment.invoiceNumber}</TableCell>
                    <TableCell className="font-mono font-medium text-success">{formatCurrency(payment.amount)}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <div className="flex items-center gap-2">{getMethodIcon(payment.method)}<span className="capitalize">{payment.method.replace("_", " ")}</span></div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{payment.date}</TableCell>
                    <TableCell>{getStatusBadge(payment.status)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100"><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem><Eye className="w-4 h-4 mr-2" />View Details</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => toast({ title: "Receipt Downloaded" })}><Download className="w-4 h-4 mr-2" />Download Receipt</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Payments;
