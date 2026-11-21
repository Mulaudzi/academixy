import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Download,
  Mail,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Eye,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";

interface NotificationLog {
  id: string;
  entity_code?: string;
  type: "sms" | "email";
  recipient: string;
  recipientName: string;
  subject?: string;
  message: string;
  status: "delivered" | "pending" | "failed" | "bounced";
  sentAt: string;
  deliveredAt?: string;
  error?: string;
  retries: number;
}

const mockLogs: NotificationLog[] = [
  { id: "1", type: "sms", recipient: "+27821234567", recipientName: "Michael Johnson", message: "Dear Michael, this is a reminder that fees of R55,775 are due...", status: "delivered", sentAt: "2024-01-20 09:15", deliveredAt: "2024-01-20 09:15", retries: 0 },
  { id: "2", type: "email", recipient: "linda.m@email.com", recipientName: "Linda Molefe", subject: "Invoice INV-202401-00002", message: "Dear Linda, Please find attached the invoice for Thabo...", status: "delivered", sentAt: "2024-01-20 09:16", deliveredAt: "2024-01-20 09:17", retries: 0 },
  { id: "3", type: "sms", recipient: "+27831234567", recipientName: "Johan Van Der Berg", message: "Dear Johan, Emma was marked absent today (2024-01-22)...", status: "delivered", sentAt: "2024-01-22 08:45", deliveredAt: "2024-01-22 08:45", retries: 0 },
  { id: "4", type: "email", recipient: "invalid@email", recipientName: "Test User", subject: "Test Email", message: "Test message content", status: "bounced", sentAt: "2024-01-22 10:00", error: "Invalid email address", retries: 1 },
  { id: "5", type: "sms", recipient: "+27841234567", recipientName: "Grace Nkosi", message: "Sipho's exam results are now available on the parent portal...", status: "pending", sentAt: "2024-01-23 14:30", retries: 0 },
  { id: "6", type: "sms", recipient: "+27851234567", recipientName: "Raj Patel", message: "Dear Raj, this is a reminder that fees are due...", status: "failed", sentAt: "2024-01-23 14:31", error: "Network timeout", retries: 2 },
];

const NotificationLogs = () => {
  const [logs, setLogs] = useState<NotificationLog[]>(mockLogs);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedLog, setSelectedLog] = useState<NotificationLog | null>(null);
  const { toast } = useToast();

  const filteredLogs = logs.filter(log => {
    const matchesSearch = log.recipientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.recipient.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || log.type === typeFilter;
    const matchesStatus = statusFilter === "all" || log.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const stats = {
    total: logs.length,
    delivered: logs.filter(l => l.status === "delivered").length,
    pending: logs.filter(l => l.status === "pending").length,
    failed: logs.filter(l => l.status === "failed" || l.status === "bounced").length,
  };

  const handleRetry = (id: string) => {
    setLogs(logs.map(l => l.id === id ? { ...l, status: "pending" as const, retries: l.retries + 1 } : l));
    toast({ title: "Retry Queued", description: "Message has been queued for retry." });
  };

  const getStatusIcon = (status: NotificationLog["status"]) => {
    switch (status) {
      case "delivered": return <CheckCircle2 className="w-4 h-4 text-success" />;
      case "pending": return <Clock className="w-4 h-4 text-warning" />;
      case "failed": return <XCircle className="w-4 h-4 text-destructive" />;
      case "bounced": return <XCircle className="w-4 h-4 text-destructive" />;
    }
  };

  const getStatusBadge = (status: NotificationLog["status"]) => {
    const styles: Record<string, string> = {
      delivered: "bg-success/10 text-success",
      pending: "bg-warning/10 text-warning",
      failed: "bg-destructive/10 text-destructive",
      bounced: "bg-destructive/10 text-destructive",
    };
    return <Badge className={styles[status]}>{status}</Badge>;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Notification Logs</h1>
            <p className="text-muted-foreground font-body mt-1">View all sent SMS and email notifications</p>
          </div>
          <Button variant="outline"><Download className="w-4 h-4 mr-2" />Export Logs</Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <MessageSquare className="w-8 h-8 text-primary" />
                <div>
                  <p className="text-xl font-display font-bold">{stats.total}</p>
                  <p className="text-xs text-muted-foreground">Total Sent</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-8 h-8 text-success" />
                <div>
                  <p className="text-xl font-display font-bold">{stats.delivered}</p>
                  <p className="text-xs text-muted-foreground">Delivered</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Clock className="w-8 h-8 text-warning" />
                <div>
                  <p className="text-xl font-display font-bold">{stats.pending}</p>
                  <p className="text-xs text-muted-foreground">Pending</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <XCircle className="w-8 h-8 text-destructive" />
                <div>
                  <p className="text-xl font-display font-bold">{stats.failed}</p>
                  <p className="text-xs text-muted-foreground">Failed</p>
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
                <Input placeholder="Search by recipient..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-32"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="sms">SMS</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="bounced">Bounced</SelectItem>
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
                  <TableHead>Type</TableHead>
                  <TableHead>Recipient</TableHead>
                  <TableHead className="hidden md:table-cell">Message</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">Sent At</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.map((log, index) => (
                  <motion.tr key={log.entity_code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                    <TableCell>
                      {log.type === "sms" ? (
                        <div className="flex items-center gap-2"><MessageSquare className="w-4 h-4 text-primary" /><span>SMS</span></div>
                      ) : (
                        <div className="flex items-center gap-2"><Mail className="w-4 h-4 text-accent" /><span>Email</span></div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{log.recipientName}</p>
                        <p className="text-xs text-muted-foreground">{log.recipient}</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell max-w-xs">
                      <p className="truncate text-sm text-muted-foreground">{log.message}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getStatusIcon(log.status)}
                        {getStatusBadge(log.status)}
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-sm">{log.sentAt}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => setSelectedLog(log)}><Eye className="w-4 h-4" /></Button>
                        {(log.status === "failed" || log.status === "bounced") && (
                          <Button variant="ghost" size="icon" onClick={() => handleRetry(log.id)}><RefreshCw className="w-4 h-4" /></Button>
                        )}
                      </div>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={!!selectedLog} onOpenChange={() => setSelectedLog(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Notification Details</DialogTitle></DialogHeader>
            {selectedLog && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Type</p>
                    <p className="font-medium capitalize">{selectedLog.type}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Status</p>
                    {getStatusBadge(selectedLog.status)}
                  </div>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Recipient</p>
                  <p className="font-medium">{selectedLog.recipientName}</p>
                  <p className="text-sm">{selectedLog.recipient}</p>
                </div>
                {selectedLog.subject && (
                  <div>
                    <p className="text-sm text-muted-foreground">Subject</p>
                    <p className="font-medium">{selectedLog.subject}</p>
                  </div>
                )}
                <div>
                  <p className="text-sm text-muted-foreground">Message</p>
                  <p className="text-sm bg-muted p-3 rounded-lg">{selectedLog.message}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Sent At</p>
                    <p className="text-sm">{selectedLog.sentAt}</p>
                  </div>
                  {selectedLog.deliveredAt && (
                    <div>
                      <p className="text-sm text-muted-foreground">Delivered At</p>
                      <p className="text-sm">{selectedLog.deliveredAt}</p>
                    </div>
                  )}
                </div>
                {selectedLog.error && (
                  <div className="p-3 bg-destructive/10 rounded-lg">
                    <p className="text-sm text-destructive font-medium">Error: {selectedLog.error}</p>
                    <p className="text-xs text-muted-foreground">Retries: {selectedLog.retries}</p>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default NotificationLogs;
