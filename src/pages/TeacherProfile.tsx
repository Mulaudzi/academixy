import { useAuth } from '@/contexts/AuthContext';
import { canAct } from '@/config/navigationAccess';
import { ProfileScope, type ProfileSession } from '@/components/core/ProfileScope';
import { useProfileMutation } from '@/hooks/useProfileMutation';
import { useRequestLease } from '@/hooks/useRequestLease';
import { PrivateDocuments } from '@/components/core/PrivateDocuments';
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  BookOpen,
  Award,
  Edit,
  Save,
  ArrowLeft,
  Camera,
  Plus,
  Briefcase,
  DollarSign,
  Star,
  FileText,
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

interface TeacherData {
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
  designation: string;
  status: string;
  photo: string;
  qualifications: { degree: string; institution: string; year: string }[];
  certifications: string[];
  subjects: string[];
  classes: string[];
  yearsExperience: number;
  salary: { basic: number; allowances: number; deductions: number; net: number };
  performanceReviews: { year: string; rating: number; reviewer: string; comments: string }[];
  attendance: { present: number; absent: number; late: number; percentage: number };
  notes: string;
}
interface TeacherWire {
  id?: string | number;
  first_name?: TeacherData["firstName"];
  last_name?: TeacherData["lastName"];
  date_of_birth?: TeacherData["dateOfBirth"];
  gender?: TeacherData["gender"];
  email?: TeacherData["email"];
  phone?: TeacherData["phone"];
  address?: TeacherData["address"];
  hire_date?: TeacherData["hireDate"];
  created_at?: string;
  employee_id?: TeacherData["employeeId"];
  national_id?: TeacherData["nationalId"];
  department?: TeacherData["department"];
  designation?: TeacherData["designation"];
  status?: TeacherData["status"];
  photo?: TeacherData["photo"];
  qualification?: string | null;
  qualifications?: unknown;
  certifications?: unknown;
  subjects?: unknown;
  classes?: unknown;
  years_experience?: TeacherData["yearsExperience"];
  salary?: TeacherData["salary"];
  performance_reviews?: TeacherData["performanceReviews"];
  attendance?: TeacherData["attendance"];
  notes?: TeacherData["notes"];
}

function profileList(value: unknown): unknown[] {
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return [];
    try {
      const decoded: unknown = JSON.parse(text);
      return Array.isArray(decoded) ? decoded : decoded == null ? [] : [decoded];
    } catch {
      return [text];
    }
  }
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

function profileText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function profileNames(value: unknown): string[] {
  return [...new Set(profileList(value).flatMap(item =>
    typeof item === 'string' ? item.split(',').map(profileText)
      : item && typeof item === 'object' && 'name' in item ? [profileText(item.name)] : []
  ).filter(Boolean))];
}

function profileQualifications(value: unknown, legacy: string | null | undefined): TeacherData['qualifications'] {
  const parsed = profileList(value).flatMap(item => {
    if (typeof item === 'string' && item.trim()) return [{ degree: item.trim(), institution: '', year: '' }];
    if (!item || typeof item !== 'object' || !('degree' in item)) return [];
    const degree = profileText(item.degree);
    return degree ? [{
      degree,
      institution: 'institution' in item ? profileText(item.institution) : '',
      year: 'year' in item ? profileText(item.year) : '',
    }] : [];
  });
  return parsed.length || !legacy?.trim() ? parsed : [{ degree: legacy.trim(), institution: '', year: '' }];
}

const TeacherProfile = () => <ProfileScope>{session=><ScopedTeacherProfile key={session.key} session={session}/>}</ProfileScope>;
const ScopedTeacherProfile = ({session}:{session:ProfileSession}) => {
  const {id}=session;
  const { user } = useAuth();
  const canEdit = canAct(user, 'update:/teachers');
  const canDelete = canAct(user, 'delete:/teachers');
  const begin=useRequestLease(session.key), mutation=useProfileMutation('teacher');
  const current=(lease:ReturnType<typeof begin>)=>lease.current()&&api.getToken()===session.token;
  const navigate = useNavigate();
  const [editing, setIsEditing] = useState(false);
  const isEditing = canEdit && editing;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [teacher, setTeacher] = useState<TeacherData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const lease=begin('read');
    const fetchTeacher = async () => {
      if (!id) return;
      
      setLoading(true);
      setError(null);
      
      try {
        const response = await api.get<{teacher?:TeacherWire} | TeacherWire>(`/teachers/${id}`,{signal:lease.signal});
        if(!lease.current()||api.getToken()!==session.token)return;
        if (response.success && response.data) {
          const data = ((response.data as { teacher?: TeacherWire }).teacher || response.data) as TeacherWire;
          setTeacher({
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
            designation: data.designation || 'Teacher',
            status: data.status || 'Active',
            photo: data.photo || '',
            qualifications: profileQualifications(data.qualifications, data.qualification),
            certifications: profileNames(data.certifications),
            subjects: profileNames(data.subjects),
            classes: profileNames(data.classes),
            yearsExperience: data.years_experience || 0,
            salary: data.salary && typeof data.salary === 'object' && (['basic','allowances','deductions','net'] as const).every(key=>data.salary[key]!=null) ? data.salary : undefined,
            performanceReviews: data.performance_reviews || [],
            attendance: data.attendance || { present: 0, absent: 0, late: 0, percentage: 0 },
            notes: data.notes || '',
          });
        } else {
          setError('Teacher not found');
        }
      } catch (err) {
        if(!lease.current()||api.getToken()!==session.token)return;
        console.error('Error fetching teacher:', err);
        setError('Failed to load teacher data');
      } finally {
        if(lease.current()&&api.getToken()===session.token)setLoading(false);
      }
    };

    void fetchTeacher();
    return ()=>lease.cancel();
  }, [id,begin,session.token]);

  const handleSave = async () => {
    if (!teacher||!canEdit||mutation.pending()||api.getToken()!==session.token) return;
    const release=mutation.acquire();if(!release)return;const lease=begin('mutation');
    if(!current(lease)){release();return;}
    setSaving(true);
    try {
      const response = await api.updateTeacher(String(teacher?.id || ''), {
        first_name: teacher?.firstName,
        last_name: teacher?.lastName,
        email: teacher?.email,
        phone: teacher?.phone,
        address: teacher?.address,
        date_of_birth: teacher?.dateOfBirth || undefined,
        gender: teacher?.gender || undefined,
        status: teacher?.status,
      });
      
      if(!current(lease))return;
      if (response.success) {
        setIsEditing(false);
        toast.success("Teacher profile updated successfully");
      } else {
        toast.error("Failed to update profile");
      }
    } catch (err) {
      if(!current(lease))return;
      console.error('Error updating teacher:', err);
      toast.error("Failed to update profile");
    } finally {
      release();if(current(lease))setSaving(false);
    }
  };

  const handleDelete = async () => {
    if(!teacher||!canDelete||isEditing||mutation.pending()||api.getToken()!==session.token)return;
    const release=mutation.acquire();if(!release)return;const lease=begin('mutation');
    if(!current(lease)){release();return;}setIsDeleting(true);
    try {
      const response=await api.deleteTeacher(String(teacher.id));
      if(!current(lease))return;
      if(response?.success){toast.success("Teacher deleted successfully");navigate("/dashboard/teachers");}
      else toast.error("Failed to delete teacher");
    }catch(err){if(current(lease)){console.error('Error deleting teacher:',err);toast.error("Failed to delete teacher");}}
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

  if (error || !teacher) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/teachers">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Teacher Profile</h1>
            </div>
          </div>
          <Card className="border-destructive">
            <CardContent className="p-6 text-center">
              <p className="text-destructive">{error || 'Teacher not found'}</p>
              <Link to="/dashboard/teachers">
                <Button variant="outline" className="mt-4">
                  Back to Teachers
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
            <Link to="/dashboard/teachers">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Teacher Profile</h1>
              <p className="text-muted-foreground">ID: {teacher?.employeeId || 'N/A'}</p>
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
                  <AvatarImage src={teacher?.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {teacher?.firstName?.[0] || 'T'}{teacher?.lastName?.[0] || 'E'}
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
                    {teacher?.firstName || ''} {teacher?.lastName || ''}
                  </h2>
                  <p className="text-muted-foreground">{teacher?.designation || 'N/A'} • {teacher?.department || 'N/A'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={teacher?.status === "Active" ? "default" : "secondary"}>
                    {teacher?.status || 'Unknown'}
                  </Badge>
                  <Badge variant="outline">{teacher?.employeeId || 'N/A'}</Badge>
                  {(teacher?.yearsExperience || 0) > 0 && (
                    <Badge variant="outline" className="bg-accent/10 text-accent border-accent/20">
                      {teacher?.yearsExperience || 0} Years Experience
                    </Badge>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {teacher?.email || 'N/A'}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {teacher?.phone || 'N/A'}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    Joined: {teacher?.hireDate ? new Date(teacher.hireDate).toLocaleDateString() : 'N/A'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-primary/10">
                  <p className="text-2xl font-bold text-primary">{teacher?.attendance?.percentage || 0}%</p>
                  <p className="text-xs text-muted-foreground">Attendance</p>
                </div>
                <div className="p-4 rounded-lg bg-accent/10">
                  <div className="flex items-center justify-center gap-1">
                    <Star className="w-5 h-5 text-accent fill-accent" />
                    <p className="text-2xl font-bold text-accent">
                      {(teacher?.performanceReviews?.length || 0) > 0 && teacher?.performanceReviews?.[0]?.rating ? teacher.performanceReviews[0].rating.toFixed(1) : 'N/A'}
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
          <TabsList className="grid grid-cols-6 w-full max-w-3xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="qualifications">Qualifications</TabsTrigger>
            <TabsTrigger value="classes">Classes</TabsTrigger>
            {teacher.salary && <TabsTrigger value="salary">Salary</TabsTrigger>}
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
                        value={teacher.firstName} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, firstName: e.target.value });}}
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Last Name</label>
                      <Input 
                        value={teacher.lastName} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, lastName: e.target.value });}}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Date of Birth</label>
                      <Input 
                        type="date" 
                        value={teacher.dateOfBirth} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, dateOfBirth: e.target.value });}}
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Gender</label>
                      <Input 
                        value={teacher.gender} 
                        disabled={!isEditing || saving || isDeleting}
                        onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, gender: e.target.value });}}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">National ID</label>
                    <Input value={teacher.nationalId} disabled={!isEditing || saving || isDeleting} />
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
                      value={teacher.email} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, email: e.target.value });}}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Phone</label>
                    <Input 
                      value={teacher.phone} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, phone: e.target.value });}}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input 
                      value={teacher.address} 
                      disabled={!isEditing || saving || isDeleting}
                      onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, address: e.target.value });}}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Briefcase className="w-5 h-5" />
                    Employment Details
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Department</label>
                      <Input 
                        value={teacher.department} 
                        disabled
                        onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, department: e.target.value });}}
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Designation</label>
                      <Input 
                        value={teacher.designation} 
                        disabled
                        onChange={(e) => {if(!mutation.owns())setTeacher({ ...teacher, designation: e.target.value });}}
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Hire Date</label>
                      <Input type="date" value={teacher.hireDate} disabled={!isEditing || saving || isDeleting} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Experience</label>
                      <Input value={`${teacher.yearsExperience} years`} disabled />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="qualifications" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Award className="w-5 h-5" />
                    Academic Qualifications
                  </CardTitle>
                  {isEditing && (
                    <Button size="sm" variant="outline">
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {teacher.qualifications.length > 0 ? (
                      teacher.qualifications.map((qual, index) => (
                        <div key={index} className="p-4 rounded-lg border bg-muted/50">
                          <p className="font-medium">{qual.degree}</p>
                          {qual.institution && <p className="text-sm text-muted-foreground">{qual.institution}</p>}
                          {qual.year && <Badge variant="outline" className="mt-2">{qual.year}</Badge>}
                        </div>
                      ))
                    ) : (
                      <p className="text-muted-foreground text-center py-4">No qualifications recorded</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Certifications
                  </CardTitle>
                  {isEditing && (
                    <Button size="sm" variant="outline">
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {teacher.certifications.length > 0 ? (
                      teacher.certifications.map((cert) => (
                        <Badge key={cert} variant="secondary" className="py-2 px-3">
                          {cert}
                        </Badge>
                      ))
                    ) : (
                      <p className="text-muted-foreground text-center py-4 w-full">No certifications recorded</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <BookOpen className="w-5 h-5" />
                    Subjects Taught
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {teacher.subjects.length > 0 ? (
                      teacher.subjects.map((subject) => (
                        <Badge key={subject} className="py-2 px-4 text-sm">
                          {subject}
                        </Badge>
                      ))
                    ) : (
                      <p className="text-muted-foreground text-center py-4 w-full">No subjects assigned</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="classes" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Assigned Classes</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-3 gap-4">
                  {teacher.classes.length > 0 ? (
                    teacher.classes.map((cls) => (
                      <div key={cls} className="p-4 rounded-lg border bg-muted/50 text-center">
                        <BookOpen className="w-8 h-8 mx-auto mb-2 text-primary" />
                        <p className="font-medium">{cls}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground text-center py-4 col-span-3">No classes assigned</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Attendance Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-4 gap-4">
                  <div className="text-center p-4 rounded-lg bg-success/10">
                    <p className="text-2xl font-bold text-success">{teacher.attendance.present}</p>
                    <p className="text-sm text-muted-foreground">Days Present</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-destructive/10">
                    <p className="text-2xl font-bold text-destructive">{teacher.attendance.absent}</p>
                    <p className="text-sm text-muted-foreground">Days Absent</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-warning/10">
                    <p className="text-2xl font-bold text-warning">{teacher.attendance.late}</p>
                    <p className="text-sm text-muted-foreground">Late Arrivals</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10">
                    <p className="text-2xl font-bold text-primary">{teacher.attendance.percentage}%</p>
                    <p className="text-sm text-muted-foreground">Attendance Rate</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {teacher.salary && (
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
                    <p className="text-2xl font-bold">R{teacher.salary.basic.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Basic Salary</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-success/10">
                    <p className="text-2xl font-bold text-success">R{teacher.salary.allowances.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Allowances</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-destructive/10">
                    <p className="text-2xl font-bold text-destructive">R{teacher.salary.deductions.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Deductions</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10">
                    <p className="text-2xl font-bold text-primary">R{teacher.salary.net.toLocaleString()}</p>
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
                  {teacher.performanceReviews.length > 0 ? (
                    teacher.performanceReviews.map((review, index) => (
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

            {teacher.notes && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Additional Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground">{teacher.notes}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="documents"><PrivateDocuments entityType="teacher" entityId={teacher.id || ''}/></TabsContent>
        </Tabs>

        {/* Delete Confirmation Dialog */}
        {canDelete && showDeleteConfirm && !isEditing && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm">
              <h2 className="text-lg font-bold mb-4">Confirm Delete</h2>
              <p className="text-gray-600 mb-6">
                Are you sure you want to delete {teacher.firstName} {teacher.lastName}? This action cannot be undone.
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
                  Delete Teacher
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default TeacherProfile;
