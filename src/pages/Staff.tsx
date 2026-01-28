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
  Briefcase,
  DollarSign,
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
import { StaffFormWizard } from "@/components/forms";
import { testDataGenerators } from "@/lib/testData";
import { useStaff } from "@/hooks/useApi";
import { useReferentialCheck, type AssociatedData } from "@/hooks/useReferentialCheck";
import { PageSkeleton } from "@/components/ui/loading-skeleton";
import { ErrorDisplay } from "@/components/ui/error-boundary";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal, EditStaffModal } from "@/components/modals";
import { SmartPagination } from "@/components/pagination/SmartPagination";
import api from "@/lib/api";

interface Staff {
  entity_code: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  department: string;
  date_of_birth: string;
  hire_date: string;
  salary: number;
  status: "active" | "inactive" | "on-leave";
  address: string;
}

const departments = ["All", "Administration", "Front Office", "Technology", "Finance", "Security", "Maintenance"];

const StaffPage = () => {
  const { staff: apiStaff, pagination, loading, error, fetchStaff, createStaff, updateStaff } = useStaff();
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(33);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [staffToDelete, setStaffToDelete] = useState<Staff | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteAssociations, setDeleteAssociations] = useState<AssociatedData[]>([]);
  const [deleteWarnings, setDeleteWarnings] = useState<string[]>([]);
  const [canDeleteStaff, setCanDeleteStaff] = useState(true);
  const { isChecking: isCheckingAssociations, checkAssociations } = useReferentialCheck();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [staffToEdit, setStaffToEdit] = useState<Staff | null>(null);

  useEffect(() => {
    fetchStaff({ page: currentPage, limit: pageSize });
  }, [currentPage, pageSize]);

  // Transform API data to component format
  const staff: Staff[] = apiStaff.map((s: any) => ({
    id: String(s.id),
    first_name: s.first_name || "",
    last_name: s.last_name || "",
    email: s.email || "",
    phone: s.phone || "",
    role: s.role || "",
    department: s.department || "",
    date_of_birth: s.date_of_birth || "",
    hire_date: s.hire_date || new Date().toISOString().split("T")[0],
    salary: s.salary || 0,
    status: s.status || "active",
    address: s.address || "",
  }));

  const filteredStaff = staff.filter((member) => {
    const matchesSearch =
      `${member.first_name} ${member.last_name}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      member.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      member.role.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDepartment = departmentFilter === "All" || member.department === departmentFilter;
    const matchesStatus = statusFilter === "all" || member.status === statusFilter;
    return matchesSearch && matchesDepartment && matchesStatus;
  });

  const totalSalary = staff.reduce((acc, s) => acc + s.salary, 0);

  const handleAddStaff = async (data: Record<string, string | boolean | number>) => {
    const result = await createStaff({
      first_name: data.firstName,
      last_name: data.lastName,
      email: data.email,
      phone: data.primaryPhone,
      department: data.department,
      date_of_birth: data.dateOfBirth,
      salary: Number(data.baseSalary) || 0,
      address: data.physicalAddress,
    });

    if (result.success) {
      // Refetch with current pagination
      setCurrentPage(1);
      await fetchStaff({ page: 1, limit: pageSize });
      setIsAddOpen(false);
      toast.success("Staff member added successfully");
    } else {
      toast.error(result.error || "Failed to add staff member");
    }
  };

  const handleDeleteClick = async (member: Staff) => {
    setStaffToDelete(member);
    setDeleteModalOpen(true);
    setDeleteAssociations([]);
    setDeleteWarnings([]);
    setCanDeleteStaff(true);
    
    // Check for associated data
    const numericId = Number(member.id);
    if (numericId > 0) {
      const result = await checkAssociations('staff', numericId);
      setDeleteAssociations(result.associations);
      setDeleteWarnings(result.warnings);
      setCanDeleteStaff(result.canDelete);
    }
  };

  const handleEditClick = (member: Staff) => {
    setStaffToEdit(member);
    setEditModalOpen(true);
  };

  const handleEditSave = async (updatedStaff: Staff) => {
    const result = await updateStaff(Number(updatedStaff.id), {
      first_name: updatedStaff.first_name,
      last_name: updatedStaff.last_name,
      email: updatedStaff.email,
      phone: updatedStaff.phone,
      role: updatedStaff.role,
      department: updatedStaff.department,
      date_of_birth: updatedStaff.date_of_birth,
      hire_date: updatedStaff.hire_date,
      salary: updatedStaff.salary,
      status: updatedStaff.status,
      address: updatedStaff.address,
    });
    if (!result.success) {
      throw new Error(result.error);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!staffToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteStaff(Number(staffToDelete.id));
      if (response.success) {
        toast.success(`${staffToDelete.first_name} ${staffToDelete.last_name} has been deleted.`);
        // Refetch with pagination
        await fetchStaff({ page: 1, limit: pageSize });
        setCurrentPage(1);
      } else {
        toast.error(response.message || "Failed to delete staff member");
      }
    } catch (error: any) {
      toast.error(error?.message || "Failed to delete staff member");
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setStaffToDelete(null);
    }
  };

  if (loading && staff.length === 0) {
    return (
      <DashboardLayout>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {error && <ErrorDisplay error={error} onRetry={fetchStaff} />}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Staff Management</h1>
            <p className="text-muted-foreground mt-1">
              Manage non-teaching staff members and departments
            </p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <div className="flex gap-2">
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Staff
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    const testData = testDataGenerators.generateStaffData();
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
                <DialogTitle>Add New Staff Member</DialogTitle>
              </DialogHeader>
              <StaffFormWizard
                onSubmit={(data) => handleAddStaff(data as unknown as Record<string, string | boolean | number>)}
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
                  <p className="text-2xl font-bold">{pagination?.total || staff.length}</p>
                  <p className="text-sm text-muted-foreground">Total Staff</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Briefcase className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{staff.filter((s) => s.status === "active").length}</p>
                  <p className="text-sm text-muted-foreground">Active</p>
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
                  <p className="text-2xl font-bold">{new Set(staff.map((s) => s.department)).size}</p>
                  <p className="text-sm text-muted-foreground">Departments</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">R{(totalSalary / 1000).toFixed(0)}K</p>
                  <p className="text-sm text-muted-foreground">Monthly Payroll</p>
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
                  placeholder="Search by name, email, or role..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="w-[180px]">
                  <Briefcase className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="on-leave">On Leave</SelectItem>
                </SelectContent>
              </Select>
              <ExportDropdown 
                module="staff" 
                data={filteredStaff.map(s => ({
                  name: `${s.first_name} ${s.last_name}`,
                  email: s.email,
                  phone: s.phone,
                  role: s.role,
                  department: s.department,
                  hire_date: s.hire_date,
                  salary: s.salary,
                  status: s.status,
                }))}
                filename="staff_export"
              />
            </div>
          </CardContent>
        </Card>

        {/* Staff Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Staff Member</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Hire Date</TableHead>
                  <TableHead>Salary</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff.map((member, index) => (
                  <TableRow key={member.entity_code}>
                    <TableCell className="font-medium text-muted-foreground">
                      {(currentPage - 1) * pageSize + index + 1}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                          <span className="text-sm font-medium text-primary-foreground">
                            {member.first_name[0]}{member.last_name[0]}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium">{member.first_name} {member.last_name}</p>
                          <p className="text-sm text-muted-foreground">{member.entity_code}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p className="flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {member.email || 'N/A'}
                        </p>
                        <p className="flex items-center gap-1 text-muted-foreground">
                          <Phone className="w-3 h-3" /> {member.phone || 'N/A'}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>{member.role || 'N/A'}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{member.department}</Badge>
                    </TableCell>
                    <TableCell>{new Date(member.hire_date).toLocaleDateString()}</TableCell>
                    <TableCell>R{member.salary ? member.salary.toLocaleString() : '0.00'}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          member.status === "active"
                            ? "default"
                            : member.status === "on-leave"
                            ? "secondary"
                            : "destructive"
                        }
                      >
                        {member.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Link to={`/dashboard/staff/${member.id || member.staff_code}`}>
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
                fetchStaff({ page, limit: pageSize });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
                fetchStaff({ page: 1, limit: size });
              }}
            />
          )}
        </Card>

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Staff Member"
          description={`Are you sure you want to delete ${staffToDelete?.first_name} ${staffToDelete?.last_name}? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
          isCheckingAssociations={isCheckingAssociations}
          associations={deleteAssociations}
          warnings={deleteWarnings}
          canDelete={canDeleteStaff}
        />

        <EditStaffModal
          open={editModalOpen}
          onOpenChange={setEditModalOpen}
          staff={staffToEdit}
          onSave={handleEditSave}
        />
      </div>
    </DashboardLayout>
  );
};

export default StaffPage;
