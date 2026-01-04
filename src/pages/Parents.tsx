import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  Plus,
  Search,
  Filter,
  MoreVertical,
  Edit,
  Trash2,
  Eye,
  Phone,
  Mail,
  Link2,
  UserPlus,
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
import { toast } from "sonner";
import { ParentFormWizard } from "@/components/forms";
import { useParents, useStudents } from "@/hooks/useApi";
import { useReferentialCheck, type AssociatedData } from "@/hooks/useReferentialCheck";
import { PageSkeleton } from "@/components/ui/loading-skeleton";
import { ErrorDisplay } from "@/components/ui/error-boundary";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal, EditParentModal } from "@/components/modals";
import api from "@/lib/api";

interface Parent {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  occupation: string;
  address: string;
  linked_students: { id: string; name: string; grade: string; relation: string }[];
  emergency_contact: boolean;
  status: "active" | "inactive";
}

const Parents = () => {
  const { parents: apiParents, loading, error, fetchParents, createParent, updateParent, linkParentToStudent } = useParents();
  const { students: apiStudents, fetchStudents } = useStudents();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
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
    fetchParents();
    fetchStudents();
  }, [fetchParents, fetchStudents]);

  // Transform API data to component format
  const parents: Parent[] = apiParents.map((p: any) => ({
    id: String(p.id),
    first_name: p.first_name || "",
    last_name: p.last_name || "",
    email: p.email || "",
    phone: p.phone || "",
    occupation: p.occupation || "",
    address: p.address || "",
    linked_students: p.linked_students || [],
    emergency_contact: p.emergency_contact || false,
    status: p.status || "active",
  }));

  const students = apiStudents.map((s: any) => ({
    id: String(s.id),
    name: `${s.first_name || ""} ${s.last_name || ""}`.trim(),
    grade: s.class_name || s.grade || "",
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
        fetchParents();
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
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Add Parent
              </Button>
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
                  <p className="text-2xl font-bold">{parents.length}</p>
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
                  <p className="text-sm text-muted-foreground">Total Links</p>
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
                  <TableHead>Parent</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Occupation</TableHead>
                  <TableHead>Linked Students</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredParents.map((parent) => (
                  <TableRow key={parent.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                          <span className="text-sm font-medium text-primary-foreground">
                            {parent.first_name[0]}{parent.last_name[0]}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium">{parent.first_name} {parent.last_name}</p>
                          <p className="text-sm text-muted-foreground">{parent.id}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p className="flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {parent.email}
                        </p>
                        <p className="flex items-center gap-1 text-muted-foreground">
                          <Phone className="w-3 h-3" /> {parent.phone}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>{parent.occupation}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {parent.linked_students.map((student) => (
                          <Badge key={student.id} variant="outline" className="text-xs">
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
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link to={`/dashboard/parents/${parent.id}`}>
                              <Eye className="w-4 h-4 mr-2" /> View Profile
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleEditClick(parent)}>
                            <Edit className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            className="text-destructive"
                            onClick={() => handleDeleteClick(parent)}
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

        {/* Link Student Dialog */}
        <Dialog open={isLinkOpen} onOpenChange={setIsLinkOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Link Student to {selectedParent?.first_name} {selectedParent?.last_name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              {students
                .filter((s) => !selectedParent?.linked_students.find((ls) => ls.id === s.id))
                .map((student) => (
                  <div key={student.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{student.name}</p>
                      <p className="text-sm text-muted-foreground">{student.grade}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleLinkStudent(student.id, "Mother")}>
                        Mother
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleLinkStudent(student.id, "Father")}>
                        Father
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleLinkStudent(student.id, "Guardian")}>
                        Guardian
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </DialogContent>
        </Dialog>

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
