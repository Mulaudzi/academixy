import { useState } from "react";
import {
  Shield,
  Plus,
  Search,
  AlertTriangle,
  FileText,
  Edit,
  Trash2,
  MoreVertical,
  Calendar,
  User,
  CheckCircle2,
  XCircle,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

interface DisciplineRecord {
  id: string;
  studentId: string;
  studentName: string;
  class: string;
  date: string;
  type: "warning" | "detention" | "suspension" | "expulsion" | "merit";
  category: string;
  description: string;
  reportedBy: string;
  parentNotified: boolean;
  actionTaken: string;
  status: "pending" | "resolved" | "appealed";
  demeritPoints: number;
}

const mockRecords: DisciplineRecord[] = [
  { id: "D001", studentId: "S004", studentName: "Thabo Nkosi", class: "Grade 9A", date: "2024-03-14", type: "warning", category: "Late arrival", description: "Arrived 30 minutes late to school without valid reason", reportedBy: "Mrs. Peters", parentNotified: true, actionTaken: "Verbal warning issued", status: "resolved", demeritPoints: 1 },
  { id: "D002", studentId: "S002", studentName: "James Johnson", class: "Grade 8B", date: "2024-03-12", type: "detention", category: "Disruptive behavior", description: "Repeatedly disrupted class during Mathematics lesson", reportedBy: "Dr. Thabo Mokoena", parentNotified: true, actionTaken: "1-hour after-school detention assigned", status: "resolved", demeritPoints: 3 },
  { id: "D003", studentId: "S003", studentName: "Peter Van Der Merwe", class: "Grade 11A", date: "2024-03-10", type: "merit", category: "Academic excellence", description: "Achieved top marks in Physical Sciences exam", reportedBy: "Mr. James Miller", parentNotified: false, actionTaken: "Certificate of achievement awarded", status: "resolved", demeritPoints: -5 },
  { id: "D004", studentId: "S004", studentName: "Thabo Nkosi", class: "Grade 9A", date: "2024-03-08", type: "suspension", category: "Fighting", description: "Physical altercation with another student during break", reportedBy: "Mr. Principal", parentNotified: true, actionTaken: "3-day suspension, parent meeting scheduled", status: "pending", demeritPoints: 10 },
  { id: "D005", studentId: "S001", studentName: "Sarah Johnson", class: "Grade 10A", date: "2024-03-05", type: "merit", category: "Community service", description: "Led school clean-up initiative", reportedBy: "Mrs. Walsh", parentNotified: false, actionTaken: "Merit certificate awarded", status: "resolved", demeritPoints: -3 },
];

const incidentCategories = [
  "Late arrival", "Disruptive behavior", "Dress code violation", "Fighting",
  "Bullying", "Academic dishonesty", "Vandalism", "Academic excellence",
  "Community service", "Sports achievement", "Other"
];

const Discipline = () => {
  const [records, setRecords] = useState<DisciplineRecord[]>(mockRecords);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);

  const filteredRecords = records.filter((r) => {
    const matchesSearch = r.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.category.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || r.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalWarnings = records.filter((r) => r.type === "warning").length;
  const totalDetentions = records.filter((r) => r.type === "detention").length;
  const totalMerits = records.filter((r) => r.type === "merit").length;
  const pendingCases = records.filter((r) => r.status === "pending").length;

  const getTypeColor = (type: string) => {
    switch (type) {
      case "merit": return "bg-success/10 text-success border-success/20";
      case "warning": return "bg-warning/10 text-warning border-warning/20";
      case "detention": return "bg-amber-500/10 text-amber-500 border-amber-500/20";
      case "suspension": return "bg-destructive/10 text-destructive border-destructive/20";
      case "expulsion": return "bg-destructive text-destructive-foreground";
      default: return "";
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Discipline Management</h1>
            <p className="text-muted-foreground mt-1">Track student conduct, merits, and incidents</p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Log Incident
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>Log Discipline Incident</DialogTitle></DialogHeader>
              <div className="space-y-4 mt-4">
                <div>
                  <Label>Student</Label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                    <SelectContent>
                      {[...new Set(records.map((r) => r.studentName))].map((name) => (
                        <SelectItem key={name} value={name}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Date</Label><Input type="date" /></div>
                  <div>
                    <Label>Type</Label>
                    <Select>
                      <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="merit">Merit</SelectItem>
                        <SelectItem value="warning">Warning</SelectItem>
                        <SelectItem value="detention">Detention</SelectItem>
                        <SelectItem value="suspension">Suspension</SelectItem>
                        <SelectItem value="expulsion">Expulsion</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Category</Label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                    <SelectContent>
                      {incidentCategories.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Description</Label><Textarea placeholder="Describe the incident..." rows={3} /></div>
                <div><Label>Action Taken</Label><Textarea placeholder="What action was taken..." rows={2} /></div>
                <div><Label>Points (+/-)</Label><Input type="number" placeholder="e.g., 3 or -5 for merit" /></div>
                <Button className="w-full" onClick={() => { setIsAddOpen(false); toast.success("Incident logged"); }}>Log Incident</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalWarnings}</p>
                  <p className="text-sm text-muted-foreground">Warnings</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalDetentions}</p>
                  <p className="text-sm text-muted-foreground">Detentions</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalMerits}</p>
                  <p className="text-sm text-muted-foreground">Merits</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <XCircle className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{pendingCases}</p>
                  <p className="text-sm text-muted-foreground">Pending</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search by student or category..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="merit">Merits</SelectItem>
                  <SelectItem value="warning">Warnings</SelectItem>
                  <SelectItem value="detention">Detentions</SelectItem>
                  <SelectItem value="suspension">Suspensions</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Records Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead>Parent Notified</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <Calendar className="w-3 h-3" />
                        {new Date(record.date).toLocaleDateString()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{record.studentName}</p>
                        <p className="text-sm text-muted-foreground">{record.class}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={getTypeColor(record.type)}>{record.type}</Badge>
                    </TableCell>
                    <TableCell>{record.category}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{record.description}</TableCell>
                    <TableCell>
                      <span className={record.demeritPoints < 0 ? "text-success" : record.demeritPoints > 0 ? "text-destructive" : ""}>
                        {record.demeritPoints > 0 ? `+${record.demeritPoints}` : record.demeritPoints}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={record.parentNotified ? "default" : "outline"}>
                        {record.parentNotified ? "Yes" : "No"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={record.status === "resolved" ? "default" : record.status === "pending" ? "secondary" : "destructive"}>
                        {record.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem><FileText className="w-4 h-4 mr-2" /> View Details</DropdownMenuItem>
                          <DropdownMenuItem><Edit className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive"><Trash2 className="w-4 h-4 mr-2" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Discipline;
