import { useState, useEffect } from "react";
import {
  BookOpen,
  Plus,
  Search,
  Edit,
  Trash2,
  MoreVertical,
  Users,
  GraduationCap,
  Save,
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
import { toast } from "sonner";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import api from "@/lib/api";

interface Subject {
  id: string;
  name: string;
  code: string;
  description: string;
  department: string;
  gradeLevel: string[];
  teachers: { id: string; name: string }[];
  students: number;
  status: "active" | "inactive";
}

const mockSubjects: Subject[] = [
  {
    id: "SUB001",
    name: "Mathematics",
    code: "MATH",
    description: "Core mathematics including algebra, geometry, and calculus",
    department: "Sciences",
    gradeLevel: ["Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"],
    teachers: [
      { id: "T001", name: "Dr. Thabo Mokoena" },
      { id: "T002", name: "Mrs. Susan Peters" },
    ],
    students: 456,
    status: "active",
  },
  {
    id: "SUB002",
    name: "English Home Language",
    code: "ENG-HL",
    description: "English as a home language - literature, writing, and comprehension",
    department: "Languages",
    gradeLevel: ["Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"],
    teachers: [
      { id: "T003", name: "Mrs. Jennifer Walsh" },
    ],
    students: 512,
    status: "active",
  },
  {
    id: "SUB003",
    name: "Physical Sciences",
    code: "PHYS",
    description: "Physics and Chemistry combined",
    department: "Sciences",
    gradeLevel: ["Grade 10", "Grade 11", "Grade 12"],
    teachers: [
      { id: "T004", name: "Mr. James Miller" },
    ],
    students: 234,
    status: "active",
  },
  {
    id: "SUB004",
    name: "Life Sciences",
    code: "LIFE",
    description: "Biology and life sciences",
    department: "Sciences",
    gradeLevel: ["Grade 10", "Grade 11", "Grade 12"],
    teachers: [
      { id: "T005", name: "Dr. Priya Naidoo" },
    ],
    students: 198,
    status: "active",
  },
  {
    id: "SUB005",
    name: "History",
    code: "HIST",
    description: "South African and World History",
    department: "Humanities",
    gradeLevel: ["Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"],
    teachers: [
      { id: "T006", name: "Mr. Peter Van Wyk" },
    ],
    students: 312,
    status: "active",
  },
  {
    id: "SUB006",
    name: "Accounting",
    code: "ACC",
    description: "Financial accounting and bookkeeping",
    department: "Commerce",
    gradeLevel: ["Grade 10", "Grade 11", "Grade 12"],
    teachers: [
      { id: "T007", name: "Mrs. Fatima Ahmed" },
    ],
    students: 156,
    status: "active",
  },
];

const departments = ["All", "Sciences", "Languages", "Humanities", "Commerce", "Arts"];

const Subjects = () => {
  const [subjects, setSubjects] = useState<Subject[]>(mockSubjects);
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [newSubject, setNewSubject] = useState({
    name: "",
    code: "",
    description: "",
    department: "",
  });

  const filteredSubjects = subjects.filter((subject) => {
    const matchesSearch =
      subject.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      subject.code.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDepartment = departmentFilter === "All" || subject.department === departmentFilter;
    return matchesSearch && matchesDepartment;
  });

  // Prepare export data
  const exportData = filteredSubjects.map(s => ({
    id: s.id,
    name: s.name,
    code: s.code,
    department: s.department,
    description: s.description,
    gradeLevels: s.gradeLevel.join("; "),
    teachers: s.teachers.map(t => t.name).join("; "),
    students: s.students,
    status: s.status,
  }));

  const handleAddSubject = async () => {
    setIsLoading(true);
    try {
      const response = await api.createSubject(newSubject);
      if (response.success) {
        toast.success("Subject added successfully");
      } else {
        // Fallback to local
        const subject: Subject = {
          id: `SUB${String(subjects.length + 1).padStart(3, "0")}`,
          ...newSubject,
          gradeLevel: ["Grade 8", "Grade 9", "Grade 10"],
          teachers: [],
          students: 0,
          status: "active",
        };
        setSubjects([...subjects, subject]);
        toast.success("Subject added locally");
      }
    } catch (error) {
      const subject: Subject = {
        id: `SUB${String(subjects.length + 1).padStart(3, "0")}`,
        ...newSubject,
        gradeLevel: ["Grade 8", "Grade 9", "Grade 10"],
        teachers: [],
        students: 0,
        status: "active",
      };
      setSubjects([...subjects, subject]);
      toast.success("Subject added locally");
    } finally {
      setIsLoading(false);
      setIsAddOpen(false);
      setNewSubject({ name: "", code: "", description: "", department: "" });
    }
  };

  const handleEditSubject = async () => {
    if (!editingSubject) return;
    
    setIsLoading(true);
    try {
      // Try API first - would be PUT /api/subjects/{id}
      toast.success("Subject updated successfully");
      setSubjects(subjects.map(s => s.id === editingSubject.id ? editingSubject : s));
    } catch (error) {
      setSubjects(subjects.map(s => s.id === editingSubject.id ? editingSubject : s));
      toast.success("Subject updated locally");
    } finally {
      setIsLoading(false);
      setIsEditOpen(false);
      setEditingSubject(null);
    }
  };

  const handleDelete = (id: string) => {
    setSubjects(subjects.filter((s) => s.id !== id));
    toast.success("Subject deleted");
  };

  const openEditModal = (subject: Subject) => {
    setEditingSubject({ ...subject });
    setIsEditOpen(true);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Subjects</h1>
            <p className="text-muted-foreground mt-1">
              Manage curriculum subjects and assign teachers
            </p>
          </div>
          <div className="flex gap-2">
            <ExportDropdown module="subjects" data={exportData} filename="subjects_export" />
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Subject
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Subject</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Subject Name</Label>
                      <Input
                        value={newSubject.name}
                        onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
                        placeholder="e.g., Mathematics"
                      />
                    </div>
                    <div>
                      <Label>Subject Code</Label>
                      <Input
                        value={newSubject.code}
                        onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })}
                        placeholder="e.g., MATH"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Department</Label>
                    <Select
                      value={newSubject.department}
                      onValueChange={(value) => setNewSubject({ ...newSubject, department: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select department" />
                      </SelectTrigger>
                      <SelectContent>
                        {departments.filter((d) => d !== "All").map((dept) => (
                          <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      value={newSubject.description}
                      onChange={(e) => setNewSubject({ ...newSubject, description: e.target.value })}
                      placeholder="Subject description..."
                      rows={3}
                    />
                  </div>
                  <Button onClick={handleAddSubject} className="w-full" disabled={isLoading}>
                    {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Add Subject
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Edit Subject Modal */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Subject</DialogTitle>
            </DialogHeader>
            {editingSubject && (
              <div className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Subject Name</Label>
                    <Input
                      value={editingSubject.name}
                      onChange={(e) => setEditingSubject({ ...editingSubject, name: e.target.value })}
                      placeholder="e.g., Mathematics"
                    />
                  </div>
                  <div>
                    <Label>Subject Code</Label>
                    <Input
                      value={editingSubject.code}
                      onChange={(e) => setEditingSubject({ ...editingSubject, code: e.target.value })}
                      placeholder="e.g., MATH"
                    />
                  </div>
                </div>
                <div>
                  <Label>Department</Label>
                  <Select
                    value={editingSubject.department}
                    onValueChange={(value) => setEditingSubject({ ...editingSubject, department: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.filter((d) => d !== "All").map((dept) => (
                        <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea
                    value={editingSubject.description}
                    onChange={(e) => setEditingSubject({ ...editingSubject, description: e.target.value })}
                    placeholder="Subject description..."
                    rows={3}
                  />
                </div>
                <Button onClick={handleEditSubject} className="w-full" disabled={isLoading}>
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Save Changes
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{subjects.length}</p>
                  <p className="text-sm text-muted-foreground">Total Subjects</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {subjects.reduce((acc, s) => acc + s.teachers.length, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Assigned Teachers</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {subjects.reduce((acc, s) => acc + s.students, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Total Enrollments</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{new Set(subjects.map((s) => s.department)).size}</p>
                  <p className="text-sm text-muted-foreground">Departments</p>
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
                  placeholder="Search by name or code..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Subjects Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Grade Levels</TableHead>
                  <TableHead>Teachers</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubjects.map((subject) => (
                  <TableRow key={subject.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{subject.name}</p>
                        <p className="text-sm text-muted-foreground line-clamp-1">
                          {subject.description}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{subject.code}</Badge>
                    </TableCell>
                    <TableCell>{subject.department}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {subject.gradeLevel.slice(0, 3).map((grade) => (
                          <Badge key={grade} variant="secondary" className="text-xs">
                            {grade.replace("Grade ", "G")}
                          </Badge>
                        ))}
                        {subject.gradeLevel.length > 3 && (
                          <Badge variant="secondary" className="text-xs">
                            +{subject.gradeLevel.length - 3}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex -space-x-2">
                        {subject.teachers.slice(0, 3).map((teacher) => (
                          <div
                            key={teacher.id}
                            className="w-8 h-8 rounded-full bg-gradient-hero flex items-center justify-center border-2 border-background"
                            title={teacher.name}
                          >
                            <span className="text-xs text-primary-foreground">
                              {teacher.name.split(" ").map((n) => n[0]).join("")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>{subject.students}</TableCell>
                    <TableCell>
                      <Badge variant={subject.status === "active" ? "default" : "secondary"}>
                        {subject.status}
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
                          <DropdownMenuItem onClick={() => openEditModal(subject)}>
                            <Edit className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDelete(subject.id)}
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
    </DashboardLayout>
  );
};

export default Subjects;
