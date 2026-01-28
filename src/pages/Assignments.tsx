import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Plus,
  Search,
  Calendar,
  Clock,
  Eye,
  Edit,
  Trash2,
  MoreVertical,
  CheckCircle2,
  AlertCircle,
  FileText,
  Upload,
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
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";

interface Assignment {
  entity_code: string;
  title: string;
  subject: string;
  class: string;
  description: string;
  dueDate: string;
  totalMarks: number;
  assignedBy: string;
  totalStudents: number;
  submitted: number;
  graded: number;
  status: "active" | "closed" | "draft";
  type: "homework" | "project" | "essay" | "practical";
}

const mockAssignments: Assignment[] = [
  {
    id: "A001",
    title: "Quadratic Equations Practice",
    subject: "Mathematics",
    class: "Grade 10A",
    description: "Complete exercises 1-20 from Chapter 5",
    dueDate: "2024-03-20",
    totalMarks: 50,
    assignedBy: "Dr. Thabo Mokoena",
    totalStudents: 35,
    submitted: 28,
    graded: 20,
    status: "active",
    type: "homework",
  },
  {
    id: "A002",
    title: "Shakespeare Essay",
    subject: "English",
    class: "Grade 11B",
    description: "Write a 1500-word essay analyzing themes in Hamlet",
    dueDate: "2024-03-25",
    totalMarks: 100,
    assignedBy: "Mrs. Jennifer Walsh",
    totalStudents: 32,
    submitted: 15,
    graded: 0,
    status: "active",
    type: "essay",
  },
  {
    id: "A003",
    title: "Science Fair Project",
    subject: "Physical Sciences",
    class: "Grade 10B",
    description: "Design and conduct an experiment demonstrating Newton's laws",
    dueDate: "2024-04-15",
    totalMarks: 150,
    assignedBy: "Mr. James Miller",
    totalStudents: 30,
    submitted: 0,
    graded: 0,
    status: "active",
    type: "project",
  },
  {
    id: "A004",
    title: "Lab Report: Photosynthesis",
    subject: "Life Sciences",
    class: "Grade 11A",
    description: "Document the photosynthesis experiment and analyze results",
    dueDate: "2024-03-10",
    totalMarks: 40,
    assignedBy: "Dr. Priya Naidoo",
    totalStudents: 28,
    submitted: 28,
    graded: 28,
    status: "closed",
    type: "practical",
  },
  {
    id: "A005",
    title: "World War II Research",
    subject: "History",
    class: "Grade 9A",
    description: "Research paper on the causes and effects of WWII",
    dueDate: "2024-03-18",
    totalMarks: 80,
    assignedBy: "Mr. Peter Van Wyk",
    totalStudents: 36,
    submitted: 30,
    graded: 25,
    status: "active",
    type: "essay",
  },
];

const Assignments = () => {
  const [assignments, setAssignments] = useState<Assignment[]>(() => {
    const stored = localStorage.getItem("assignments");
    return stored ? JSON.parse(stored) : mockAssignments;
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmissionsOpen, setIsSubmissionsOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [newAssignment, setNewAssignment] = useState({
    title: "",
    subject: "",
    class: "",
    description: "",
    dueDate: "",
    totalMarks: 50,
    type: "homework" as const,
  });

  // Save assignments to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem("assignments", JSON.stringify(assignments));
  }, [assignments]);

  const filteredAssignments = assignments.filter((assignment) => {
    const matchesSearch =
      assignment.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      assignment.subject.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || assignment.status === statusFilter;
    const matchesType = typeFilter === "all" || assignment.type === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const handleAddAssignment = () => {
    const assignment: Assignment = {
      id: `A${String(assignments.length + 1).padStart(3, "0")}`,
      ...newAssignment,
      assignedBy: "Current Teacher",
      totalStudents: 30,
      submitted: 0,
      graded: 0,
      status: "active",
    };
    setAssignments([...assignments, assignment]);
    setIsAddOpen(false);
    toast.success("Assignment created successfully");
  };

  const handleDelete = (id: string) => {
    setAssignments(assignments.filter((a) => a.id !== id));
    toast.success("Assignment deleted");
  };

  const handleViewSubmissions = (assignment: Assignment) => {
    setSelectedAssignment(assignment);
    setIsSubmissionsOpen(true);
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "homework": return "bg-blue-500/10 text-blue-500";
      case "project": return "bg-purple-500/10 text-purple-500";
      case "essay": return "bg-amber-500/10 text-amber-500";
      case "practical": return "bg-green-500/10 text-green-500";
      default: return "bg-muted text-muted-foreground";
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Assignments</h1>
            <p className="text-muted-foreground mt-1">
              Create and manage class assignments
            </p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Create Assignment
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Create New Assignment</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 mt-4">
                <div>
                  <Label>Title</Label>
                  <Input
                    value={newAssignment.title}
                    onChange={(e) => setNewAssignment({ ...newAssignment, title: e.target.value })}
                    placeholder="Assignment title"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Subject</Label>
                    <Select
                      value={newAssignment.subject}
                      onValueChange={(value) => setNewAssignment({ ...newAssignment, subject: value })}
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
                    <Label>Class</Label>
                    <Select
                      value={newAssignment.class}
                      onValueChange={(value) => setNewAssignment({ ...newAssignment, class: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Grade 8A">Grade 8A</SelectItem>
                        <SelectItem value="Grade 9A">Grade 9A</SelectItem>
                        <SelectItem value="Grade 10A">Grade 10A</SelectItem>
                        <SelectItem value="Grade 11A">Grade 11A</SelectItem>
                        <SelectItem value="Grade 12A">Grade 12A</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea
                    value={newAssignment.description}
                    onChange={(e) => setNewAssignment({ ...newAssignment, description: e.target.value })}
                    placeholder="Assignment instructions..."
                    rows={3}
                  />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Due Date</Label>
                    <div className="relative">
                      <Input
                        type="date"
                        value={newAssignment.dueDate}
                        onChange={(e) => setNewAssignment({ ...newAssignment, dueDate: e.target.value })}
                        className="w-full cursor-pointer"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Total Marks</Label>
                    <Input
                      type="number"
                      value={newAssignment.totalMarks}
                      onChange={(e) => setNewAssignment({ ...newAssignment, totalMarks: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label>Type</Label>
                    <Select
                      value={newAssignment.type}
                      onValueChange={(value: any) => setNewAssignment({ ...newAssignment, type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="homework">Homework</SelectItem>
                        <SelectItem value="project">Project</SelectItem>
                        <SelectItem value="essay">Essay</SelectItem>
                        <SelectItem value="practical">Practical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button onClick={handleAddAssignment} className="w-full">
                  Create Assignment
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <ClipboardList className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{assignments.length}</p>
                  <p className="text-sm text-muted-foreground">Total</p>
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
                    {assignments.filter((a) => a.status === "active").length}
                  </p>
                  <p className="text-sm text-muted-foreground">Active</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Upload className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {assignments.reduce((acc, a) => acc + a.submitted, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Submissions</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {assignments.reduce((acc, a) => acc + a.graded, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Graded</p>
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
                  placeholder="Search assignments..."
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
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="homework">Homework</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                  <SelectItem value="essay">Essay</SelectItem>
                  <SelectItem value="practical">Practical</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Assignments Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Assignment</TableHead>
                  <TableHead>Subject / Class</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Submissions</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssignments.map((assignment) => (
                  <TableRow key={assignment.entity_code}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{assignment.title}</p>
                        <Badge className={`text-xs ${getTypeColor(assignment.type)}`}>
                          {assignment.type}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{assignment.subject}</p>
                        <p className="text-sm text-muted-foreground">{assignment.class}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <Calendar className="w-3 h-3" />
                        {new Date(assignment.dueDate).toLocaleDateString()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p>{assignment.submitted}/{assignment.totalStudents} submitted</p>
                        <p className="text-muted-foreground">{assignment.graded} graded</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <Progress
                          value={(assignment.submitted / assignment.totalStudents) * 100}
                          className="h-2 w-24"
                        />
                        <span className="text-xs text-muted-foreground">
                          {Math.round((assignment.submitted / assignment.totalStudents) * 100)}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          assignment.status === "active"
                            ? "default"
                            : assignment.status === "closed"
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {assignment.status}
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
                          <DropdownMenuItem asChild>
                            <Link to={`/dashboard/assignments/${assignment.entity_code}`}>
                              <Eye className="w-4 h-4 mr-2" /> View
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleViewSubmissions(assignment)}>
                            <FileText className="w-4 h-4 mr-2" /> View Submissions
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Edit className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDelete(assignment.id)}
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

        {/* Submissions Dialog */}
        <Dialog open={isSubmissionsOpen} onOpenChange={setIsSubmissionsOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">
                {selectedAssignment?.title} - Submissions
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <Card>
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold">{selectedAssignment?.totalStudents}</p>
                    <p className="text-sm text-muted-foreground">Total Students</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-success">{selectedAssignment?.submitted}</p>
                    <p className="text-sm text-muted-foreground">Submitted</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-primary">{selectedAssignment?.graded}</p>
                    <p className="text-sm text-muted-foreground">Graded</p>
                  </CardContent>
                </Card>
              </div>
              <div className="text-sm text-muted-foreground">
                <p><strong>Class:</strong> {selectedAssignment?.class}</p>
                <p><strong>Subject:</strong> {selectedAssignment?.subject}</p>
                <p><strong>Due Date:</strong> {selectedAssignment?.dueDate}</p>
                <p><strong>Total Marks:</strong> {selectedAssignment?.totalMarks}</p>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Assignments;
