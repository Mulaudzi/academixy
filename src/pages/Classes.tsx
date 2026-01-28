import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  MoreVertical,
  Eye,
  Edit,
  Trash2,
  Users,
  BookOpen,
  GraduationCap,
  Building,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ExportDropdown } from "@/components/export/ExportDropdown";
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
import { Progress } from "@/components/ui/progress";

interface Class {
  entity_code: string;
  name: string;
  grade: string;
  section: string;
  classTeacher: string;
  classTeacherId: string;
  room: string;
  capacity: number;
  studentCount: number;
  subjects: string[];
  status: "active" | "inactive";
  academicYear: string;
}

const initialClasses: Class[] = [
  {
    id: "1",
    name: "Grade 8A",
    grade: "Grade 8",
    section: "A",
    classTeacher: "Ms. Priya Naidoo",
    classTeacherId: "3",
    room: "Room 101",
    capacity: 40,
    studentCount: 36,
    subjects: ["English", "Mathematics", "Natural Sciences", "Social Sciences", "Life Orientation"],
    status: "active",
    academicYear: "2024",
  },
  {
    id: "2",
    name: "Grade 9A",
    grade: "Grade 9",
    section: "A",
    classTeacher: "Mr. Thabo Molefe",
    classTeacherId: "2",
    room: "Room 102",
    capacity: 40,
    studentCount: 38,
    subjects: ["English", "Mathematics", "Physical Sciences", "Geography", "History"],
    status: "active",
    academicYear: "2024",
  },
  {
    id: "3",
    name: "Grade 10A",
    grade: "Grade 10",
    section: "A",
    classTeacher: "Dr. Sarah van der Berg",
    classTeacherId: "1",
    room: "Room 201",
    capacity: 35,
    studentCount: 32,
    subjects: ["Mathematics", "Physical Sciences", "Life Sciences", "Geography", "English"],
    status: "active",
    academicYear: "2024",
  },
  {
    id: "4",
    name: "Grade 11A",
    grade: "Grade 11",
    section: "A",
    classTeacher: "Dr. Sarah van der Berg",
    classTeacherId: "1",
    room: "Room 202",
    capacity: 35,
    studentCount: 30,
    subjects: ["Mathematics", "Physical Sciences", "Life Sciences", "IT", "English"],
    status: "active",
    academicYear: "2024",
  },
  {
    id: "5",
    name: "Grade 12A",
    grade: "Grade 12",
    section: "A",
    classTeacher: "Mr. John Smith",
    classTeacherId: "4",
    room: "Room 301",
    capacity: 30,
    studentCount: 28,
    subjects: ["Mathematics", "Physical Sciences", "Life Sciences", "IT", "English", "Afrikaans"],
    status: "active",
    academicYear: "2024",
  },
];

const grades = [
  "Grade R", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5",
  "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"
];

const Classes = () => {
  const [classes, setClasses] = useState<Class[]>(initialClasses);
  const [searchQuery, setSearchQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState<string>("all");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [newClass, setNewClass] = useState({
    name: "",
    grade: "",
    section: "",
    classTeacher: "",
    room: "",
    capacity: 40,
  });
  const { toast } = useToast();

  const filteredClasses = classes.filter((cls) => {
    const matchesSearch =
      cls.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cls.classTeacher.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cls.room.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGrade = gradeFilter === "all" || cls.grade === gradeFilter;
    return matchesSearch && matchesGrade;
  });

  const totalStudents = classes.reduce((sum, cls) => sum + cls.studentCount, 0);
  const totalCapacity = classes.reduce((sum, cls) => sum + cls.capacity, 0);

  const handleAddClass = () => {
    const cls: Class = {
      id: String(classes.length + 1),
      ...newClass,
      classTeacherId: "",
      studentCount: 0,
      subjects: [],
      status: "active",
      academicYear: "2024",
    };
    setClasses([...classes, cls]);
    setNewClass({
      name: "",
      grade: "",
      section: "",
      classTeacher: "",
      room: "",
      capacity: 40,
    });
    setIsAddDialogOpen(false);
    toast({
      title: "Class Created",
      description: `${cls.name} has been created successfully.`,
    });
  };

  const handleEditClass = () => {
    if (!selectedClass) return;
    setClasses(classes.map((c) => (c.id === selectedClass.entity_code ? selectedClass : c)));
    setIsEditDialogOpen(false);
    setSelectedClass(null);
    toast({
      title: "Class Updated",
      description: "Class information has been updated successfully.",
    });
  };

  const handleDeleteClass = (id: string) => {
    const cls = classes.find((c) => c.id === id);
    if (cls && cls.studentCount > 0) {
      toast({
        title: "Cannot Delete",
        description: "This class has active students. Please reassign them first.",
        variant: "destructive",
      });
      return;
    }
    setClasses(classes.filter((c) => c.id !== id));
    toast({
      title: "Class Deleted",
      description: "The class has been removed.",
      variant: "destructive",
    });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Classes</h1>
            <p className="text-muted-foreground font-body mt-1">
              Manage classes, assign teachers, and organize students
            </p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Create Class
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">Create New Class</DialogTitle>
                <DialogDescription className="font-body">
                  Set up a new class for the academic year.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Grade</Label>
                    <Select
                      value={newClass.grade}
                      onValueChange={(value) => {
                        setNewClass({ 
                          ...newClass, 
                          grade: value,
                          name: `${value}${newClass.section}`
                        });
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select grade" />
                      </SelectTrigger>
                      <SelectContent>
                        {grades.map((grade) => (
                          <SelectItem key={grade} value={grade}>{grade}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Section</Label>
                    <Select
                      value={newClass.section}
                      onValueChange={(value) => {
                        setNewClass({ 
                          ...newClass, 
                          section: value,
                          name: `${newClass.grade}${value}`
                        });
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Section" />
                      </SelectTrigger>
                      <SelectContent>
                        {["A", "B", "C", "D"].map((sec) => (
                          <SelectItem key={sec} value={sec}>{sec}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Class Name</Label>
                  <Input
                    value={newClass.name}
                    onChange={(e) => setNewClass({ ...newClass, name: e.target.value })}
                    placeholder="e.g., Grade 10A"
                  />
                </div>
                <div>
                  <Label>Class Teacher</Label>
                  <Input
                    value={newClass.classTeacher}
                    onChange={(e) => setNewClass({ ...newClass, classTeacher: e.target.value })}
                    placeholder="Teacher name"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Room</Label>
                    <Input
                      value={newClass.room}
                      onChange={(e) => setNewClass({ ...newClass, room: e.target.value })}
                      placeholder="Room 101"
                    />
                  </div>
                  <div>
                    <Label>Capacity</Label>
                    <Input
                      type="number"
                      value={newClass.capacity}
                      onChange={(e) => setNewClass({ ...newClass, capacity: parseInt(e.target.value) || 40 })}
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>Cancel</Button>
                <Button variant="gold" onClick={handleAddClass}>Create Class</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{classes.length}</p>
                <p className="text-sm text-muted-foreground font-body">Total Classes</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <Users className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{totalStudents}</p>
                <p className="text-sm text-muted-foreground font-body">Total Students</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <GraduationCap className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {Math.round((totalStudents / totalCapacity) * 100)}%
                </p>
                <p className="text-sm text-muted-foreground font-body">Capacity Used</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-warning/10 flex items-center justify-center">
                <Building className="w-6 h-6 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {new Set(classes.map(c => c.room)).size}
                </p>
                <p className="text-sm text-muted-foreground font-body">Rooms Used</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search classes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={gradeFilter} onValueChange={setGradeFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Grade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Grades</SelectItem>
                  {grades.map((grade) => (
                    <SelectItem key={grade} value={grade}>{grade}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ExportDropdown 
                module="classes" 
                data={filteredClasses.map(c => ({
                  id: c.id,
                  name: c.name,
                  grade: c.grade,
                  section: c.section,
                  classTeacher: c.classTeacher,
                  room: c.room,
                  capacity: c.capacity,
                  studentCount: c.studentCount,
                  subjects: c.subjects.join("; "),
                  status: c.status,
                  academicYear: c.academicYear,
                }))} 
                filename="classes_export" 
              />
            </div>
          </CardContent>
        </Card>

        {/* Classes Table */}
        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class</TableHead>
                  <TableHead>Class Teacher</TableHead>
                  <TableHead className="hidden md:table-cell">Room</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead className="hidden lg:table-cell">Capacity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClasses.map((cls, index) => (
                  <motion.tr
                    key={cls.entity_code}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="group"
                  >
                    <TableCell>
                      <div>
                        <p className="font-medium text-foreground">{cls.name}</p>
                        <p className="text-xs text-muted-foreground">{cls.grade}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-gradient-hero flex items-center justify-center text-primary-foreground text-xs">
                          {cls.classTeacher.split(" ").map(n => n[0]).join("")}
                        </div>
                        <span className="text-sm">{cls.classTeacher}</span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{cls.room}</TableCell>
                    <TableCell>
                      <div className="w-24">
                        <div className="flex justify-between text-xs mb-1">
                          <span>{cls.studentCount}</span>
                          <span className="text-muted-foreground">/{cls.capacity}</span>
                        </div>
                        <Progress 
                          value={(cls.studentCount / cls.capacity) * 100} 
                          className="h-1.5"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <Badge variant="outline" className={
                        cls.studentCount >= cls.capacity * 0.9 
                          ? "text-warning border-warning/20" 
                          : "text-success border-success/20"
                      }>
                        {cls.capacity - cls.studentCount} seats left
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={
                        cls.status === "active" 
                          ? "bg-success/10 text-success border-success/20"
                          : "bg-muted text-muted-foreground"
                      }>
                        {cls.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="opacity-100">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => {
                            setSelectedClass(cls);
                            setIsViewDialogOpen(true);
                          }}>
                            <Eye className="w-4 h-4 mr-2" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => {
                            setSelectedClass(cls);
                            setIsEditDialogOpen(true);
                          }}>
                            <Edit className="w-4 h-4 mr-2" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            className="text-destructive"
                            onClick={() => handleDeleteClass(cls.id)}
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

        {/* View Dialog */}
        <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">
                {selectedClass?.name} Details
              </DialogTitle>
            </DialogHeader>
            {selectedClass && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Grade</p>
                    <p className="font-medium">{selectedClass.grade}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Section</p>
                    <p className="font-medium">{selectedClass.section}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Class Teacher</p>
                    <p className="font-medium">{selectedClass.classTeacher}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Room</p>
                    <p className="font-medium">{selectedClass.room}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-2">Subjects</p>
                  <div className="flex flex-wrap gap-2">
                    {selectedClass.subjects.map((subject) => (
                      <Badge key={subject} variant="outline">{subject}</Badge>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-2">Capacity</p>
                  <div className="flex items-center gap-4">
                    <Progress 
                      value={(selectedClass.studentCount / selectedClass.capacity) * 100} 
                      className="flex-1 h-3"
                    />
                    <span className="text-sm font-medium">
                      {selectedClass.studentCount}/{selectedClass.capacity}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">Edit Class</DialogTitle>
            </DialogHeader>
            {selectedClass && (
              <div className="grid gap-4 py-4">
                <div>
                  <Label>Class Name</Label>
                  <Input
                    value={selectedClass.name}
                    onChange={(e) => setSelectedClass({ ...selectedClass, name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Class Teacher</Label>
                  <Input
                    value={selectedClass.classTeacher}
                    onChange={(e) => setSelectedClass({ ...selectedClass, classTeacher: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Room</Label>
                    <Input
                      value={selectedClass.room}
                      onChange={(e) => setSelectedClass({ ...selectedClass, room: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Capacity</Label>
                    <Input
                      type="number"
                      value={selectedClass.capacity}
                      onChange={(e) => setSelectedClass({ ...selectedClass, capacity: parseInt(e.target.value) || 40 })}
                    />
                  </div>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
              <Button variant="gold" onClick={handleEditClass}>Save Changes</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Classes;
