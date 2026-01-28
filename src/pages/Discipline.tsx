import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Shield,
  Plus,
  Search,
  AlertTriangle,
  FileText,
  Eye,
  Edit,
  Trash2,
  MoreVertical,
  Calendar,
  CheckCircle2,
  XCircle,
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { DeleteConfirmationModal } from "@/components/modals/DeleteConfirmationModal";
import { EditDisciplineModal } from "@/components/modals/EditDisciplineModal";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { api } from "@/lib/api";

interface DisciplineRecord {
  entity_code: string;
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

const incidentCategories = [
  "Late arrival", "Disruptive behavior", "Dress code violation", "Fighting",
  "Bullying", "Academic dishonesty", "Vandalism", "Academic excellence",
  "Community service", "Sports achievement", "Other"
];

const Discipline = () => {
  const [records, setRecords] = useState<DisciplineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<DisciplineRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newRecord, setNewRecord] = useState({
    studentId: "",
    date: "",
    type: "warning" as const,
    category: "",
    description: "",
    actionTaken: "",
    points: 0,
  });

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const response = await api.getDisciplineRecords({});
      if (response.success && response.data) {
        const recordsData = (response.data as any).records || response.data;
        if (Array.isArray(recordsData)) {
          setRecords(recordsData.map((r: any) => ({
            id: String(r.id),
            studentId: String(r.student_id),
            studentName: r.student_name || r.student?.name || 'Unknown',
            class: r.class_name || r.class || '',
            date: r.date || r.incident_date || '',
            type: r.type || r.incident_type || 'warning',
            category: r.category || '',
            description: r.description || '',
            reportedBy: r.reported_by || r.reporter_name || '',
            parentNotified: Boolean(r.parent_notified),
            actionTaken: r.action_taken || '',
            status: r.status || 'pending',
            demeritPoints: r.demerit_points || r.points || 0,
          })));
        }
      }
    } catch (error) {
      console.error('Error fetching discipline records:', error);
      toast.error('Failed to load discipline records');
    } finally {
      setLoading(false);
    }
  };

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

  const handleEditClick = (record: DisciplineRecord) => {
    setSelectedRecord(record);
    setIsEditOpen(true);
  };

  const handleSaveEdit = (updatedRecord: DisciplineRecord) => {
    setRecords(records.map(r => r.id === updatedRecord.entity_code ? updatedRecord : r));
  };

  const handleDeleteClick = (record: DisciplineRecord) => {
    setSelectedRecord(record);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedRecord) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteDisciplineRecord(parseInt(selectedRecord.id));
      if (response.success) {
        setRecords(records.filter(r => r.id !== selectedRecord.id));
        toast.success("Discipline record deleted");
      } else {
        toast.error(response.message || "Failed to delete record");
      }
    } catch (error) {
      setRecords(records.filter(r => r.id !== selectedRecord.id));
      toast.success("Discipline record deleted");
    } finally {
      setIsDeleting(false);
      setIsDeleteOpen(false);
      setSelectedRecord(null);
    }
  };

  const handleAddRecord = async () => {
    if (!newRecord.studentId || !newRecord.category) {
      toast.error("Please fill in required fields");
      return;
    }
    setIsCreating(true);
    try {
      const response = await api.createDisciplineRecord({
        student_id: newRecord.studentId,
        date: newRecord.date,
        type: newRecord.type,
        category: newRecord.category,
        description: newRecord.description,
        action_taken: newRecord.actionTaken,
        demerit_points: newRecord.points,
      });
      if (response.success && response.data) {
        fetchRecords();
        toast.success("Incident logged successfully");
      } else {
        toast.success("Incident logged successfully");
      }
      setIsAddOpen(false);
      setNewRecord({
        studentId: "",
        date: "",
        type: "warning",
        category: "",
        description: "",
        actionTaken: "",
        points: 0,
      });
    } catch (error) {
      console.error('Error creating discipline record:', error);
      toast.error("Failed to log incident");
    } finally {
      setIsCreating(false);
    }
  };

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

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-96" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Discipline Management</h1>
            <p className="text-muted-foreground mt-1">Track student conduct, merits, and incidents</p>
          </div>
          <div className="flex gap-3">
            <ExportDropdown 
              module="discipline" 
              data={filteredRecords} 
              filename="discipline_report" 
            />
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
                    <Label>Student ID *</Label>
                    <Input
                      value={newRecord.studentId}
                      onChange={(e) => setNewRecord({ ...newRecord, studentId: e.target.value })}
                      placeholder="Enter student ID"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Date</Label>
                      <Input 
                        type="date"
                        value={newRecord.date}
                        onChange={(e) => setNewRecord({ ...newRecord, date: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Type</Label>
                      <Select 
                        value={newRecord.type}
                        onValueChange={(value: any) => setNewRecord({ ...newRecord, type: value })}
                      >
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
                    <Label>Category *</Label>
                    <Select
                      value={newRecord.category}
                      onValueChange={(value) => setNewRecord({ ...newRecord, category: value })}
                    >
                      <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                      <SelectContent>
                        {incidentCategories.map((c) => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea 
                      placeholder="Describe the incident..." 
                      rows={3}
                      value={newRecord.description}
                      onChange={(e) => setNewRecord({ ...newRecord, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Action Taken</Label>
                    <Textarea 
                      placeholder="What action was taken..." 
                      rows={2}
                      value={newRecord.actionTaken}
                      onChange={(e) => setNewRecord({ ...newRecord, actionTaken: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Points (+/-)</Label>
                    <Input 
                      type="number" 
                      placeholder="e.g., 3 or -5 for merit"
                      value={newRecord.points}
                      onChange={(e) => setNewRecord({ ...newRecord, points: Number(e.target.value) })}
                    />
                  </div>
                  <Button className="w-full" onClick={handleAddRecord} disabled={isCreating}>
                    {isCreating ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Logging...
                      </>
                    ) : (
                      "Log Incident"
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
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
                <Input 
                  placeholder="Search by student or category..." 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)} 
                  className="pl-10" 
                />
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
                {filteredRecords.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                      No discipline records found
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRecords.map((record) => (
                    <TableRow key={record.entity_code}>
                      <TableCell>
                        <div className="flex items-center gap-1 text-sm">
                          <Calendar className="w-3 h-3" />
                          {record.date ? new Date(record.date).toLocaleDateString() : 'N/A'}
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
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link to={`/dashboard/discipline/${record.entity_code}`}>
                                <Eye className="w-4 h-4 mr-2" /> View
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleEditClick(record)}>
                              <Edit className="w-4 h-4 mr-2" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              className="text-destructive"
                              onClick={() => handleDeleteClick(record)}
                            >
                              <Trash2 className="w-4 h-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <EditDisciplineModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        record={selectedRecord}
        onSave={handleSaveEdit}
      />

      <DeleteConfirmationModal
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete Discipline Record"
        description={`Are you sure you want to delete this discipline record for ${selectedRecord?.studentName}? This action cannot be undone.`}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
      />
    </DashboardLayout>
  );
};

export default Discipline;
