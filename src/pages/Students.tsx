import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Eye,
  Edit,
  Trash2,
  Mail,
  Phone,
  MapPin,
  GraduationCap,
  Users,
  Loader2,
  Ban,
  Check,
  Zap,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { StudentFormWizard } from "@/components/forms";
import { testDataGenerators } from "@/lib/testData";
import { useStudents } from "@/hooks/useApi";
import { useReferentialCheck, type AssociatedData } from "@/hooks/useReferentialCheck";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { EditStudentModal, DeleteConfirmationModal } from "@/components/modals";
import { SmartPagination } from "@/components/pagination/SmartPagination";

interface Student {
  student_code?: string;
  student_id?: string;
  id?: string;
  firstName?: string;
  first_name?: string;
  lastName?: string;
  last_name?: string;
  email: string;
  phone: string;
  grade: string;
  class?: string;
  status: "active" | "inactive" | "suspended";
  admissionDate?: string;
  enrollment_date?: string;
  parentName?: string;
  address?: string;
  [key: string]: any;
}

const initialStudents: Student[] = [
  {
    student_code: "aBc123XyZ456q",
    firstName: "Sarah",
    lastName: "Johnson",
    email: "sarah.j@student.edu.za",
    phone: "+27 82 123 4567",
    grade: "Grade 10",
    class: "10A",
    status: "active",
    admissionDate: "2023-01-15",
    parentName: "Michael Johnson",
    address: "123 Oak Street, Cape Town",
  },
  {
    student_code: "DeF456AbC789r",
    firstName: "Thabo",
    lastName: "Molefe",
    email: "thabo.m@student.edu.za",
    phone: "+27 83 234 5678",
    grade: "Grade 11",
    class: "11B",
    status: "active",
    admissionDate: "2022-01-10",
    parentName: "Linda Molefe",
    address: "45 Main Road, Johannesburg",
  },
  {
    student_code: "GhI789DeF012s",
    firstName: "Emma",
    lastName: "Van Der Berg",
    email: "emma.vdb@student.edu.za",
    phone: "+27 84 345 6789",
    grade: "Grade 9",
    class: "9C",
    status: "active",
    admissionDate: "2024-01-08",
    parentName: "Johan Van Der Berg",
    address: "78 Church Street, Pretoria",
  },
  {
    id: "STU004",
    firstName: "Sipho",
    lastName: "Nkosi",
    email: "sipho.n@student.edu.za",
    phone: "+27 85 456 7890",
    grade: "Grade 12",
    class: "12A",
    status: "active",
    admissionDate: "2021-01-12",
    parentName: "Grace Nkosi",
    address: "12 Freedom Avenue, Durban",
  },
  {
    id: "STU005",
    firstName: "Anika",
    lastName: "Patel",
    email: "anika.p@student.edu.za",
    phone: "+27 86 567 8901",
    grade: "Grade 8",
    class: "8B",
    status: "inactive",
    admissionDate: "2024-01-15",
    parentName: "Raj Patel",
    address: "56 Gandhi Road, Johannesburg",
  },
];

const Students = () => {
  const { students: apiStudents, pagination, loading, error, fetchStudents, createStudent, updateStudent, deleteStudent } = useStudents();
  const [localStudents, setLocalStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(33);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteAssociations, setDeleteAssociations] = useState<AssociatedData[]>([]);
  const [deleteWarnings, setDeleteWarnings] = useState<string[]>([]);
  const [canDeleteStudent, setCanDeleteStudent] = useState(true);
  const { isChecking: isCheckingAssociations, checkAssociations } = useReferentialCheck();
  const { toast } = useToast();

  // Fetch students from API on mount
  useEffect(() => {
    fetchStudents({ page: currentPage, limit: pageSize });
  }, [currentPage, pageSize]);

  // Merge API students with local fallback
  const students = apiStudents.length > 0 ? apiStudents
    .filter((s: any) => s.student_id || s.id)
    .map((s: any) => ({
      db_id: s.id, // Database primary key for API calls
      student_code: s.student_code || s.entity_code || '',
      student_id: s.student_id || '',
      id: s.student_id || s.id || '',
      firstName: s.first_name || s.firstName || '',
      lastName: s.last_name || s.lastName || '',
      email: s.email || '',
      phone: s.phone || '',
      grade: s.grade_level || s.grade || '',
      class: s.class_name || s.class || '',
      status: s.status || 'active',
      admissionDate: s.admission_date || s.admissionDate || '',
      parentName: s.parent_name || s.parentName || '',
      address: s.address || '',
    })) : localStudents;

  const filteredStudents = students.filter((student) => {
    const matchesSearch =
      (student.firstName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.lastName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.student_code || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.student_id || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGrade = gradeFilter === "all" || student.grade === gradeFilter;
    const matchesStatus = statusFilter === "all" || student.status === statusFilter;
    return matchesSearch && matchesGrade && matchesStatus;
  });

  const handleAddStudent = async (data: Record<string, string | boolean>) => {
    setIsSubmitting(true);
    try {
      const result = await createStudent(data);
      if (result.success) {
        // Refetch with current pagination
        setCurrentPage(1);
        await fetchStudents({ page: 1, limit: pageSize });
        toast({
          title: "Student Added",
          description: `Student has been enrolled successfully.`,
        });
        setIsAddDialogOpen(false);
      } else {
        // Fallback to local state if API fails
        const generateCode = () => {
          const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
          let code = '';
          for (let i = 0; i < 13; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
          }
          return code;
        };
        const student: Student = {
          student_code: generateCode(),
          firstName: data.firstName as string || "",
          lastName: data.lastName as string || "",
          email: data.email as string || "",
          phone: data.phone as string || "",
          grade: data.gradeLevel as string || "",
          class: data.classId as string || "",
          parentName: "",
          address: data.physicalAddress as string || "",
          status: "active",
          admissionDate: new Date().toISOString().split("T")[0],
        };
        setLocalStudents([...localStudents, student]);
        setIsAddDialogOpen(false);
        toast({
          title: "Student Added (Local)",
          description: `${student.firstName} ${student.lastName} saved locally. Will sync when online.`,
        });
      }
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to add student. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClick = async (student: Student) => {
    setStudentToDelete(student);
    setDeleteModalOpen(true);
    setDeleteAssociations([]);
    setDeleteWarnings([]);
    setCanDeleteStudent(true);
    
    // Check for associated data
    const result = await checkAssociations('student', student.student_code);
    setDeleteAssociations(result.associations);
    setDeleteWarnings(result.warnings);
    setCanDeleteStudent(result.canDelete);
  };

  const handleDeleteConfirm = async () => {
    if (!studentToDelete) return;
    setIsDeleting(true);
    try {
      const result = await deleteStudent(studentToDelete.student_code);
      if (result.success) {
        toast({
          title: "Student Removed",
          description: `${studentToDelete.firstName} ${studentToDelete.lastName} has been deleted.`,
          variant: "destructive",
        });
        // Refetch with pagination
        await fetchStudents({ page: 1, limit: pageSize });
        setCurrentPage(1);
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to delete student.",
          variant: "destructive",
        });
      }
    } catch (err) {
      console.error("Error deleting student:", err);
      toast({
        title: "Error",
        description: "Failed to delete student.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setStudentToDelete(null);
    }
  };

  const handleEditStudent = (student: Student) => {
    setSelectedStudent(student);
    setIsEditModalOpen(true);
  };

  const handleSaveStudent = async (updatedStudent: Student) => {
    try {
      const result = await updateStudent(updatedStudent.student_code, {
        first_name: updatedStudent.firstName,
        last_name: updatedStudent.lastName,
        email: updatedStudent.email,
        phone: updatedStudent.phone,
        grade: updatedStudent.grade,
        class_id: updatedStudent.class,
        status: updatedStudent.status,
        address: updatedStudent.address,
      });
      
      if (!result.success) {
        // Fallback to local update
        setLocalStudents(localStudents.map(s => 
          s.student_code === updatedStudent.student_code ? updatedStudent : s
        ));
      }
    } catch (err) {
      // Fallback to local update
      setLocalStudents(localStudents.map(s => 
        s.student_code === updatedStudent.student_code ? updatedStudent : s
      ));
    }
  };

  const getStatusBadge = (status: Student["status"]) => {
    switch (status) {
      case "active":
        return <Badge className="bg-success/10 text-success border-success/20">Active</Badge>;
      case "inactive":
        return <Badge className="bg-muted text-muted-foreground">Inactive</Badge>;
      case "suspended":
        return <Badge className="bg-destructive/10 text-destructive border-destructive/20">Suspended</Badge>;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Students</h1>
            <p className="text-muted-foreground font-body mt-1">
              Manage all student records and enrollments
            </p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <div className="flex gap-2">
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Student
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    const testData = testDataGenerators.generateStudentData();
                    setIsAddDialogOpen(true);
                  }}
                  title="Populate form with test data for testing"
                >
                  <Zap className="w-4 h-4" />
                  <span className="text-xs">Test Data</span>
                </Button>
              </div>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">Enroll New Student</DialogTitle>
              </DialogHeader>
              <StudentFormWizard
                onSubmit={(data) => handleAddStudent(data as unknown as Record<string, string | boolean>)}
                onCancel={() => setIsAddDialogOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {loading && (
            <div className="col-span-4 flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="ml-2 text-muted-foreground">Loading students...</span>
            </div>
          )}
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <Users className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{pagination?.total || students.length}</p>
                <p className="text-sm text-muted-foreground font-body">Total Students</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <GraduationCap className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {students.filter((s) => s.status === "active").length}
                </p>
                <p className="text-sm text-muted-foreground font-body">Active</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <Plus className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">12</p>
                <p className="text-sm text-muted-foreground font-body">New This Month</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-warning/10 flex items-center justify-center">
                <MapPin className="w-6 h-6 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {students.filter((s) => s.address && s.address.length > 0).length}
                </p>
                <p className="text-sm text-muted-foreground font-body">With Address</p>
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
                  placeholder="Search students by name, email, or ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={gradeFilter} onValueChange={setGradeFilter}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue placeholder="Grade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Grades</SelectItem>
                  {["Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map((grade) => (
                    <SelectItem key={grade} value={grade}>
                      {grade}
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
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
              <ExportDropdown 
                module="students" 
                data={filteredStudents.map(s => ({
                  id: s.id,
                  firstName: s.firstName,
                  lastName: s.lastName,
                  email: s.email,
                  phone: s.phone,
                  grade: s.grade,
                  class: s.class,
                  status: s.status,
                  admissionDate: s.admissionDate,
                  parentName: s.parentName,
                  address: s.address,
                }))} 
                filename="students_export" 
              />
            </div>
          </CardContent>
        </Card>

        {/* Students Table */}
        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Student ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden md:table-cell">Contact</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead className="hidden sm:table-cell">Class</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStudents.map((student, index) => (
                  <motion.tr
                    key={student.student_code || student.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="group"
                  >
                    <TableCell className="font-mono text-sm text-muted-foreground font-medium w-12">{(currentPage - 1) * pageSize + index + 1}</TableCell>
                    <TableCell className="font-mono text-sm">{student.student_id || student.id || student.student_code || 'N/A'}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-hero flex items-center justify-center text-primary-foreground text-sm font-medium">
                          {(student.firstName || student.first_name || 'S')[0]}
                          {(student.lastName || student.last_name || 'U')[0]}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {student.firstName || student.first_name} {student.lastName || student.last_name}
                          </p>
                          <p className="text-xs text-muted-foreground hidden sm:block">{student.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="space-y-1">
                        <p className="text-sm flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {student.phone || 'N/A'}
                        </p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {student.email || 'N/A'}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>{student.grade}</TableCell>
                    <TableCell className="hidden sm:table-cell">{student.class}</TableCell>
                    <TableCell>{getStatusBadge(student.status)}</TableCell>
                    <TableCell className="text-right">
                      <Link to={`/dashboard/students/${student.student_code}`}>
                        <Button variant="ghost" size="sm">
                          <Eye className="w-4 h-4 mr-2" />
                          View
                        </Button>
                      </Link>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </CardContent>
          {pagination && (
            <SmartPagination
              currentPage={currentPage}
              totalPages={Math.ceil((pagination.total || 0) / pageSize)}
              pageSize={pageSize}
              totalItems={pagination.total || 0}
              onPageChange={(page) => {
                setCurrentPage(page);
                fetchStudents({ page, limit: pageSize });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
                fetchStudents({ page: 1, limit: size });
              }}
            />
          )}
        </Card>

        {/* Edit Student Modal */}
        <EditStudentModal
          open={isEditModalOpen}
          onOpenChange={setIsEditModalOpen}
          student={selectedStudent}
          onSave={handleSaveStudent}
        />

        {/* Delete Confirmation Modal */}
        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Student"
          description={`Are you sure you want to delete ${studentToDelete?.firstName} ${studentToDelete?.lastName}? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
          isCheckingAssociations={isCheckingAssociations}
          associations={deleteAssociations}
          warnings={deleteWarnings}
          canDelete={canDeleteStudent}
        />
      </div>
    </DashboardLayout>
  );
};

export default Students;
