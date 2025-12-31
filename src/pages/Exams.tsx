import { useState } from "react";
import {
  FileText,
  Plus,
  Search,
  Calendar,
  Clock,
  MapPin,
  Edit,
  Trash2,
  MoreVertical,
  Users,
  CheckCircle2,
  AlertCircle,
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
import { EditExamModal } from "@/components/modals/EditExamModal";
import { DeleteConfirmationModal } from "@/components/modals/DeleteConfirmationModal";
import { ExportDropdown } from "@/components/export/ExportDropdown";

interface Exam {
  id: string;
  name: string;
  subject: string;
  grade: string;
  date: string;
  startTime: string;
  duration: number;
  venue: string;
  totalMarks: number;
  passMarks: number;
  students: number;
  status: "scheduled" | "ongoing" | "completed" | "cancelled";
  type: "mid-term" | "final" | "practical" | "oral";
}

const mockExams: Exam[] = [
  {
    id: "EX001",
    name: "Mathematics Mid-Term",
    subject: "Mathematics",
    grade: "Grade 10",
    date: "2024-03-15",
    startTime: "09:00",
    duration: 120,
    venue: "Hall A",
    totalMarks: 100,
    passMarks: 40,
    students: 156,
    status: "scheduled",
    type: "mid-term",
  },
  {
    id: "EX002",
    name: "English Final Exam",
    subject: "English",
    grade: "Grade 12",
    date: "2024-03-18",
    startTime: "10:00",
    duration: 180,
    venue: "Main Hall",
    totalMarks: 150,
    passMarks: 60,
    students: 118,
    status: "scheduled",
    type: "final",
  },
  {
    id: "EX003",
    name: "Physics Practical",
    subject: "Physical Sciences",
    grade: "Grade 11",
    date: "2024-03-10",
    startTime: "14:00",
    duration: 90,
    venue: "Lab 1",
    totalMarks: 50,
    passMarks: 20,
    students: 45,
    status: "completed",
    type: "practical",
  },
  {
    id: "EX004",
    name: "History Oral Assessment",
    subject: "History",
    grade: "Grade 9",
    date: "2024-03-12",
    startTime: "08:00",
    duration: 15,
    venue: "Room 201",
    totalMarks: 30,
    passMarks: 12,
    students: 32,
    status: "completed",
    type: "oral",
  },
  {
    id: "EX005",
    name: "Life Sciences Mid-Term",
    subject: "Life Sciences",
    grade: "Grade 10",
    date: "2024-03-20",
    startTime: "09:00",
    duration: 120,
    venue: "Hall B",
    totalMarks: 100,
    passMarks: 40,
    students: 142,
    status: "scheduled",
    type: "mid-term",
  },
];

const Exams = () => {
  const [exams, setExams] = useState<Exam[]>(mockExams);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newExam, setNewExam] = useState({
    name: "",
    subject: "",
    grade: "",
    date: "",
    startTime: "",
    duration: 120,
    venue: "",
    totalMarks: 100,
    passMarks: 40,
    type: "mid-term" as const,
  });

  const handleEdit = (exam: Exam) => {
    setSelectedExam(exam);
    setIsEditOpen(true);
  };

  const handleSaveEdit = (updatedExam: Exam) => {
    setExams(exams.map((e) => e.id === updatedExam.id ? { ...e, ...updatedExam } : e));
  };

  const handleDeleteClick = (exam: Exam) => {
    setSelectedExam(exam);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedExam) return;
    
    setIsDeleting(true);
    try {
      // Simulate API call - replace with real API
      await new Promise((resolve) => setTimeout(resolve, 500));
      setExams(exams.filter((e) => e.id !== selectedExam.id));
      toast.success(`Exam "${selectedExam.name}" deleted successfully`);
      setIsDeleteOpen(false);
      setSelectedExam(null);
    } catch (error) {
      toast.error("Failed to delete exam");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredExams = exams.filter((exam) => {
    const matchesSearch =
      exam.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      exam.subject.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || exam.status === statusFilter;
    const matchesType = typeFilter === "all" || exam.type === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const handleAddExam = () => {
    const exam: Exam = {
      id: `EX${String(exams.length + 1).padStart(3, "0")}`,
      ...newExam,
      students: 0,
      status: "scheduled",
    };
    setExams([...exams, exam]);
    setIsAddOpen(false);
    toast.success("Exam scheduled successfully");
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "scheduled": return "default";
      case "ongoing": return "secondary";
      case "completed": return "outline";
      case "cancelled": return "destructive";
      default: return "default";
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "final": return "bg-destructive/10 text-destructive";
      case "mid-term": return "bg-primary/10 text-primary";
      case "practical": return "bg-success/10 text-success";
      case "oral": return "bg-warning/10 text-warning";
      default: return "bg-muted text-muted-foreground";
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Examinations</h1>
            <p className="text-muted-foreground mt-1">
              Schedule and manage exams and assessments
            </p>
          </div>
          <div className="flex gap-3">
            <ExportDropdown 
              module="exams" 
              data={filteredExams} 
              filename="exams_report" 
            />
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Schedule Exam
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Schedule New Exam</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 mt-4">
                <div>
                  <Label>Exam Name</Label>
                  <Input
                    value={newExam.name}
                    onChange={(e) => setNewExam({ ...newExam, name: e.target.value })}
                    placeholder="e.g., Mathematics Mid-Term"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Subject</Label>
                    <Select
                      value={newExam.subject}
                      onValueChange={(value) => setNewExam({ ...newExam, subject: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Mathematics">Mathematics</SelectItem>
                        <SelectItem value="English">English</SelectItem>
                        <SelectItem value="Physical Sciences">Physical Sciences</SelectItem>
                        <SelectItem value="Life Sciences">Life Sciences</SelectItem>
                        <SelectItem value="History">History</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Grade</Label>
                    <Select
                      value={newExam.grade}
                      onValueChange={(value) => setNewExam({ ...newExam, grade: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {[8, 9, 10, 11, 12].map((g) => (
                          <SelectItem key={g} value={`Grade ${g}`}>Grade {g}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Date</Label>
                    <Input
                      type="date"
                      value={newExam.date}
                      onChange={(e) => setNewExam({ ...newExam, date: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Start Time</Label>
                    <Input
                      type="time"
                      value={newExam.startTime}
                      onChange={(e) => setNewExam({ ...newExam, startTime: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Duration (mins)</Label>
                    <Input
                      type="number"
                      value={newExam.duration}
                      onChange={(e) => setNewExam({ ...newExam, duration: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label>Venue</Label>
                    <Input
                      value={newExam.venue}
                      onChange={(e) => setNewExam({ ...newExam, venue: e.target.value })}
                      placeholder="e.g., Hall A"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Total Marks</Label>
                    <Input
                      type="number"
                      value={newExam.totalMarks}
                      onChange={(e) => setNewExam({ ...newExam, totalMarks: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label>Pass Marks</Label>
                    <Input
                      type="number"
                      value={newExam.passMarks}
                      onChange={(e) => setNewExam({ ...newExam, passMarks: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label>Type</Label>
                    <Select
                      value={newExam.type}
                      onValueChange={(value: any) => setNewExam({ ...newExam, type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mid-term">Mid-Term</SelectItem>
                        <SelectItem value="final">Final</SelectItem>
                        <SelectItem value="practical">Practical</SelectItem>
                        <SelectItem value="oral">Oral</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button onClick={handleAddExam} className="w-full">
                  Schedule Exam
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
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{exams.length}</p>
                  <p className="text-sm text-muted-foreground">Total Exams</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {exams.filter((e) => e.status === "scheduled").length}
                  </p>
                  <p className="text-sm text-muted-foreground">Scheduled</p>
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
                  <p className="text-2xl font-bold">
                    {exams.filter((e) => e.status === "completed").length}
                  </p>
                  <p className="text-sm text-muted-foreground">Completed</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {exams.reduce((acc, e) => acc + e.students, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Total Students</p>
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
                  placeholder="Search exams..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="ongoing">Ongoing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="mid-term">Mid-Term</SelectItem>
                  <SelectItem value="final">Final</SelectItem>
                  <SelectItem value="practical">Practical</SelectItem>
                  <SelectItem value="oral">Oral</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Exams Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Exam</TableHead>
                  <TableHead>Subject / Grade</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Venue</TableHead>
                  <TableHead>Marks</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredExams.map((exam) => (
                  <TableRow key={exam.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{exam.name}</p>
                        <Badge className={`text-xs ${getTypeColor(exam.type)}`}>
                          {exam.type}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{exam.subject}</p>
                        <p className="text-sm text-muted-foreground">{exam.grade}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <Calendar className="w-3 h-3" />
                        {new Date(exam.date).toLocaleDateString()}
                      </div>
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        {exam.startTime} ({exam.duration} mins)
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {exam.venue}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p>Total: {exam.totalMarks}</p>
                        <p className="text-muted-foreground">Pass: {exam.passMarks}</p>
                      </div>
                    </TableCell>
                    <TableCell>{exam.students}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusColor(exam.status)}>
                        {exam.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleEdit(exam)}>
                            <Edit className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDeleteClick(exam)}
                            className="text-destructive"
                          >
                            <Trash2 className="w-4 h-4 mr-2" /> Delete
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
      </div>

      <EditExamModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        exam={selectedExam}
        onSave={handleSaveEdit}
      />

      <DeleteConfirmationModal
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete Exam"
        description={`Are you sure you want to delete "${selectedExam?.name}"? This action cannot be undone.`}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
      />
    </DashboardLayout>
  );
};

export default Exams;
