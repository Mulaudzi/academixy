import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  Plus,
  Search,
  Filter,
  Eye,
  Edit,
  Trash2,
  Phone,
  Mail,
  Link2,
  UserPlus,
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
import { toast } from "sonner";
import { ParentFormWizard } from "@/components/forms";
import { testDataGenerators } from "@/lib/testData";
import { useParents, useStudents } from "@/hooks/useApi";
import { useReferentialCheck, type AssociatedData } from "@/hooks/useReferentialCheck";
import { PageSkeleton } from "@/components/ui/loading-skeleton";
import { ErrorDisplay } from "@/components/ui/error-boundary";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal, EditParentModal, LinkStudentModal } from "@/components/modals";
import { SmartPagination } from "@/components/pagination/SmartPagination";
import api from "@/lib/api";

interface Parent {
  entity_code: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  occupation: string;
  address: string;
  linked_students: { entity_code: string; name: string; grade: string; relation: string }[];
  emergency_contact: boolean;
  status: "active" | "inactive";
}

const Parents = () => {
  const { parents: apiParents, pagination, loading, error, fetchParents, createParent, updateParent, linkParentToStudent } = useParents();
  const { students: apiStudents, fetchStudents } = useStudents();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(33);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [selectedParent, setSelectedParent] = useState<Parent | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [parentToDelete, setParentToDelete] = useState<Parent | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteAssociations, setDeleteAssociations] = useState<AssociatedData[]>([]);
  const [deleteWarnings, setDeleteWarnings] = useState<string[]>([]);
  const [canDeleteParent, setCanDeleteParent] = useState(true);
  const { isChecking: isCheckingAssociations, checkAssociations } = useReferentialCheck();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [parentToEdit, setParentToEdit] = useState<Parent | null>(null);

  useEffect(() => {
    fetchParents({ page: currentPage, limit: pageSize });
    fetchStudents();
  }, [currentPage, pageSize]);

  // Transform API data to component format
  const parents: Parent[] = apiParents.map((p: any) => ({
    id: String(p.id),
    first_name: p.first_name || "",
    last_name: p.last_name || "",
    email: p.email || "",
    phone: p.phone || "",
    occupation: p.occupation || "",
    address: p.address || "",
    linked_students: p.students || p.linked_students || [],
    emergency_contact: p.emergency_contact || false,
    status: p.status || "active",
  }));

  const students = apiStudents.map((s: any) => ({
    id: String(s.id),
    name: `${s.first_name || ""} ${s.last_name || ""}`.trim(),
    grade: s.class_grade || s.grade || s.class_name || "",
    class: s.class_name || s.class || "",
  }));

  const filteredParents = parents.filter((parent) => {
    const matchesSearch =
      `${parent.first_name} ${parent.last_name}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      parent.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || parent.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAddParent = async (data: Record<string, string | boolean>) => {
    const result = await createParent({
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      phone: data.primaryPhone,
      occupation: data.occupation,
      address: data.physicalAddress,
    });

    if (result.success) {
      setIsAddOpen(false);
      // Refetch with current pagination to show new data
      setCurrentPage(1);
      await fetchParents({ page: 1, limit: pageSize });
      toast.success("Parent added successfully");
    } else {
      toast.error(result.error || "Failed to add parent");
    }
  };

  const handleLinkStudent = async (studentId: string, relation: string) => {
    if (!selectedParent) return;
    const student = students.find((s) => s.id === studentId);
    if (!student) return;

    const result = await linkParentToStudent(Number(selectedParent.id), {
      student_id: Number(studentId),
      relation,
    });

    if (result.success) {
      setIsLinkOpen(false);
      toast.success(`Linked ${student.name} as ${relation}`);
      // Refetch parents with pagination
      await fetchParents({ page: currentPage, limit: pageSize });
    } else {
      toast.error(result.error || "Failed to link student");
    }
  };

  const handleDeleteClick = async (parent: Parent) => {
    setParentToDelete(parent);
    setDeleteModalOpen(true);
    setDeleteAssociations([]);
    setDeleteWarnings([]);
    setCanDeleteParent(true);
    
    // Check for associated data
    const numericId = Number(parent.id);
    if (numericId > 0) {
      const result = await checkAssociations('parent', numericId);
      setDeleteAssociations(result.associations);
      setDeleteWarnings(result.warnings);
      setCanDeleteParent(result.canDelete);
    }
  };

  const handleEditClick = (parent: Parent) => {
    setParentToEdit(parent);
    setEditModalOpen(true);
  };

  const handleEditSave = async (updatedParent: Parent) => {
    const result = await updateParent(Number(updatedParent.id), {
      first_name: updatedParent.first_name,
      last_name: updatedParent.last_name,
      email: updatedParent.email,
      phone: updatedParent.phone,
      occupation: updatedParent.occupation,
      address: updatedParent.address,
      emergency_contact: updatedParent.emergency_contact,
      status: updatedParent.status,
    });
    if (!result.success) {
      throw new Error(result.error);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!parentToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteParent(Number(parentToDelete.id));
      if (response.success) {
        toast.success(`${parentToDelete.first_name} ${parentToDelete.last_name} has been deleted successfully.`);
        // Refetch with pagination
        await fetchParents({ page: 1, limit: pageSize });
        setCurrentPage(1);
      } else {
        toast.error(response.message || "Failed to delete parent");
      }
    } catch (error: any) {
      toast.error(error?.message || "Failed to delete parent");
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setParentToDelete(null);
    }
  };

  if (loading && parents.length === 0) {
    return (
      <DashboardLayout>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {error && <ErrorDisplay error={error} onRetry={fetchParents} />}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Parents & Guardians</h1>
            <p className="text-muted-foreground mt-1">
              Manage parent profiles and student linkages
            </p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <div className="flex gap-2">
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Parent
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    const testData = testDataGenerators.generateParentData();
                    setIsAddOpen(true);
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
                <DialogTitle>Add New Parent/Guardian</DialogTitle>
              </DialogHeader>
              <ParentFormWizard
                onSubmit={(data) => handleAddParent(data as unknown as Record<string, string | boolean>)}
                onCancel={() => setIsAddOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{pagination?.total || parents.length}</p>
                  <p className="text-sm text-muted-foreground">Total Parents</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Link2 className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {parents.reduce((acc, p) => acc + p.linked_students.length, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Linked Students</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Phone className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {parents.filter((p) => p.emergency_contact).length}
                  </p>
                  <p className="text-sm text-muted-foreground">Emergency Contacts</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {parents.filter((p) => p.status === "active").length}
                  </p>
                  <p className="text-sm text-muted-foreground">Active Parents</p>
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
                  placeholder="Search by name or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <ExportDropdown 
                module="parents" 
                data={filteredParents.map(p => ({
                  name: `${p.first_name} ${p.last_name}`,
                  email: p.email,
                  phone: p.phone,
                  occupation: p.occupation,
                  linked_students: p.linked_students.map(s => s.name).join("; "),
                  status: p.status,
                }))}
                filename="parents_export"
              />
            </div>
          </CardContent>
        </Card>

        {/* Parents Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Occupation</TableHead>
                  <TableHead>Linked Students</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredParents.map((parent, index) => (
                  <TableRow key={parent.entity_code}>
                    <TableCell className="font-medium text-muted-foreground">
                      {(currentPage - 1) * pageSize + index + 1}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                          <span className="text-sm font-medium text-primary-foreground">
                            {parent.first_name[0]}{parent.last_name[0]}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium">{parent.first_name} {parent.last_name}</p>
                          <p className="text-sm text-muted-foreground">{parent.entity_code}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p className="flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {parent.email || 'N/A'}
                        </p>
                        <p className="flex items-center gap-1 text-muted-foreground">
                          <Phone className="w-3 h-3" /> {parent.phone || 'N/A'}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>{parent.occupation || 'N/A'}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {parent.linked_students.map((student) => (
                          <Badge key={student.entity_code} variant="outline" className="text-xs">
                            {student.name} ({student.relation})
                          </Badge>
                        ))}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2"
                          onClick={() => {
                            setSelectedParent(parent);
                            setIsLinkOpen(true);
                          }}
                        >
                          <UserPlus className="w-3 h-3" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={parent.status === "active" ? "default" : "secondary"}>
                        {parent.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Link to={`/dashboard/parents/${parent.entity_code}`}>
                        <Button variant="ghost" size="sm">
                          <Eye className="w-4 h-4 mr-2" />
                          View
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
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
                fetchParents({ page, limit: pageSize });
                // Scroll to top
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
                fetchParents({ page: 1, limit: size });
              }}
            />
          )}
        </Card>

        {/* Link Student Dialog */}
        <LinkStudentModal
          open={isLinkOpen}
          onOpenChange={setIsLinkOpen}
          parentName={selectedParent ? `${selectedParent.first_name} ${selectedParent.last_name}` : ""}
          students={students}
          linkedStudentIds={selectedParent?.linked_students.map((s) => s.id) || []}
          onLink={handleLinkStudent}
        />

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Parent"
          description={`Are you sure you want to delete ${parentToDelete?.first_name} ${parentToDelete?.last_name}? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
          isCheckingAssociations={isCheckingAssociations}
          associations={deleteAssociations}
          warnings={deleteWarnings}
          canDelete={canDeleteParent}
        />

        <EditParentModal
          open={editModalOpen}
          onOpenChange={setEditModalOpen}
          parent={parentToEdit}
          onSave={handleEditSave}
        />
      </div>
    </DashboardLayout>
  );
};

export default Parents;
