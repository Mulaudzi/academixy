import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Edit,
  Save,
  ArrowLeft,
  Camera,
  Briefcase,
  FileText,
  Loader2,
  Trash2,
  Upload,
  Badge as BadgeIcon,
  Zap,
  AlertCircle,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { api } from "@/lib/api";

interface DriverData {
  entity_code: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  hireDate: string;
  employeeId: string;
  nationalId: string;
  licenseNumber: string;
  licenseClass: string;
  licenseExpiry: string;
  vehicle: string;
  vehicleRegNumber: string;
  insuranceProvider: string;
  insuranceExpiry: string;
  status: string;
  photo: string;
  yearsExperience: number;
  violations: number;
  accidents: number;
  routesAssigned: string[];
  notes: string;
  emergencyContact: string;
  emergencyContactPhone: string;
}

const DriverProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [driver, setDriver] = useState<DriverData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDriver = async () => {
      if (!id) return;

      setLoading(true);
      setError(null);

      try {
        const response = await api.getDriver(String(id));
        if (response.success && response.data) {
          const data = (response.data as any).driver || response.data;
          setDriver({
            entity_code: String(data.entity_code || id),
            firstName: data.first_name || "",
            lastName: data.last_name || "",
            email: data.email || "",
            phone: data.phone || "",
            address: data.address || "",
            hireDate: data.hire_date || data.created_at || "",
            employeeId: data.employee_id || `DRV${id}`,
            nationalId: data.national_id || "",
            licenseNumber: data.license_number || "",
            licenseClass: data.license_class || "",
            licenseExpiry: data.license_expiry || "",
            vehicle: data.vehicle || "",
            vehicleRegNumber: data.vehicle_registration || "",
            insuranceProvider: data.insurance_provider || "",
            insuranceExpiry: data.insurance_expiry || "",
            status: data.status || "Active",
            photo: data.photo || "",
            yearsExperience: data.years_experience || 0,
            violations: data.violations || 0,
            accidents: data.accidents || 0,
            routesAssigned: data.routes_assigned
              ? typeof data.routes_assigned === "string"
                ? data.routes_assigned.split(",")
                : data.routes_assigned
              : [],
            notes: data.notes || "",
            emergencyContact: data.emergency_contact || "",
            emergencyContactPhone: data.emergency_contact_phone || "",
          });
        } else {
          setError("Driver not found");
        }
      } catch (err) {
        console.error("Error fetching driver:", err);
        setError("Failed to load driver data");
      } finally {
        setLoading(false);
      }
    };

    fetchDriver();
  }, [id]);

  const handleSave = async () => {
    if (!driver) return;

    setSaving(true);
    try {
      const response = await api.updateDriver(String(driver.entity_code || id), {
        first_name: driver.firstName,
        last_name: driver.lastName,
        email: driver.email,
        phone: driver.phone,
        address: driver.address,
        license_number: driver.licenseNumber,
        license_class: driver.licenseClass,
        vehicle: driver.vehicle,
        status: driver.status,
      });

      if (response && response.success) {
        setIsEditing(false);
        toast.success("Driver profile updated successfully");
      } else {
        toast.error("Failed to update profile");
      }
    } catch (err) {
      console.error("Error updating driver:", err);
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!driver) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteDriver(String(driver.entity_code || id));
      if (response && response.success) {
        toast.success("Driver deleted successfully");
        navigate("/dashboard/drivers");
      } else {
        toast.error("Failed to delete driver");
        setShowDeleteConfirm(false);
        setIsDeleting(false);
      }
    } catch (err) {
      console.error("Error deleting driver:", err);
      toast.error("Failed to delete driver");
      setShowDeleteConfirm(false);
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Skeleton className="w-10 h-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
          <Card>
            <CardContent className="p-6">
              <div className="flex gap-6">
                <Skeleton className="w-32 h-32 rounded-full" />
                <div className="flex-1 space-y-4">
                  <Skeleton className="h-8 w-64" />
                  <Skeleton className="h-4 w-48" />
                  <div className="flex gap-2">
                    <Skeleton className="h-6 w-20" />
                    <Skeleton className="h-6 w-24" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  if (error || !driver) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/drivers">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Driver Profile</h1>
            </div>
          </div>
          <Card className="border-destructive">
            <CardContent className="p-6 text-center">
              <p className="text-destructive">{error || "Driver not found"}</p>
              <Link to="/dashboard/drivers">
                <Button variant="outline" className="mt-4">
                  Back to Drivers
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/drivers">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Driver Profile</h1>
              <p className="text-muted-foreground">ID: {driver?.employeeId || "N/A"}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {isEditing ? (
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                Save Changes
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setIsEditing(true)}>
                  <Edit className="w-4 h-4 mr-2" />
                  Edit Profile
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
              <div>
                <Avatar className="w-32 h-32 border-4 border-primary/20">
                  <AvatarImage src={driver.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {driver.firstName?.[0]}{driver.lastName?.[0]}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div className="flex-1 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {driver.firstName} {driver.lastName}
                  </h2>
                  <p className="text-muted-foreground">{driver.licenseClass || "N/A"} License</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={driver.status === "active" ? "default" : "secondary"}>
                    {driver.status || "Unknown"}
                  </Badge>
                  <Badge variant="outline">ID: {driver.employeeId}</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {driver.email || "N/A"}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {driver.phone || "N/A"}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Briefcase className="w-4 h-4" />
                    {driver.yearsExperience} years
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-4 w-full max-w-3xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="license">License & Vehicle</TabsTrigger>
            <TabsTrigger value="safety">Safety Record</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
          </TabsList>

          <TabsContent value="personal" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">First Name</label>
                    <Input
                      value={driver.firstName}
                      onChange={(e) => setDriver({ ...driver, firstName: e.target.value })}
                      disabled={!isEditing}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Last Name</label>
                    <Input
                      value={driver.lastName}
                      onChange={(e) => setDriver({ ...driver, lastName: e.target.value })}
                      disabled={!isEditing}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Email</label>
                    <Input
                      value={driver.email}
                      onChange={(e) => setDriver({ ...driver, email: e.target.value })}
                      disabled={!isEditing}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Phone</label>
                    <Input
                      value={driver.phone}
                      onChange={(e) => setDriver({ ...driver, phone: e.target.value })}
                      disabled={!isEditing}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input value={driver.address || "N/A"} disabled />
                  </div>
                </div>

                <div className="pt-4 border-t space-y-4">
                  <h3 className="font-semibold">Emergency Contact</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Contact Name</label>
                      <Input value={driver.emergencyContact || "N/A"} disabled />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Phone Number</label>
                      <Input value={driver.emergencyContactPhone || "N/A"} disabled />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="license" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>License Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">License Number</label>
                    <Input value={driver.licenseNumber} disabled />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">License Class</label>
                    <Input value={driver.licenseClass} disabled />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">License Expiry</label>
                    <Input
                      value={
                        driver.licenseExpiry ? new Date(driver.licenseExpiry).toLocaleDateString() : "N/A"
                      }
                      disabled
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Years of Experience</label>
                    <Input value={driver.yearsExperience} disabled />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Vehicle Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">Vehicle</label>
                    <Input value={driver.vehicle || "N/A"} disabled />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Registration Number</label>
                    <Input value={driver.vehicleRegNumber || "N/A"} disabled />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Insurance Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground">Insurance Provider</label>
                    <Input value={driver.insuranceProvider || "N/A"} disabled />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Expiry Date</label>
                    <Input
                      value={
                        driver.insuranceExpiry ? new Date(driver.insuranceExpiry).toLocaleDateString() : "N/A"
                      }
                      disabled
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="safety" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardContent className="p-6 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-warning/10 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-warning" />
                  </div>
                  <div>
                    <p className="text-2xl font-display font-bold text-foreground">{driver.violations}</p>
                    <p className="text-sm text-muted-foreground">Traffic Violations</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-destructive/10 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-destructive" />
                  </div>
                  <div>
                    <p className="text-2xl font-display font-bold text-foreground">{driver.accidents}</p>
                    <p className="text-sm text-muted-foreground">Accidents</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                    <Zap className="w-6 h-6 text-success" />
                  </div>
                  <div>
                    <p className="text-2xl font-display font-bold text-foreground">
                      {100 - (driver.violations + driver.accidents) * 5}%
                    </p>
                    <p className="text-sm text-muted-foreground">Safety Rating</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {driver.routesAssigned && driver.routesAssigned.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Routes Assigned</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {driver.routesAssigned.map((route, index) => (
                      <Badge key={index} variant="secondary">
                        {route}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {driver.notes && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Additional Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground">{driver.notes}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="documents" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Uploaded Documents
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { name: "Driver's License", icon: FileText },
                    { name: "Vehicle Registration", icon: FileText },
                    { name: "Insurance Certificate", icon: FileText },
                  ].map((doc) => (
                    <Card key={doc.name} className="border">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 flex-1">
                            <doc.icon className="w-5 h-5 text-blue-500 mt-1 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm">{doc.name}</p>
                              <p className="text-xs text-muted-foreground mt-1">No document uploaded</p>
                            </div>
                          </div>
                          {isEditing ? (
                            <Button variant="outline" size="sm">
                              <Upload className="w-4 h-4" />
                            </Button>
                          ) : (
                            <Badge variant="outline" className="text-xs">Not Available</Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                
                {isEditing && (
                  <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-800">
                      <span className="font-medium">Tip:</span> You can upload documents to keep your profile complete and up-to-date.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Delete Confirmation Dialog */}
        {showDeleteConfirm && !isEditing && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm">
              <h2 className="text-lg font-bold mb-4">Confirm Delete</h2>
              <p className="text-gray-600 mb-6">
                Are you sure you want to delete {driver.firstName} {driver.lastName}? This action cannot be undone.
              </p>
              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="gap-2"
                >
                  {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Delete Driver
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default DriverProfile;
