import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Copy,
  Mail,
  MessageSquare,
  MoreVertical,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Template {
  id: string;
  name: string;
  type: "sms" | "email";
  subject?: string;
  body: string;
  placeholders: string[];
  category: string;
  status: "active" | "inactive";
  lastUsed?: string;
}

const mockTemplates: Template[] = [
  { id: "1", name: "Fee Reminder", type: "sms", body: "Dear {parent_name}, this is a reminder that fees of R{amount} for {student_name} are due on {due_date}. Ref: {invoice_number}", placeholders: ["parent_name", "amount", "student_name", "due_date", "invoice_number"], category: "Finance", status: "active", lastUsed: "2024-01-20" },
  { id: "2", name: "Absence Notification", type: "sms", body: "Dear {parent_name}, {student_name} was marked absent today ({date}). Please contact the school if this is unexpected.", placeholders: ["parent_name", "student_name", "date"], category: "Attendance", status: "active", lastUsed: "2024-01-22" },
  { id: "3", name: "Invoice Email", type: "email", subject: "Invoice {invoice_number} - Academixy", body: "Dear {parent_name},\n\nPlease find attached the invoice for {student_name}.\n\nAmount Due: R{amount}\nDue Date: {due_date}\n\nKind regards,\nAcademixy Finance", placeholders: ["parent_name", "student_name", "invoice_number", "amount", "due_date"], category: "Finance", status: "active", lastUsed: "2024-01-21" },
  { id: "4", name: "Event Announcement", type: "email", subject: "{event_name} - {date}", body: "Dear Parents,\n\nWe are pleased to announce {event_name} on {date} at {time}.\n\n{event_details}\n\nWe look forward to seeing you there.\n\nBest regards,\nAcademixy", placeholders: ["event_name", "date", "time", "event_details"], category: "Events", status: "active" },
  { id: "5", name: "Exam Results", type: "sms", body: "{student_name}'s exam results are now available on the parent portal. Please log in to view.", placeholders: ["student_name"], category: "Academic", status: "active" },
];

const Templates = () => {
  const [templates, setTemplates] = useState<Template[]>(mockTemplates);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [newTemplate, setNewTemplate] = useState<Partial<Template>>({
    name: "",
    type: "sms",
    subject: "",
    body: "",
    category: "General",
    status: "active",
  });
  const { toast } = useToast();

  const filteredTemplates = templates.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || t.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const extractPlaceholders = (text: string): string[] => {
    const matches = text.match(/\{([^}]+)\}/g) || [];
    return [...new Set(matches.map(m => m.slice(1, -1)))];
  };

  const handleAddTemplate = () => {
    const template: Template = {
      id: String(templates.length + 1),
      name: newTemplate.name || "",
      type: newTemplate.type as "sms" | "email",
      subject: newTemplate.subject,
      body: newTemplate.body || "",
      placeholders: extractPlaceholders((newTemplate.subject || "") + " " + (newTemplate.body || "")),
      category: newTemplate.category || "General",
      status: "active",
    };
    setTemplates([...templates, template]);
    setNewTemplate({ name: "", type: "sms", subject: "", body: "", category: "General", status: "active" });
    setIsAddOpen(false);
    toast({ title: "Template Created", description: `${template.name} has been added.` });
  };

  const handleDeleteTemplate = (id: string) => {
    setTemplates(templates.filter(t => t.id !== id));
    toast({ title: "Template Deleted", variant: "destructive" });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Message Templates</h1>
            <p className="text-muted-foreground font-body mt-1">Create and manage SMS & email templates</p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button variant="gold"><Plus className="w-4 h-4 mr-2" />Create Template</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader><DialogTitle>Create Message Template</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Template Name</Label><Input value={newTemplate.name} onChange={e => setNewTemplate({ ...newTemplate, name: e.target.value })} placeholder="e.g., Fee Reminder" /></div>
                  <div><Label>Type</Label>
                    <Select value={newTemplate.type} onValueChange={v => setNewTemplate({ ...newTemplate, type: v as any })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sms">SMS</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Category</Label>
                    <Select value={newTemplate.category} onValueChange={v => setNewTemplate({ ...newTemplate, category: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="General">General</SelectItem>
                        <SelectItem value="Finance">Finance</SelectItem>
                        <SelectItem value="Attendance">Attendance</SelectItem>
                        <SelectItem value="Academic">Academic</SelectItem>
                        <SelectItem value="Events">Events</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {newTemplate.type === "email" && (
                    <div><Label>Subject</Label><Input value={newTemplate.subject} onChange={e => setNewTemplate({ ...newTemplate, subject: e.target.value })} placeholder="Email subject line" /></div>
                  )}
                </div>
                <div>
                  <Label>Message Body</Label>
                  <Textarea 
                    value={newTemplate.body} 
                    onChange={e => setNewTemplate({ ...newTemplate, body: e.target.value })} 
                    placeholder="Use {placeholders} for dynamic content..."
                    rows={6}
                  />
                  <p className="text-xs text-muted-foreground mt-1">Available placeholders: {"{student_name}"}, {"{parent_name}"}, {"{amount}"}, {"{date}"}, etc.</p>
                </div>
                {newTemplate.body && extractPlaceholders(newTemplate.body).length > 0 && (
                  <div>
                    <Label>Detected Placeholders</Label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {extractPlaceholders(newTemplate.body).map(p => (
                        <Badge key={p} variant="outline">{`{${p}}`}</Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                <Button variant="gold" onClick={handleAddTemplate}>Create Template</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{templates.filter(t => t.type === "sms").length}</p>
                <p className="text-sm text-muted-foreground">SMS Templates</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <Mail className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{templates.filter(t => t.type === "email").length}</p>
                <p className="text-sm text-muted-foreground">Email Templates</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <Copy className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{templates.filter(t => t.status === "active").length}</p>
                <p className="text-sm text-muted-foreground">Active</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search templates..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="sms">SMS</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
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
                  <TableHead>Template Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="hidden md:table-cell">Category</TableHead>
                  <TableHead className="hidden lg:table-cell">Placeholders</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTemplates.map((template, index) => (
                  <motion.tr key={template.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {template.type === "sms" ? <MessageSquare className="w-4 h-4 text-primary" /> : <Mail className="w-4 h-4 text-accent" />}
                        <span className="font-medium">{template.name}</span>
                      </div>
                    </TableCell>
                    <TableCell><Badge variant="outline" className="capitalize">{template.type}</Badge></TableCell>
                    <TableCell className="hidden md:table-cell">{template.category}</TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {template.placeholders.slice(0, 3).map(p => (
                          <Badge key={p} variant="secondary" className="text-xs">{p}</Badge>
                        ))}
                        {template.placeholders.length > 3 && <Badge variant="secondary" className="text-xs">+{template.placeholders.length - 3}</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={template.status === "active" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}>{template.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100"><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem><Eye className="w-4 h-4 mr-2" />Preview</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setEditingTemplate(template)}><Edit className="w-4 h-4 mr-2" />Edit</DropdownMenuItem>
                          <DropdownMenuItem><Copy className="w-4 h-4 mr-2" />Duplicate</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteTemplate(template.id)}><Trash2 className="w-4 h-4 mr-2" />Delete</DropdownMenuItem>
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

export default Templates;
