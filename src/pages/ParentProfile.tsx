import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Edit,
  Save,
  ArrowLeft,
  Camera,
  Plus,
  Briefcase,
  Users,
  FileText,
  CreditCard,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface ParentData {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  address: string;
  occupation?: string;
  employer?: string;
  workPhone?: string;
  nationalId?: string;
  status: string;
  photo?: string;
  linkedStudents?: any[];
  feesSummary?: { totalDue: number; totalPaid: number; balance: number };
}

const ParentProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [parent, setParent] = useState<ParentData | null>(null);
  const [formData, setFormData] = useState<ParentData | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  // CRITICAL: Fetch parent data from API
  useEffect(() => {
    const fetchParent = async () => {
      if (!id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const response = await api.getParent(String(id));
        if (response && response.success && response.data) {
          const data = (response.data as any).parent || response.data;
          const parentData: ParentData = {
            id: String(data.id || id),
            firstName: data.first_name || "",
            lastName: data.last_name || "",
            email: data.email || "",
            phone: data.phone || "",
            alternatePhone: data.alternate_phone || "",
            address: data.address || "",
            occupation: data.occupation || "",
            employer: data.employer || "",
            workPhone: data.work_phone || "",
            nationalId: data.national_id || "",
            status: data.status || "Active",
            photo: data.photo || "",
            linkedStudents: data.linked_students || [],
            feesSummary: data.fees_summary || { totalDue: 0, totalPaid: 0, balance: 0 },
          };
          setParent(parentData);
          setFormData(parentData);
        } else {
          setError("Parent not found");
        }
      } catch (err) {
        console.error("Error fetching parent:", err);
        setError("Failed to load parent data");
      } finally {
        setLoading(false);
      }
    };

    fetchParent();
  }, [id]);

  // CRITICAL: Validate form fields
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData?.firstName?.trim()) {
      newErrors.firstName = "First name is required";
    }
    if (!formData?.lastName?.trim()) {
      newErrors.lastName = "Last name is required";
    }
    if (!formData?.email || !formData.email.includes("@")) {
      newErrors.email = "Valid email is required";
    }
    if (!formData?.phone?.trim()) {
      newErrors.phone = "Phone is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // CRITICAL: Save changes to API
  const handleSave = async () => {
    if (!formData || !validateForm()) {
      toast.error("Please fix validation errors");
      return;
    }

    setSaving(true);
    try {
      const response = await api.updateParent(String(parent?.id || id), {
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        alternate_phone: formData.alternatePhone,
        address: formData.address,
        occupation: formData.occupation,
        employer: formData.employer,
        work_phone: formData.workPhone,
        national_id: formData.nationalId,
      });

      if (response && response.success) {
        setParent(formData);
        setIsEditing(false);
        toast.success("Parent profile updated successfully");
        // Re-fetch to get fresh data from server
        const refreshResponse = await api.getParent(String(parent?.id || id));
        if (refreshResponse?.success) {
          const data = (refreshResponse.data as any).parent || refreshResponse.data;
          const updated: ParentData = {
            id: String(data.id || id),
            firstName: data.first_name || "",
            lastName: data.last_name || "",
            email: data.email || "",
            phone: data.phone || "",
            alternatePhone: data.alternate_phone || "",
            address: data.address || "",
            occupation: data.occupation || "",
            employer: data.employer || "",
            workPhone: data.work_phone || "",
            nationalId: data.national_id || "",
            status: data.status || "Active",
            photo: data.photo || "",
            linkedStudents: data.linked_students || [],
            feesSummary: data.fees_summary || { totalDue: 0, totalPaid: 0, balance: 0 },
          };
          setParent(updated);
          setFormData(updated);
        }
      } else {
        toast.error("Failed to update profile");
      }
    } catch (err) {
      console.error("Error updating parent:", err);
      toast.error("Error updating profile");
    } finally {
      setSaving(false);
    }
  };

  // CRITICAL: Cancel editing without saving
  const handleCancel = () => {
    setFormData(parent);
    setIsEditing(false);
    setErrors({});
  };

  // CRITICAL: Delete parent with confirmation
  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const response = await api.deleteParent(String(parent?.id || id));
      if (response && response.success) {
        toast.success("Parent deleted successfully");
        navigate("/dashboard/parents");
      } else {
        toast.error("Failed to delete parent");
      }
    } catch (err) {
      console.error("Error deleting parent:", err);
      toast.error("Error deleting parent");
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6">
            <p className="text-destructive">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => navigate("/dashboard/parents")}>
              Back to Parents
            </Button>
          </CardContent>
        </Card>
      </DashboardLayout>
    );
  }

  if (!parent || !formData) {
    return (
      <DashboardLayout>
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6">
            <p className="text-destructive">Parent not found</p>
            <Button variant="outline" className="mt-4" onClick={() => navigate("/dashboard/parents")}>
              Back to Parents
            </Button>
          </CardContent>
        </Card>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/parents">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Parent Profile</h1>
              <p className="text-muted-foreground">ID: {parent?.id || 'N/A'}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {isEditing ? (
              <>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Save
                </Button>
                <Button variant="outline" onClick={handleCancel}>
                  <X className="w-4 h-4 mr-2" />
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setIsEditing(true)}>
                  <Edit className="w-4 h-4 mr-2" />
                  Edit
                </Button>
                <Button variant="destructive" onClick={() => setShowDeleteConfirm(true)}>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Profile Header Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <div className="relative">
                <Avatar className="w-32 h-32 border-4 border-primary/20">
                  <AvatarImage src={formData?.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {formData?.firstName?.[0] || 'P'}{formData?.lastName?.[0] || 'U'}
                  </AvatarFallback>
                </Avatar>
                {isEditing && (
                  <Button size="icon" variant="secondary" className="absolute bottom-0 right-0 rounded-full">
                    <Camera className="w-4 h-4" />
                  </Button>
                )}
              </div>
              <div className="flex-1 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {formData?.firstName || ''} {formData?.lastName || ''}
                  </h2>
                  <p className="text-muted-foreground">{formData?.occupation || 'N/A'} at {formData?.employer || 'N/A'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={formData?.status === "Active" ? "default" : "secondary"}>
                    {formData?.status || 'Unknown'}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {formData?.email || 'N/A'}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {formData?.phone || 'N/A'}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="w-4 h-4" />
                    {formData?.address?.split(',')[0] || 'N/A'}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Personal Information */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="w-5 h-5" />
              Personal Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-muted-foreground">First Name *</label>
                <Input
                  value={formData?.firstName || ''}
                  onChange={(e) => setFormData({ ...formData!, firstName: e.target.value })}
                  disabled={!isEditing}
                  className={errors.firstName ? "border-destructive" : ""}
                />
                {errors.firstName && <p className="text-xs text-destructive mt-1">{errors.firstName}</p>}
              </div>
              <div>
                <label className="text-sm text-muted-foreground">Last Name *</label>
                <Input
                  value={formData?.lastName || ''}
                  onChange={(e) => setFormData({ ...formData!, lastName: e.target.value })}
                  disabled={!isEditing}
                  className={errors.lastName ? "border-destructive" : ""}
                />
                {errors.lastName && <p className="text-xs text-destructive mt-1">{errors.lastName}</p>}
              </div>
            </div>
            <div>
              <label className="text-sm text-muted-foreground">National ID</label>
              <Input
                value={formData?.nationalId || ''}
                onChange={(e) => setFormData({ ...formData!, nationalId: e.target.value })}
                disabled={!isEditing}
              />
            </div>
          </CardContent>
        </Card>

        {/* Contact Information */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Phone className="w-5 h-5" />
              Contact Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground">Email *</label>
              <Input
                type="email"
                value={formData?.email || ''}
                onChange={(e) => setFormData({ ...formData!, email: e.target.value })}
                disabled={!isEditing}
                className={errors.email ? "border-destructive" : ""}
              />
              {errors.email && <p className="text-xs text-destructive mt-1">{errors.email}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-muted-foreground">Phone *</label>
                <Input
                  value={formData?.phone || ''}
                  onChange={(e) => setFormData({ ...formData!, phone: e.target.value })}
                  disabled={!isEditing}
                  className={errors.phone ? "border-destructive" : ""}
                />
                {errors.phone && <p className="text-xs text-destructive mt-1">{errors.phone}</p>}
              </div>
              <div>
                <label className="text-sm text-muted-foreground">Alternate Phone</label>
                <Input
                  value={formData?.alternatePhone || ''}
                  onChange={(e) => setFormData({ ...formData!, alternatePhone: e.target.value })}
                  disabled={!isEditing}
                />
              </div>
            </div>
            <div>
              <label className="text-sm text-muted-foreground">Address</label>
              <Input
                value={formData?.address || ''}
                onChange={(e) => setFormData({ ...formData!, address: e.target.value })}
                disabled={!isEditing}
              />
            </div>
          </CardContent>
        </Card>

        {/* Delete Confirmation Dialog */}
        <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Parent Profile</DialogTitle>
            </DialogHeader>
            <p className="text-muted-foreground">
              Are you sure you want to delete this parent profile? This action cannot be undone.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default ParentProfile;
