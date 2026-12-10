import { useAuth } from '@/contexts/AuthContext';
import { canAct } from '@/config/navigationAccess';
import { ProfileScope, type ProfileSession } from '@/components/core/ProfileScope';
import { useProfileMutation } from '@/hooks/useProfileMutation';
import { useRequestLease } from '@/hooks/useRequestLease';
import { PrivateDocuments } from '@/components/core/PrivateDocuments';
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  DollarSign,
  Star,
  FileText,
  Shield,
  Upload,
  Loader2,
  Trash2,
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

interface StaffData {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  email: string;
  phone: string;
  address: string;
  hireDate: string;
  employeeId: string;
  nationalId: string;
  department: string;
  role: string;
  reportingTo: string;
  status: string;
  photo: string;
  qualifications: { degree: string; institution: string; year: string }[];
  certifications: string[];
  responsibilities: string[];
  salary: { basic: number; allowances: number; deductions: number; net: number };
  performanceReviews: { year: string; rating: number; reviewer: string; comments: string }[];
  attendance: { present: number; absent: number; late: number; percentage: number };
  leaveBalance: { annual: number; sick: number; used: number };
  notes: string;
}
interface StaffWire {
  id?: string | number;
  first_name?: StaffData["firstName"];
  last_name?: StaffData["lastName"];
  date_of_birth?: StaffData["dateOfBirth"];
  gender?: StaffData["gender"];
  email?: StaffData["email"];
  phone?: StaffData["phone"];
  address?: StaffData["address"];
  hire_date?: StaffData["hireDate"];
  created_at?: string;
  employee_id?: StaffData["employeeId"];
  national_id?: StaffData["nationalId"];
  department?: StaffData["department"];
  position?: string;
  reporting_to?: StaffData["reportingTo"];
  status?: StaffData["status"];
  photo?: StaffData["photo"];
  qualifications?: StaffData["qualifications"] | string;
  certifications?: StaffData["certifications"] | string;
  responsibilities?: StaffData["responsibilities"] | string;
  salary?: StaffData["salary"];
  performance_reviews?: StaffData["performanceReviews"];
  attendance?: StaffData["attendance"];
  leave_balance?: StaffData["leaveBalance"];
  notes?: StaffData["notes"];
}


const StaffProfile = () => <ProfileScope>{session=><ScopedStaffProfile key={session.key} session={session}/>}</ProfileScope>;
const ScopedStaffProfile = ({session}:{session:ProfileSession}) => {
  const {id}=session;
  const { user } = useAuth();
  const canEdit = canAct(user, 'update:/staff');
  const canDelete = canAct(user, 'delete:/staff');
  const begin=useRequestLease(session.key), mutation=useProfileMutation('staff');
  const current=(lease:ReturnType<typeof begin>)=>lease.current()&&api.getToken()===session.token;
  const navigate = useNavigate();
  const [editing, setIsEditing] = useState(false);
  const isEditing = canEdit && editing;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [staff, setStaff] = useState<StaffData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const lease=begin('read');
    const fetchStaff = async () => {
      if (!id) return;
      
      setLoading(true);
      setError(null);
      
      try {
        const response = await api.get<{staff?:StaffWire} | StaffWire>(`/staff/${id}`,{signal:lease.signal});
        if(!lease.current()||api.getToken()!==session.token)return;
        if (response.success && response.data) {
          const data = ((response.data as { staff?: StaffWire }).staff || response.data) as StaffWire;
          setStaff({
            id: String(data.id || id),
            firstName: data.first_name || '',
            lastName: data.last_name || '',
            dateOfBirth: data.date_of_birth || '',
            gender: data.gender || '',
            email: data.email || '',
            phone: data.phone || '',
            address: data.address || '',
            hireDate: data.hire_date || data.created_at || '',
            employeeId: data.employee_id || `EMP${id}`,
            nationalId: data.national_id || '',
            department: data.department || '',
            role: data.position || 'Staff',
            reportingTo: data.reporting_to || '',
            status: data.status || 'Active',
            photo: data.photo || '',
            qualifications: data.qualifications ? (typeof data.qualifications === 'string' ? JSON.parse(data.qualifications) : data.qualifications) : [],
            certifications: data.certifications ? (typeof data.certifications === 'string' ? data.certifications.split(',') : data.certifications) : [],
            responsibilities: data.responsibilities ? (typeof data.responsibilities === 'string' ? data.responsibilities.split(',') : data.responsibilities) : [],
            salary: data.salary && typeof data.salary === 'object' && (['basic','allowances','deductions','net'] as const).every(key=>data.salary[key]!=null) ? data.salary : undefined,
            performanceReviews: data.performance_reviews || [],
            attendance: data.attendance || { present: 0, absent: 0, late: 0, percentage: 0 },
            leaveBalance: data.leave_balance || { annual: 0, sick: 0, used: 0 },
            notes: data.notes || '',
          });
        } else {
          setError('Staff member not found');
        }
      } catch (err) {
        if(!lease.current()||api.getToken()!==session.token)return;
        console.error('Error fetching staff:', err);
        setError('Failed to load staff data');
      } finally {
        if(lease.current()&&api.getToken()===session.token)setLoading(false);
      }
    };

    void fetchStaff();
    return ()=>lease.cancel();
  }, [id,begin,session.token]);

  const handleSave = async () => {
    if (!staff||!canEdit||mutation.pending()||api.getToken()!==session.token) return;
    const release=mutation.acquire();if(!release)return;const lease=begin('mutation');
    if(!current(lease)){release();return;}
    setSaving(true);
    try {
      const response = await api.updateStaff(String(staff?.id || ''), {
        first_name: staff?.firstName,
        last_name: staff?.lastName,
        email: staff?.email,
        phone: staff?.phone,
        address: staff?.address,
        date_of_birth: staff?.dateOfBirth || undefined,
        gender: staff?.gender || undefined,
        department: staff?.department,
        position: staff?.role,
        status: staff?.status,
      });
      
      if(!current(lease))return;
      if (response.success) {
        setIsEditing(false);
        toast.success("Staff profile updated successfully");
      } else {
        toast.error("Failed to update profile");
      }
    } catch (err) {
      if(!current(lease))return;
      console.error('Error updating staff:', err);
      toast.error("Failed to update profile");
    } finally {
      release();if(current(lease))setSaving(false);
    }
  };

  const handleDelete = async () => {
    if(!staff||!canDelete||isEditing||mutation.pending()||api.getToken()!==session.token)return;
    const release=mutation.acquire();if(!release)return;const lease=begin('mutation');
    if(!current(lease)){release();return;}setIsDeleting(true);
    try {
      const response=await api.deleteStaff(String(staff.id));
      if(!current(lease))return;
      if(response?.success){toast.success("Staff member deleted successfully");navigate("/dashboard/staff");}
      else toast.error("Failed to delete staff member");
    }catch(err){if(current(lease)){console.error('Error deleting staff:',err);toast.error("Failed to delete staff member");}}
    finally{release();if(current(lease)){setIsDeleting(false);setShowDeleteConfirm(false);}}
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

  if (error || !staff) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/staff">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Staff Profile</h1>
            </div>
          </div>
          <Card className="border-destructive">
            <CardContent className="p-6 text-center">
              <p className="text-destructive">{error || 'Staff member not found'}</p>
              <Link to="/dashboard/staff">
                <Button variant="outline" className="mt-4">
                  Back to Staff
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
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/staff">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Staff Profile</h1>
              <p className="text-muted-foreground">ID: {staff?.employeeId || 'N/A'}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {isEditing ? (
              <Button onClick={handleSave} disabled={saving || mutation.busy}>
                {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                Save Changes
              </Button>
            ) : (
              <>
                {canEdit && <Button variant="outline" disabled={saving || isDeleting} onClick={() => {if(!mutation.owns())setIsEditing(true);}}>
                  <Edit className="w-4 h-4 mr-2" />
                  Edit Profile
                </Button>}
                {canDelete && <Button variant="destructive" disabled={mutation.busy} onClick={() => {if(!mutation.pending())setShowDeleteConfirm(true);}}>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete
                </Button>}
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
                  <AvatarImage src={staff?.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {staff?.firstName?.[0] || 'S'}{staff?.lastName?.[0] || 'T'}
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
                    {staff?.firstName || ''} {staff?.lastName || ''}
                  </h2>
                  <p className="text-muted-foreground">{staff?.role || 'N/A'} • {staff?.department || 'N/A'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={staff?.status === "Active" ? "default" : "secondary"}>
                    {staff?.status || 'Unknown'}
                  </Badge>
                  <Badge variant="outline">{staff?.employeeId || 'N/A'}</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {staff?.email || 'N/A'}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {staff?.phone || 'N/A'}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    Joined: {staff?.hireDate ? new Date(staff.hireDate).toLocaleDateString() : 'N/A'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-primary/10">
                  <p className="text-2xl font-bold text-primary">{staff?.attendance?.percentage || 0}%</p>
                  <p className="text-xs text-muted-foreground">Attendance</p>
                </div>
                <div className="p-4 rounded-lg bg-accent/10">
                  <div className="flex items-center justify-center gap-1">
                    <Star className="w-5 h-5 text-accent fill-accent" />
                    <p className="text-2xl font-bold text-accent">
                      {(staff?.performanceReviews?.length || 0) > 0 && staff?.performanceReviews?.[0]?.rating ? staff.performanceReviews[0].rating.toFixed(1) : 'N/A'}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">Rating</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-5 w-full max-w-3xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="role">Role</TabsTrigger>
            {staff.salary && <TabsTrigger value="salary">Salary</TabsTrigger>}
            <TabsTrigger value="performance">Performance</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
          </TabsList>

          <TabsContent value="personal" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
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
                      <label className="text-sm text-muted-foreground">First Name</label>
                      <Input 
                        value={staff.firstName} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, firstName: e.target.value });}}
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Last Name</label>
                      <Input 
                        value={staff.lastName} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, lastName: e.target.value });}}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Date of Birth</label>
                      <Input 
                        type="date" 
                        value={staff.dateOfBirth} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, dateOfBirth: e.target.value });}}
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Gender</label>
                      <Input 
                        value={staff.gender} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, gender: e.target.value });}}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">National ID</label>
                    <Input value={staff.nationalId} disabled={!isEditing || saving || isDeleting} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <MapPin className="w-5 h-5" />
                    Contact Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm text-muted-foreground">Email</label>
                    <Input 
                      value={staff.email} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, email: e.target.value });}}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Phone</label>
                    <Input 
                      value={staff.phone} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, phone: e.target.value });}}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input 
                      value={staff.address} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, address: e.target.value });}}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="role" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Briefcase className="w-5 h-5" />
                    Employment Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm text-muted-foreground">Department</label>
                    <Input 
                      value={staff.department} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, department: e.target.value });}}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Role</label>
                    <Input 
                      value={staff.role} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setStaff({ ...staff, role: e.target.value });}}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Reporting To</label>
                    <Input value={staff.reportingTo} disabled={!isEditing || saving || isDeleting} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Hire Date</label>
                    <Input type="date" value={staff.hireDate} disabled />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Shield className="w-5 h-5" />
                    Responsibilities
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {staff.responsibilities.length > 0 ? (
                      staff.responsibilities.map((resp, index) => (
                        <li key={index} className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-primary" />
                          <span className="text-sm">{resp}</span>
                        </li>
                      ))
                    ) : (
                      <p className="text-muted-foreground text-center py-4">No responsibilities defined</p>
                    )}
                  </ul>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg">Attendance & Leave</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid md:grid-cols-6 gap-4">
                    <div className="text-center p-4 rounded-lg bg-success/10">
                      <p className="text-2xl font-bold text-success">{staff.attendance.present}</p>
                      <p className="text-sm text-muted-foreground">Present</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-destructive/10">
                      <p className="text-2xl font-bold text-destructive">{staff.attendance.absent}</p>
                      <p className="text-sm text-muted-foreground">Absent</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-warning/10">
                      <p className="text-2xl font-bold text-warning">{staff.attendance.late}</p>
                      <p className="text-sm text-muted-foreground">Late</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-primary/10">
                      <p className="text-2xl font-bold text-primary">{staff.leaveBalance.annual}</p>
                      <p className="text-sm text-muted-foreground">Annual Leave</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-accent/10">
                      <p className="text-2xl font-bold text-accent">{staff.leaveBalance.sick}</p>
                      <p className="text-sm text-muted-foreground">Sick Leave</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-muted">
                      <p className="text-2xl font-bold">{staff.leaveBalance.used}</p>
                      <p className="text-sm text-muted-foreground">Used</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {staff.salary && (
          <TabsContent value="salary" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <DollarSign className="w-5 h-5" />
                  Salary Details
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-4 gap-4">
                  <div className="text-center p-4 rounded-lg bg-muted">
                    <p className="text-2xl font-bold">R{staff.salary.basic.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Basic Salary</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-success/10">
                    <p className="text-2xl font-bold text-success">R{staff.salary.allowances.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Allowances</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-destructive/10">
                    <p className="text-2xl font-bold text-destructive">R{staff.salary.deductions.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Deductions</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10">
                    <p className="text-2xl font-bold text-primary">R{staff.salary.net.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Net Salary</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          )}

          <TabsContent value="performance" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Star className="w-5 h-5" />
                  Performance Reviews
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {staff.performanceReviews.length > 0 ? (
                    staff.performanceReviews.map((review, index) => (
                      <div key={index} className="p-4 rounded-lg border">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">{review.year} Review</span>
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 text-accent fill-accent" />
                            <span className="font-bold">{review.rating}/5</span>
                          </div>
                        </div>
                        <Progress value={review.rating * 20} className="mb-2" />
                        <p className="text-sm text-muted-foreground">{review.comments}</p>
                        <p className="text-xs text-muted-foreground mt-2">Reviewed by: {review.reviewer}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground text-center py-4">No performance reviews recorded</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {staff.notes && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Additional Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground">{staff.notes}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="documents"><PrivateDocuments entityType="staff" entityId={staff.id || ''}/></TabsContent>
        </Tabs>

        {/* Delete Confirmation Dialog */}
        {canDelete && showDeleteConfirm && !isEditing && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm">
              <h2 className="text-lg font-bold mb-4">Confirm Delete</h2>
              <p className="text-gray-600 mb-6">
                Are you sure you want to delete {staff.firstName} {staff.lastName}? This action cannot be undone.
              </p>
              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting || mutation.busy}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={isDeleting || mutation.busy}
                  className="gap-2"
                >
                  {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Delete Staff
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default StaffProfile;