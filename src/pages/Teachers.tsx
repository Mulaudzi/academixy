import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Eye,
  Trash2,
  Mail,
  Phone,
  BookOpen,
  Users,
  Award,
  Calendar,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { TeacherFormWizard } from "@/components/forms";
import { testDataGenerators } from "@/lib/testData";
import { useTeachers } from "@/hooks/useApi";
import { useReferentialCheck, type AssociatedData } from "@/hooks/useReferentialCheck";
import { PageSkeleton } from "@/components/ui/loading-skeleton";
import { ErrorDisplay } from "@/components/ui/error-boundary";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal, EditTeacherModal } from "@/components/modals";
import { SmartPagination } from "@/components/pagination/SmartPagination";
import api from "@/lib/api";

interface Teacher {
  entity_code: string;
  employee_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  qualification: string;
  specialization: string;
  subjects: string[];
  classes: string[];
  experience_years: number;
  salary: number;
  status: "active" | "inactive" | "on_leave";
  hire_date: string;
}

const Teachers = () => {
  const { teachers: apiTeachers, pagination, loading, error, fetchTeachers, createTeacher, updateTeacher } = useTeachers();
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(33);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [teacherToDelete, setTeacherToDelete] = useState<Teacher | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteAssociations, setDeleteAssociations] = useState<AssociatedData[]>([]);
  const [deleteWarnings, setDeleteWarnings] = useState<string[]>([]);
  const [canDeleteTeacher, setCanDeleteTeacher] = useState(true);
  const { isChecking: isCheckingAssociations, checkAssociations } = useReferentialCheck();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [teacherToEdit, setTeacherToEdit] = useState<Teacher | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchTeachers({ page: currentPage, limit: pageSize });
  }, [currentPage, pageSize]);

  // Transform API data to component format
  const teachers: Teacher[] = apiTeachers.map((t: any) => ({
    id: String(t.id),
    employee_id: t.employee_id || `TCH${String(t.id).padStart(3, "0")}`,
    first_name: t.first_name || "",
    last_name: t.last_name || "",
    email: t.email || "",
    phone: t.phone || "",
    qualification: t.qualification || "",
    specialization: t.specialization || "",
    subjects: t.subjects ? (Array.isArray(t.subjects) ? t.subjects : JSON.parse(t.subjects || "[]")) : [],
    classes: t.classes ? (Array.isArray(t.classes) ? t.classes : JSON.parse(t.classes || "[]")) : [],
    experience_years: t.experience_years || 0,
    salary: t.salary || 0,
    status: t.status || "active",
    hire_date: t.hire_date || new Date().toISOString().split("T")[0],
  }));

  const allSubjects = [...new Set(teachers.flatMap((t) => t.subjects))];

  const filteredTeachers = teachers.filter((teacher) => {
    const matchesSearch =
      teacher.first_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.last_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.employee_id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSubject =
      subjectFilter === "all" || teacher.subjects.includes(subjectFilter);
    const matchesStatus =
      statusFilter === "all" || teacher.status === statusFilter;
    return matchesSearch && matchesSubject && matchesStatus;
  });

  const handleAddTeacher = async (data: Record<string, string | boolean | number>) => {
    const result = await createTeacher({
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      phone: data.primaryPhone,
      qualification: data.qualificationLevel,
      salary: Number(data.baseSalary) || 0,
    });

    if (result.success) {
      // Refetch with current pagination
      setCurrentPage(1);
      await fetchTeachers({ page: 1, limit: pageSize });
      setIsAddDialogOpen(false);
      toast({
        title: "Teacher Added",
        description: `${data.firstName} ${data.lastName} has been added successfully.`,
      });
    } else {
      toast({
        title: "Error",
        description: result.error || "Failed to add teacher",
        variant: "destructive",
      });
    }
  };

  const handleDeleteClick = async (teacher: Teacher) => {
    setTeacherToDelete(teacher);
    setDeleteModalOpen(true);
    setDeleteAssociations([]);
    setDeleteWarnings([]);
    setCanDeleteTeacher(true);
    
    // Check for associated data
    const numericId = Number(teacher.id);
    if (numericId > 0) {
      const result = await checkAssociations('teacher', numericId);
      setDeleteAssociations(result.associations);
      setDeleteWarnings(result.warnings);
      setCanDeleteTeacher(result.canDelete);
    }
  };

  const handleEditClick = (teacher: Teacher) => {
    setTeacherToEdit(teacher);
    setEditModalOpen(true);
  };

  const handleEditSave = async (updatedTeacher: Teacher) => {
    const result = await updateTeacher(Number(updatedTeacher.id), {
      first_name: updatedTeacher.first_name,
      last_name: updatedTeacher.last_name,
      email: updatedTeacher.email,
      phone: updatedTeacher.phone,
      qualification: updatedTeacher.qualification,
      specialization: updatedTeacher.specialization,
      experience_years: updatedTeacher.experience_years,
      salary: updatedTeacher.salary,
      status: updatedTeacher.status,
      hire_date: updatedTeacher.hire_date,
    });
    if (!result.success) {
      throw new Error(result.error);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!teacherToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteTeacher(Number(teacherToDelete.id));
      if (response.success) {
        toast({
          title: "Teacher Deleted",
          description: `${teacherToDelete.first_name} ${teacherToDelete.last_name} has been deleted successfully.`,
        });
        // Refetch with pagination
        await fetchTeachers({ page: 1, limit: pageSize });
        setCurrentPage(1);
      } else {
        toast({
          title: "Error",
          description: response.message || "Failed to delete teacher",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error?.message || "Failed to delete teacher",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setTeacherToDelete(null);
    }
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

  if (loading && teachers.length === 0) {
    return (
      <DashboardLayout>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {error && <ErrorDisplay error={error} onRetry={fetchTeachers} />}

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
              <div className="flex gap-2">
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Teacher
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    const testData = testDataGenerators.generateTeacherData();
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
                <DialogTitle className="font-display text-xl">
                  Add New Teacher
                </DialogTitle>
              </DialogHeader>
              <TeacherFormWizard
                onSubmit={(data) => handleAddTeacher(data as unknown as Record<string, string | boolean | number>)}
                onCancel={() => setIsAddDialogOpen(false)}
              />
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
                  {pagination?.total || teachers.length}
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
              <ExportDropdown 
                module="teachers" 
                data={filteredTeachers.map(t => ({
                  employee_id: t.employee_id,
                  name: `${t.first_name} ${t.last_name}`,
                  email: t.email,
                  phone: t.phone,
                  qualification: t.qualification,
                  subjects: t.subjects.join("; "),
                  experience_years: t.experience_years,
                  status: t.status,
                }))}
                filename="teachers_export"
              />
            </div>
          </CardContent>
        </Card>

        {/* Teachers Table */}
        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Subjects</TableHead>
                  <TableHead>Experience</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTeachers.map((teacher, index) => (
                  <motion.tr
                    key={teacher.entity_code}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="group"
                  >
                    <TableCell className="font-medium text-muted-foreground">
                      {(currentPage - 1) * pageSize + index + 1}
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {teacher.employee_id}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-hero flex items-center justify-center text-primary-foreground text-sm font-medium">
                          {teacher.first_name[0]}
                          {teacher.last_name[0]}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {teacher.first_name} {teacher.last_name}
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
                          {teacher.phone || 'N/A'}
                        </p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {teacher.email || 'N/A'}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {teacher.subjects && teacher.subjects.length > 0 ? (
                          <>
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
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">No subjects assigned</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {teacher.experience_years ? `${teacher.experience_years} years` : 'N/A'}
                    </TableCell>
                    <TableCell>{getStatusBadge(teacher.status)}</TableCell>
                    <TableCell className="text-right">
                      <Link to={`/dashboard/teachers/${teacher.id || teacher.teacher_code}`}>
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
                fetchTeachers({ page, limit: pageSize });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
                fetchTeachers({ page: 1, limit: size });
              }}
            />
          )}
        </Card>

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Teacher"
          description={`Are you sure you want to delete ${teacherToDelete?.first_name} ${teacherToDelete?.last_name}? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
          isCheckingAssociations={isCheckingAssociations}
          associations={deleteAssociations}
          warnings={deleteWarnings}
          canDelete={canDeleteTeacher}
        />

        <EditTeacherModal
          open={editModalOpen}
          onOpenChange={setEditModalOpen}
          teacher={teacherToEdit}
          onSave={handleEditSave}
        />
      </div>
    </DashboardLayout>
  );
};

export default Teachers;
