import { useState, useEffect } from "react";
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
  Loader2,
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
  DialogDescription,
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
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useRequestLease } from "@/hooks/useRequestLease";

interface Payment {
  id?: number | string;
  payment_code?: string;
  entity_code?: string;
  receipt_number?: string;
  payment_number?: string;
  invoice_number?: string;
  student_id?: string;
  student_name?: string;
  amount: number | string;
  payment_method: "eft" | "card" | "cash" | "debit_order" | "cheque" | "online";
  reference?: string;
  payment_date?: string;
  status: "completed" | "pending" | "failed" | "refunded";
  processed_by_name?: string;
}

type PaymentDetail = Payment & { school_name?: string; notes?: string };

const formatCurrency = (amount: number | string) =>
  new Intl.NumberFormat('en-ZA', {style: 'currency', currency: 'ZAR'}).format(Number(amount));

const paymentCode = (payment: Payment) =>
  String(payment.payment_code || payment.entity_code || payment.id || "");
const receiptNumber = (payment: Payment) => payment.receipt_number || payment.payment_number;
const methodLabel = (method: Payment["payment_method"]) => method === "eft" ? "EFT" : method.replace("_", " ");

function PaymentDetails({ code }: { code: string }) {
  const [payment, setPayment] = useState<PaymentDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    const token = api.getToken();
    const current = () => !request.signal.aborted && api.getToken() === token;
    api.getPayment<PaymentDetail>(code, request.signal).then(response => {
      if (!current()) return;
      if (response.success && response.data) setPayment(response.data);
      else setError(response.message || "Payment details are unavailable.");
    }).catch((problem: unknown) => {
      if (current()) setError(problem instanceof Error ? problem.message : "Payment details are unavailable.");
    });
    return () => request.abort();
  }, [code]);

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!payment) return <p role="status" className="text-sm text-muted-foreground">Loading payment details…</p>;
  const fields = [
    ["School", payment.school_name],
    ["Receipt number", receiptNumber(payment)],
    ["Learner", payment.student_name],
    ["Linked invoice", payment.invoice_number],
    ["Amount", formatCurrency(payment.amount)],
    ["Status", payment.status],
    ["Payment method", methodLabel(payment.payment_method)],
    ["Payment date", payment.payment_date],
    ["Reference", payment.reference],
    ["Recorded by", payment.processed_by_name],
    ["Notes", payment.notes],
  ];
  return <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
    {fields.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-wrap font-medium">{value || "—"}</dd>
    </div>)}
  </dl>;
}

function SchoolPayments({ scope }: { scope: string }) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [detailsCode, setDetailsCode] = useState("");
  const [downloading, setDownloading] = useState(false);
  const begin = useRequestLease(scope);
  const [newPayment, setNewPayment] = useState({ 
    invoice_number: "", 
    amount: 0, 
    payment_method: "eft" as Payment["payment_method"],
    reference: "",
    notes: ""
  });
  const [stats, setStats] = useState({
    total: 0,
    thisMonth: 0,
    pending: 0,
    count: 0,
  });

  useEffect(() => {
    loadPayments();
  }, []);

  const loadPayments = async () => {
    try {
      setLoading(true);
      const response = await api.getPayments<{payments: Payment[]; stats?: {total_received?: number; this_month_received?: number; total_pending?: number; completed_count?: number}}>();
      if (response.success && response.data?.payments) {
        setPayments(response.data.payments);
        // Update stats from response if available
        if (response.data.stats) {
          setStats({
            total: response.data.stats.total_received || 0,
            thisMonth: response.data.stats.this_month_received || 0,
            pending: response.data.stats.total_pending || 0,
            count: response.data.stats.completed_count || 0,
          });
        }
      } else {
        toast.error("Failed to load payments");
      }
    } catch (error: unknown) {
      console.error("Error loading payments:", error);
      toast.error("Failed to load payments");
    } finally {
      setLoading(false);
    }
  };

  const filteredPayments = payments.filter(p => {
    const matchesSearch = (p.student_name?.toLowerCase() ?? "").includes(searchQuery.toLowerCase()) ||
      (receiptNumber(p)?.toLowerCase() ?? "").includes(searchQuery.toLowerCase()) ||
      (p.invoice_number?.toLowerCase() ?? "").includes(searchQuery.toLowerCase());
    const matchesMethod = methodFilter === "all" || p.payment_method === methodFilter;
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;
    return matchesSearch && matchesMethod && matchesStatus;
  });

  const getMethodIcon = (method: Payment["payment_method"]) => {
    switch (method) {
      case "card": return <CreditCard className="w-4 h-4" />;
      case "eft": return <DollarSign className="w-4 h-4" />;
      default: return <DollarSign className="w-4 h-4" />;
    }
  };

  const downloadReceipt = async (payment: Payment) => {
    const code = paymentCode(payment);
    if (!code || downloading) return;
    const lease = begin("receipt");
    const token = api.getToken();
    const current = () => lease.current() && api.getToken() === token;
    setDownloading(true);
    try {
      const pdf = await api.downloadPaymentReceipt(code, lease.signal);
      if (!current()) return;
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = `receipt-${(receiptNumber(payment) || code).replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`;
      document.body.appendChild(link);
      try { link.click(); }
      finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (problem: unknown) {
      if (current()) toast.error(problem instanceof Error ? problem.message : "Receipt download failed.");
    } finally {
      if (lease.current()) setDownloading(false);
      lease.finish();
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

  const handleRecordPayment = async () => {
    if (!newPayment.invoice_number || newPayment.amount <= 0) {
      toast.error("Please fill in all required fields");
      return;
    }

    setIsSubmitting(true);
    try {
      const paymentData = {
        invoice_number: newPayment.invoice_number,
        amount: newPayment.amount,
        payment_method: newPayment.payment_method,
        reference: newPayment.reference || undefined,
        notes: newPayment.notes || undefined,
      };

      const response = await api.createPayment(paymentData);
      if (response.success) {
        toast.success("Payment recorded successfully");
        setIsRecordOpen(false);
        setNewPayment({ 
          invoice_number: "", 
          amount: 0, 
          payment_method: "eft", 
          reference: "",
          notes: ""
        });
        await loadPayments();
      } else {
        toast.error(response.message || "Failed to record payment");
      }
    } catch (error: unknown) {
      console.error("Error recording payment:", error);
      toast.error("Failed to record payment");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {loading ? (
          <div className="flex items-center justify-center min-h-screen">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-muted-foreground">Loading payments...</p>
            </div>
          </div>
        ) : (
          <>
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
                      <Input
                        value={newPayment.invoice_number}
                        onChange={v => setNewPayment({ ...newPayment, invoice_number: v.target.value })}
                        placeholder="Invoice number"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Amount (R)</Label><Input type="number" value={newPayment.amount} onChange={e => setNewPayment({ ...newPayment, amount: parseFloat(e.target.value) || 0 })} placeholder="0" min="0" step="0.01" /></div>
                      <div><Label>Method</Label>
                        <Select value={newPayment.payment_method} onValueChange={v => setNewPayment({ ...newPayment, payment_method: v as typeof newPayment.payment_method })}>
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
                    <div><Label>Notes</Label><Textarea value={newPayment.notes} onChange={e => setNewPayment({ ...newPayment, notes: e.target.value })} placeholder="Optional notes..." /></div>
                  </div>
                  <div className="flex justify-end gap-3">
                    <Button variant="outline" onClick={() => setIsRecordOpen(false)}>Cancel</Button>
                    <Button variant="gold" onClick={handleRecordPayment} disabled={isSubmitting}>
                      {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Record Payment
                    </Button>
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
                  <motion.tr key={paymentCode(payment) || receiptNumber(payment) || index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                    <TableCell className="font-mono text-sm">{receiptNumber(payment) || "-"}</TableCell>
                    <TableCell className="font-medium">{payment.student_name || "Unknown"}</TableCell>
                    <TableCell className="hidden md:table-cell font-mono text-sm">{payment.invoice_number || "-"}</TableCell>
                    <TableCell className="font-mono font-medium text-success">{formatCurrency(payment.amount)}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <div className="flex items-center gap-2">{getMethodIcon(payment.payment_method)}<span className="capitalize">{payment.payment_method.replace("_", " ")}</span></div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{payment.payment_date || "-"}</TableCell>
                    <TableCell>{getStatusBadge(payment.status)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Actions for ${receiptNumber(payment) || "payment"}`}><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem disabled={!paymentCode(payment)} onSelect={() => setDetailsCode(paymentCode(payment))}><Eye className="w-4 h-4 mr-2" />View Details</DropdownMenuItem>
                          <DropdownMenuItem disabled={downloading || payment.status !== "completed" || !receiptNumber(payment) || !paymentCode(payment)} onSelect={() => void downloadReceipt(payment)}><Download className="w-4 h-4 mr-2" />Download Receipt</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
            
            {filteredPayments.length === 0 && !loading && (
              <div className="text-center py-8 text-muted-foreground">
                No payments found
              </div>
            )}

          </CardContent>
        </Card>
          </>
        )}
      </div>
      <Dialog open={Boolean(detailsCode)} onOpenChange={open => { if (!open) setDetailsCode(""); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Payment details</DialogTitle>
            <DialogDescription>Recorded payment and linked invoice information.</DialogDescription>
          </DialogHeader>
          {detailsCode && <PaymentDetails key={detailsCode} code={detailsCode} />}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function Payments() {
  const { user, currentSchoolId } = useAuth();
  const scope = `${currentSchoolId}:${user?.id ?? 0}`;
  return <SchoolPayments key={scope} scope={scope} />;
}

export default Payments;
