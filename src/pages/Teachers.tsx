import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Download,
  MoreVertical,
  Eye,
  Edit,
  Trash2,
  Mail,
  Phone,
  BookOpen,
  Users,
  Award,
  Calendar,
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
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface Teacher {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  qualification: string;
  specialization: string;
  subjects: string[];
  classes: string[];
  experienceYears: number;
  salary: number;
  status: "active" | "inactive" | "on_leave";
  hireDate: string;
}

const initialTeachers: Teacher[] = [
  {
    id: "1",
    employeeId: "TCH2024001",
    firstName: "Dr. Sarah",
    lastName: "van der Berg",
    email: "sarah.vdb@academixy.com",
    phone: "+27 82 111 2222",
    qualification: "PhD Mathematics",
    specialization: "Advanced Calculus",
    subjects: ["Mathematics", "Statistics"],
    classes: ["Grade 11A", "Grade 12A"],
    experienceYears: 12,
    salary: 45000,
    status: "active",
    hireDate: "2018-01-15",
  },
  {
    id: "2",
    employeeId: "TCH2024002",
    firstName: "Mr. Thabo",
    lastName: "Molefe",
    email: "thabo.m@academixy.com",
    phone: "+27 83 222 3333",
    qualification: "MEd Science Education",
    specialization: "Physics & Chemistry",
    subjects: ["Physical Sciences", "Natural Sciences"],
    classes: ["Grade 10A", "Grade 10B", "Grade 11B"],
    experienceYears: 8,
    salary: 38000,
    status: "active",
    hireDate: "2020-06-01",
  },
  {
    id: "3",
    employeeId: "TCH2024003",
    firstName: "Ms. Priya",
    lastName: "Naidoo",
    email: "priya.n@academixy.com",
    phone: "+27 84 333 4444",
    qualification: "BA Hons English",
    specialization: "Literature & Creative Writing",
    subjects: ["English Home Language", "English FAL"],
    classes: ["Grade 9A", "Grade 9B", "Grade 10A"],
    experienceYears: 6,
    salary: 32000,
    status: "active",
    hireDate: "2021-01-10",
  },
  {
    id: "4",
    employeeId: "TCH2024004",
    firstName: "Mr. John",
    lastName: "Smith",
    email: "john.s@academixy.com",
    phone: "+27 85 444 5555",
    qualification: "BSc Computer Science",
    specialization: "Information Technology",
    subjects: ["CAT", "IT"],
    classes: ["Grade 10A", "Grade 11A", "Grade 12A"],
    experienceYears: 4,
    salary: 35000,
    status: "on_leave",
    hireDate: "2022-03-01",
  },
];

const Teachers = () => {
  const [teachers, setTeachers] = useState<Teacher[]>(initialTeachers);
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [newTeacher, setNewTeacher] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    qualification: "",
    specialization: "",
    experienceYears: 0,
    salary: 0,
  });
  const { toast } = useToast();

  const allSubjects = [...new Set(teachers.flatMap((t) => t.subjects))];

  const filteredTeachers = teachers.filter((teacher) => {
    const matchesSearch =
      teacher.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.lastName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.employeeId.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject =
      subjectFilter === "all" || teacher.subjects.includes(subjectFilter);
    const matchesStatus =
      statusFilter === "all" || teacher.status === statusFilter;
    return matchesSearch && matchesSubject && matchesStatus;
  });

  const handleAddTeacher = () => {
    const teacher: Teacher = {
      id: String(teachers.length + 1),
      employeeId: `TCH${new Date().getFullYear()}${String(teachers.length + 1).padStart(3, "0")}`,
      ...newTeacher,
      subjects: [],
      classes: [],
      status: "active",
      hireDate: new Date().toISOString().split("T")[0],
    };
    setTeachers([...teachers, teacher]);
    setNewTeacher({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      qualification: "",
      specialization: "",
      experienceYears: 0,
      salary: 0,
    });
    setIsAddDialogOpen(false);
    toast({
      title: "Teacher Added",
      description: `${teacher.firstName} ${teacher.lastName} has been added successfully.`,
    });
  };

  const handleEditTeacher = () => {
    if (!editingTeacher) return;
    setTeachers(
      teachers.map((t) => (t.id === editingTeacher.id ? editingTeacher : t))
    );
    setIsEditDialogOpen(false);
    setEditingTeacher(null);
    toast({
      title: "Teacher Updated",
      description: "Teacher information has been updated successfully.",
    });
  };

  const handleDeleteTeacher = (id: string) => {
    setTeachers(teachers.filter((t) => t.id !== id));
    toast({
      title: "Teacher Removed",
      description: "The teacher record has been deleted.",
      variant: "destructive",
    });
  };

  const getStatusBadge = (status: Teacher["status"]) => {
    switch (status) {
      case "active":
        return (
          <Badge className="bg-success/10 text-success border-success/20">
            Active
          </Badge>
        );
      case "inactive":
        return (
          <Badge className="bg-muted text-muted-foreground">Inactive</Badge>
        );
      case "on_leave":
        return (
          <Badge className="bg-warning/10 text-warning border-warning/20">
            On Leave
          </Badge>
        );
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">
              Teachers
            </h1>
            <p className="text-muted-foreground font-body mt-1">
              Manage all teaching staff and their assignments
            </p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Add Teacher
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">
                  Add New Teacher
                </DialogTitle>
                <DialogDescription className="font-body">
                  Fill in the teacher details to add them to the system.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>First Name</Label>
                    <Input
                      value={newTeacher.firstName}
                      onChange={(e) =>
                        setNewTeacher({
                          ...newTeacher,
                          firstName: e.target.value,
                        })
                      }
                      placeholder="Sarah"
                    />
                  </div>
                  <div>
                    <Label>Last Name</Label>
                    <Input
                      value={newTeacher.lastName}
                      onChange={(e) =>
                        setNewTeacher({
                          ...newTeacher,
                          lastName: e.target.value,
                        })
                      }
                      placeholder="van der Berg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={newTeacher.email}
                      onChange={(e) =>
                        setNewTeacher({ ...newTeacher, email: e.target.value })
                      }
                      placeholder="teacher@academixy.com"
                    />
                  </div>
                  <div>
                    <Label>Phone</Label>
                    <Input
                      value={newTeacher.phone}
                      onChange={(e) =>
                        setNewTeacher({ ...newTeacher, phone: e.target.value })
                      }
                      placeholder="+27 82 123 4567"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Qualification</Label>
                    <Input
                      value={newTeacher.qualification}
                      onChange={(e) =>
                        setNewTeacher({
                          ...newTeacher,
                          qualification: e.target.value,
                        })
                      }
                      placeholder="PhD Mathematics"
                    />
                  </div>
                  <div>
                    <Label>Specialization</Label>
                    <Input
                      value={newTeacher.specialization}
                      onChange={(e) =>
                        setNewTeacher({
                          ...newTeacher,
                          specialization: e.target.value,
                        })
                      }
                      placeholder="Advanced Calculus"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Experience (Years)</Label>
                    <Input
                      type="number"
                      value={newTeacher.experienceYears}
                      onChange={(e) =>
                        setNewTeacher({
                          ...newTeacher,
                          experienceYears: parseInt(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Monthly Salary (R)</Label>
                    <Input
                      type="number"
                      value={newTeacher.salary}
                      onChange={(e) =>
                        setNewTeacher({
                          ...newTeacher,
                          salary: parseInt(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => setIsAddDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button variant="gold" onClick={handleAddTeacher}>
                  Add Teacher
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <Users className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {teachers.length}
                </p>
                <p className="text-sm text-muted-foreground font-body">
                  Total Teachers
                </p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <Award className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {teachers.filter((t) => t.status === "active").length}
                </p>
                <p className="text-sm text-muted-foreground font-body">
                  Active
                </p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {allSubjects.length}
                </p>
                <p className="text-sm text-muted-foreground font-body">
                  Subjects
                </p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-warning/10 flex items-center justify-center">
                <Calendar className="w-6 h-6 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {teachers.filter((t) => t.status === "on_leave").length}
                </p>
                <p className="text-sm text-muted-foreground font-body">
                  On Leave
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters & Search */}
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search teachers by name, email, or ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Subjects</SelectItem>
                  {allSubjects.map((subject) => (
                    <SelectItem key={subject} value={subject}>
                      {subject}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="on_leave">On Leave</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Export
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Teachers Table */}
        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden md:table-cell">
                    Contact
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">
                    Subjects
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Experience
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTeachers.map((teacher, index) => (
                  <motion.tr
                    key={teacher.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="group"
                  >
                    <TableCell className="font-mono text-sm">
                      {teacher.employeeId}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-hero flex items-center justify-center text-primary-foreground text-sm font-medium">
                          {teacher.firstName[0]}
                          {teacher.lastName[0]}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {teacher.firstName} {teacher.lastName}
                          </p>
                          <p className="text-xs text-muted-foreground hidden sm:block">
                            {teacher.qualification}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="space-y-1">
                        <p className="text-sm flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {teacher.phone}
                        </p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {teacher.email}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {teacher.subjects.slice(0, 2).map((subject) => (
                          <Badge
                            key={subject}
                            variant="outline"
                            className="text-xs"
                          >
                            {subject}
                          </Badge>
                        ))}
                        {teacher.subjects.length > 2 && (
                          <Badge variant="outline" className="text-xs">
                            +{teacher.subjects.length - 2}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {teacher.experienceYears} years
                    </TableCell>
                    <TableCell>{getStatusBadge(teacher.status)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link to={`/dashboard/teachers/${teacher.id}`}>
                              <Eye className="w-4 h-4 mr-2" />
                              View Profile
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setEditingTeacher(teacher);
                              setIsEditDialogOpen(true);
                            }}
                          >
                            <Edit className="w-4 h-4 mr-2" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => handleDeleteTeacher(teacher.id)}
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">
                Edit Teacher
              </DialogTitle>
            </DialogHeader>
            {editingTeacher && (
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>First Name</Label>
                    <Input
                      value={editingTeacher.firstName}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          firstName: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Last Name</Label>
                    <Input
                      value={editingTeacher.lastName}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          lastName: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Email</Label>
                    <Input
                      value={editingTeacher.email}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          email: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Phone</Label>
                    <Input
                      value={editingTeacher.phone}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          phone: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Status</Label>
                    <Select
                      value={editingTeacher.status}
                      onValueChange={(value: Teacher["status"]) =>
                        setEditingTeacher({ ...editingTeacher, status: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                        <SelectItem value="on_leave">On Leave</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Monthly Salary (R)</Label>
                    <Input
                      type="number"
                      value={editingTeacher.salary}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          salary: parseInt(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setIsEditDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="gold" onClick={handleEditTeacher}>
                Save Changes
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Teachers;
