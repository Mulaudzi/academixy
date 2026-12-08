import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Download,
  Send,
  Eye,
  FileText,
  DollarSign,
  Clock,
  CheckCircle2,
  AlertCircle,
  MoreVertical,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";

interface Invoice {
  id: string;
  entity_code?: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  class: string;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  discount: number;
  vat: number;
  total: number;
  paid: number;
  balance: number;
  status: "draft" | "issued" | "paid" | "partial" | "overdue" | "cancelled";
  items: { description: string; amount: number }[];
}

const Invoices = () => {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [learnerSearch, setLearnerSearch] = useState("");
  const [learners, setLearners] = useState<{ id: string; name: string }[]>([]);
  const [learnerStatus, setLearnerStatus] = useState<"loading" | "loaded" | "failed">("loading");
  const [isCreating, setIsCreating] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const { toast } = useToast();
  
  // Form state for create invoice dialog
  const [formData, setFormData] = useState({
    studentId: '',
    dueDate: new Date().toISOString().split('T')[0],
    discount: 0,
    vatRate: 15,
    notes: '',
    items: [{ description: '', amount: 0 }],
  });

  const canCreateInvoices = ["admin", "master", "developer"].includes(user?.role ?? "");

  useEffect(() => {
    if (!isCreateOpen) return;
    let current = true;
    setLearnerStatus("loading");
    setLearners([]);
    const timer = window.setTimeout(async () => {
      try {
        const response = await api.getStudents({ search: learnerSearch.trim(), limit: 30 });
        type Learner = { id: string | number; student_code?: string; first_name: string; last_name: string };
        const raw = response.data as Learner[] | { students?: Learner[] } | undefined;
        const rows = Array.isArray(raw) ? raw : raw?.students;
        if (!response.success || !Array.isArray(rows)) throw new Error("Unable to load learners");
        if (current) {
          setLearners(rows.map(row => ({
            id: row.student_code || String(row.id),
            name: [row.first_name, row.last_name].join(" "),
          })));
          setLearnerStatus("loaded");
        }
      } catch {
        if (current) setLearnerStatus("failed");
      }
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [isCreateOpen, learnerSearch]);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.getInvoices({});
      if (response.success && response.data) {
        const invoicesData = Array.isArray(response.data) ? response.data : (response.data as { invoices?: Invoice[] }).invoices || [];
        setInvoices(invoicesData.map((inv) => ({
          id: String(inv.id),
          invoiceNumber: inv.invoice_number || inv.invoiceNumber || `INV-${inv.entity_code}`,
          studentId: String(inv.student_id || inv.studentId),
          studentName: inv.student_name || inv.studentName || 'Unknown',
          class: inv.class_name || inv.class || '',
          issueDate: inv.issue_date || inv.issueDate || '',
          dueDate: inv.due_date || inv.dueDate || '',
          subtotal: Number(inv.subtotal) || 0,
          discount: Number(inv.discount_amount ?? inv.discount) || 0,
          vat: Number(inv.vat_amount ?? inv.vat) || 0,
          total: Number(inv.total_amount ?? inv.total) || 0,
          paid: Number(inv.amount_paid ?? inv.paid) || 0,
          balance: Number(inv.balance) || 0,
          status: inv.status || 'draft',
          items: inv.items || [],
        })));
      }
    } catch (error) {
      console.error('Failed to fetch invoices:', error);
      toast({ title: "Error", description: "Failed to load invoices", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchInvoices();
  }, [fetchInvoices]);

  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.studentName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: invoices.reduce((s, i) => s + i.total, 0),
    paid: invoices.reduce((s, i) => s + i.paid, 0),
    outstanding: invoices.reduce((s, i) => s + i.balance, 0),
    overdue: invoices.filter(i => i.status === "overdue").reduce((s, i) => s + i.balance, 0),
  };

  const formatCurrency = (amount: number) => `R ${amount.toLocaleString()}`;
  
  const handleAddItem = () => {
    setFormData(prev => ({
      ...prev,
      items: [...prev.items, { description: '', amount: 0 }]
    }));
  };
  
  const handleUpdateItem = (index: number, field: string, value: string | number) => {
    setFormData(prev => ({
      ...prev,
      items: prev.items.map((item, i) => i === index ? { ...item, [field]: value } : item)
    }));
  };
  
  const handleRemoveItem = (index: number) => {
    setFormData(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };
  
  const calculateTotals = () => {
    const subtotal = formData.items.reduce((sum, item) => sum + (item.amount || 0), 0);
    const vatRate = isFinite(formData.vatRate) ? formData.vatRate : 0;
    const discount = isFinite(formData.discount) ? formData.discount : 0;
    const vat = (subtotal * vatRate) / 100;
    return {
      subtotal,
      discount,
      vat,
      total: subtotal - discount + vat
    };
  };

  const getStatusBadge = (status: Invoice["status"]) => {
    const styles: Record<string, string> = {
      draft: "bg-muted text-muted-foreground",
      issued: "bg-primary/10 text-primary",
      paid: "bg-success/10 text-success",
      partial: "bg-warning/10 text-warning",
      overdue: "bg-destructive/10 text-destructive",
      cancelled: "bg-muted text-muted-foreground line-through",
    };
    return <Badge className={styles[status]}>{status}</Badge>;
  };

  const handleCreateInvoice = async () => {
    if (!formData.studentId) {
      toast({ title: "Validation Error", description: "Please select a student", variant: "destructive" });
      return;
    }
    
    if (!formData.dueDate) {
      toast({ title: "Validation Error", description: "Please set a due date", variant: "destructive" });
      return;
    }
    
    if (formData.items.length === 0 || !formData.items.some(item => item.description && item.amount > 0)) {
      toast({ title: "Validation Error", description: "Please add at least one invoice item with description and amount", variant: "destructive" });
      return;
    }

    // Validate all items have required fields
    const invalidItems = formData.items.some(item => item.description && !item.amount);
    if (invalidItems) {
      toast({ title: "Validation Error", description: "All items must have a valid amount", variant: "destructive" });
      return;
    }
    
    setIsCreating(true);
    try {
      const response = await api.createInvoice({
        student_id: formData.studentId,
        items: formData.items.filter(item => item.description && item.amount > 0),
        due_date: formData.dueDate,
        discount: formData.discount || 0,
        vat_rate: formData.vatRate,
        notes: formData.notes,
      });
      
      if (response.success) {
        toast({ title: "Invoice Created", description: "Invoice has been created successfully." });
        fetchInvoices();
        setIsCreateOpen(false);
        setFormData({
          studentId: '',
          dueDate: new Date().toISOString().split('T')[0],
          discount: 0,
          vatRate: 15,
          notes: '',
          items: [{ description: '', amount: 0 }],
        });
      } else {
        const errorMsg = response.message || "Failed to create invoice";
        // Check for common database errors
        if (errorMsg.includes("invoice_code")) {
          toast({ 
            title: "Database Configuration Error", 
            description: "The system needs to be updated. Please contact your administrator.", 
            variant: "destructive" 
          });
        } else {
          toast({ title: "Error", description: errorMsg, variant: "destructive" });
        }
      }
    } catch (error) {
      console.error('Failed to create invoice:', error);
      toast({ title: "Error", description: "Failed to create invoice. Please try again.", variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  const handleIssueInvoice = async (id: string) => {
    try {
      const response = await api.issueInvoice(id);
      if (response.success) {
        setInvoices(current => current.map(i => i.id === id ? { ...i, status: "issued" as const } : i));
        toast({ title: "Invoice issued" });
      } else {
        toast({ title: "Could not issue invoice", description: response.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Could not issue invoice", variant: "destructive" });
    }
  };

  const handleRecordPayment = (id: string) => {
    toast({ title: "Record Payment", description: "Navigate to Payments page to record." });
  };

  const handleExport = async () => {
    toast({ title: "Exporting...", description: "Invoices will be downloaded shortly." });
  };
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Invoices</h1>
            <p className="text-muted-foreground font-body mt-1">Create, send, and manage student invoices</p>
          </div>
          {canCreateInvoices && (
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button variant="gold"><Plus className="w-4 h-4 mr-2" />Create Invoice</Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader><DialogTitle>Create New Invoice</DialogTitle></DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Student</Label>
                      <Input aria-label="Search school learners" placeholder="Search by name" value={learnerSearch} onChange={(event) => {
                        setLearnerSearch(event.target.value);
                        setFormData(prev => ({ ...prev, studentId: '' }));
                      }} />
                      <Select value={formData.studentId} disabled={!learners.length || learnerStatus !== "loaded"} onValueChange={(value) => setFormData(prev => ({ ...prev, studentId: value }))}>
                        <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                        <SelectContent>
                          {learners.map(learner => <SelectItem key={learner.id} value={learner.id}>{learner.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      {learnerStatus === "loading" && <p role="status">Loading learners…</p>}
                      {learnerStatus === "loaded" && !learners.length && <p role="status">No matching learners.</p>}
                      {learnerStatus === "failed" && <p role="alert">Could not load learners. Reopen the form to retry.</p>}
                    </div>
                    <div><Label>Due Date</Label>
                      <Input type="date" value={formData.dueDate} onChange={(e) => setFormData(prev => ({ ...prev, dueDate: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label>Invoice Items</Label>
                    <div className="border rounded-lg p-4 space-y-3">
                      {formData.items.map((item, index) => (
                        <div key={index} className="flex gap-3 items-end">
                          <Input 
                            placeholder="Description" 
                            className="flex-1" 
                            value={item.description}
                            onChange={(e) => handleUpdateItem(index, 'description', e.target.value)}
                          />
                          <Input 
                            type="number" 
                            placeholder="Amount" 
                            className="w-32" 
                            value={item.amount || ''}
                            onChange={(e) => handleUpdateItem(index, 'amount', parseFloat(e.target.value) || 0)}
                          />
                          {formData.items.length > 1 && (
                            <Button variant="outline" size="sm" onClick={() => handleRemoveItem(index)}>Remove</Button>
                          )}
                        </div>
                      ))}
                      <Button variant="outline" onClick={handleAddItem} className="w-full">
                        <Plus className="w-4 h-4 mr-2" />Add Item
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label>Discount (R)</Label>
                      <Input 
                        type="number" 
                        value={formData.discount}
                        onChange={(e) => setFormData(prev => ({ ...prev, discount: parseFloat(e.target.value) || 0 }))}
                      />
                    </div>
                    <div>
                      <Label>VAT Rate (%)</Label>
                      <Input 
                        type="number" 
                        value={formData.vatRate}
                        onChange={(e) => setFormData(prev => ({ ...prev, vatRate: parseFloat(e.target.value) || 0 }))}
                      />
                    </div>
                    <div>
                      <Label>Total</Label>
                      <Input disabled value={formatCurrency(calculateTotals().total)} />
                    </div>
                  </div>
                  <div>
                    <Label>Notes</Label>
                    <Textarea 
                      placeholder="Additional notes..." 
                      value={formData.notes}
                      onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
                  <Button variant="gold" onClick={handleCreateInvoice} disabled={isCreating}>
                    {isCreating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : "Create draft"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <FileText className="w-8 h-8 text-primary" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.total)}</p>
                  <p className="text-xs text-muted-foreground">Total Invoiced</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-8 h-8 text-success" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.paid)}</p>
                  <p className="text-xs text-muted-foreground">Collected</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Clock className="w-8 h-8 text-warning" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.outstanding)}</p>
                  <p className="text-xs text-muted-foreground">Outstanding</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-8 h-8 text-destructive" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(stats.overdue)}</p>
                  <p className="text-xs text-muted-foreground">Overdue</p>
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
                <Input placeholder="Search invoices..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="issued">Issued</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={handleExport}><Download className="w-4 h-4 mr-2" />Export</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead className="hidden md:table-cell">Issue Date</TableHead>
                  <TableHead className="hidden sm:table-cell">Due Date</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead className="hidden lg:table-cell">Paid</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.map((invoice, index) => (
                  <motion.tr key={invoice.entity_code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                    <TableCell className="font-mono text-sm">{invoice.invoiceNumber}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{invoice.studentName}</p>
                        <p className="text-xs text-muted-foreground">{invoice.class}</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{invoice.issueDate}</TableCell>
                    <TableCell className="hidden sm:table-cell">{invoice.dueDate}</TableCell>
                    <TableCell className="font-mono">{formatCurrency(invoice.total)}</TableCell>
                    <TableCell className="hidden lg:table-cell font-mono">{formatCurrency(invoice.paid)}</TableCell>
                    <TableCell>{getStatusBadge(invoice.status)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => { setSelectedInvoice(invoice); setIsViewOpen(true); }}><Eye className="w-4 h-4 mr-2" />View</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => toast({ title: "PDF Downloaded" })}><Download className="w-4 h-4 mr-2" />Download PDF</DropdownMenuItem>
                          {canCreateInvoices && invoice.status === "draft" && <DropdownMenuItem onClick={() => handleIssueInvoice(invoice.id)}><Send className="w-4 h-4 mr-2" />Issue invoice</DropdownMenuItem>}
                          {invoice.status !== "paid" && invoice.status !== "cancelled" && <DropdownMenuItem onClick={() => handleRecordPayment(invoice.id)}><DollarSign className="w-4 h-4 mr-2" />Record Payment</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader><DialogTitle>Invoice {selectedInvoice?.invoiceNumber}</DialogTitle></DialogHeader>
            {selectedInvoice && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <p className="text-sm text-muted-foreground">Student</p>
                    <p className="font-medium">{selectedInvoice.studentName}</p>
                    <p className="text-sm">{selectedInvoice.class}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-muted-foreground">Status</p>
                    {getStatusBadge(selectedInvoice.status)}
                  </div>
                </div>
                <div className="border rounded-lg">
                  <Table>
                    <TableHeader><TableRow><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {selectedInvoice.items.map((item, i) => (
                        <TableRow key={i}><TableCell>{item.description}</TableCell><TableCell className="text-right font-mono">{formatCurrency(item.amount)}</TableCell></TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="space-y-2 text-right">
                  <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatCurrency(selectedInvoice.subtotal)}</span></div>
                  {selectedInvoice.discount > 0 && <div className="flex justify-between text-success"><span>Discount</span><span className="font-mono">-{formatCurrency(selectedInvoice.discount)}</span></div>}
                  <div className="flex justify-between"><span>VAT (15%)</span><span className="font-mono">{formatCurrency(selectedInvoice.vat)}</span></div>
                  <div className="flex justify-between text-lg font-bold border-t pt-2"><span>Total</span><span className="font-mono">{formatCurrency(selectedInvoice.total)}</span></div>
                  <div className="flex justify-between text-success"><span>Paid</span><span className="font-mono">{formatCurrency(selectedInvoice.paid)}</span></div>
                  <div className="flex justify-between text-destructive font-semibold"><span>Balance Due</span><span className="font-mono">{formatCurrency(selectedInvoice.balance)}</span></div>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setIsViewOpen(false)}>Close</Button>
              <Button variant="outline"><Download className="w-4 h-4 mr-2" />PDF</Button>
              <Button variant="gold"><Send className="w-4 h-4 mr-2" />Send</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Invoices;
