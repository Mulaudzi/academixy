import {FamilyContacts} from '@/components/chat/FamilyContacts';
import {AcademicRecordActions} from '@/components/core/AcademicRecordActions';
import { canAct } from '@/config/navigationAccess';
import { useAuth } from '@/contexts/AuthContext';
import { rowsFrom, type Row } from '@/components/core/resourceRows';
import { PrivateDocuments } from '@/components/core/PrivateDocuments';
import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Heart,
  BookOpen,
  Users,
  FileText,
  Edit,
  Save,
  ArrowLeft,
  Camera,
  Plus,
  Award,
  Activity,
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface StudentData {
  entity_code?: string;
  id?: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  email: string;
  phone: string;
  address: string;
  enrollmentDate: string;
  grade: string;
  class: string;
  classId: string;
  status: string;
  admissionNumber: string;
  nationalId: string;
  photo: string;
  bloodType: string;
  allergies: string[];
  medicalConditions: string[];
  emergencyContact: string;
  previousSchool: string;
  previousGrade: string;
  transferDate: string;
  extracurriculars: string[];
  notes: string;
  parents: { entity_code: string; name: string; relation: string; phone: string; email: string }[];
  academicHistory: { year: string; grade: string; average: number; position: number }[];
  attendance: { present: number; absent: number; late: number; percentage: number };
  fees: { total: number; paid: number; balance: number; status: string };
}
interface StudentWire {
  id?: string | number;
  first_name?: StudentData["firstName"];
  last_name?: StudentData["lastName"];
  date_of_birth?: StudentData["dateOfBirth"];
  gender?: StudentData["gender"];
  email?: StudentData["email"];
  phone?: StudentData["phone"];
  address?: StudentData["address"];
  enrollment_date?: StudentData["enrollmentDate"];
  created_at?: string;
  grade?: StudentData["grade"];
  class_id?: string | number;
  class_name?: string;
  class?: StudentData["class"];
  status?: StudentData["status"];
  admission_number?: StudentData["admissionNumber"];
  national_id?: StudentData["nationalId"];
  photo?: StudentData["photo"];
  blood_type?: StudentData["bloodType"];
  allergies?: StudentData["allergies"] | string;
  medical_conditions?: StudentData["medicalConditions"] | string;
  emergency_contact?: StudentData["emergencyContact"];
  previous_school?: StudentData["previousSchool"];
  previous_grade?: StudentData["previousGrade"];
  transfer_date?: StudentData["transferDate"];
  extracurriculars?: StudentData["extracurriculars"] | string;
  notes?: StudentData["notes"];
  parents?: {id: number; parent_code?: string; first_name: string; last_name: string; relation?: string; phone: string; email: string}[];
  academic_history?: StudentData["academicHistory"];
  attendance?: StudentData["attendance"];
  fees?: StudentData["fees"];
}


const StudentProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEdit = canAct(user, 'update:/students');
  const canDelete = canAct(user, 'delete:/students');
  const [classes,setClasses] = useState<Row[]>([]);
  const [editing, setIsEditing] = useState(false);
  const isEditing = canEdit && editing;
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [student, setStudent] = useState<StudentData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const fetchData = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      setError(null);
      
      try {
        const response = await api.getStudent(String(id));
        if (response && response.success && response.data) {
          const data = ((response.data as { student?: StudentWire }).student || response.data) as StudentWire;
          const studentData: StudentData = {
            id: String(data.id || id),
            firstName: data.first_name || "",
            lastName: data.last_name || "",
            dateOfBirth: data.date_of_birth || "",
            gender: data.gender || "",
            email: data.email || "",
            phone: data.phone || "",
            address: data.address || "",
            enrollmentDate: data.enrollment_date || data.created_at || "",
            grade: data.grade || "",
            classId: String(data.class_id ?? ""),
            class: data.class_name || data.class || "",
            status: data.status || "Active",
            admissionNumber: data.admission_number || `ADM${id}`,
            nationalId: data.national_id || "",
            photo: data.photo || "",
            bloodType: data.blood_type || "Unknown",
            allergies: data.allergies
              ? typeof data.allergies === "string"
                ? data.allergies.split(",")
                : data.allergies
              : [],
            medicalConditions: data.medical_conditions
              ? typeof data.medical_conditions === "string"
                ? data.medical_conditions.split(",")
                : data.medical_conditions
              : [],
            emergencyContact: data.emergency_contact || "",
            previousSchool: data.previous_school || "",
            previousGrade: data.previous_grade || "",
            transferDate: data.transfer_date || "",
            extracurriculars: data.extracurriculars
              ? typeof data.extracurriculars === "string"
                ? data.extracurriculars.split(",")
                : data.extracurriculars
              : [],
            notes: data.notes || "",
            parents: (data.parents || []).map((p: {id:number;parent_code?:string;first_name:string;last_name:string;relation?:string;phone:string;email:string})=>({entity_code:p.parent_code || String(p.id),name:p.first_name+" "+p.last_name,relation:p.relation || "guardian",phone:p.phone,email:p.email})),
            academicHistory: data.academic_history || [],
            attendance: data.attendance || { present: 0, absent: 0, late: 0, percentage: 0 },
            fees: data.fees || { total: 0, paid: 0, balance: 0, status: "Pending" },
          };
          setStudent(studentData);
        } else {
          setError("Student not found");
        }
      } catch (err) {
        console.error("Error fetching student:", err);
        setError("Failed to load student data");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    if(canEdit) api.get("/classes?limit=100").then(r=>setClasses(rowsFrom(r))).catch(()=>toast.error("Unable to load class choices"));
  }, [id,canEdit]);

  const handleSave = async () => {
    if (!canEdit || !student) return;
    
    try {
      const response = await api.updateStudent(String(student.id), {
        first_name: student.firstName,
        last_name: student.lastName,
        email: student.email,
        phone: student.phone,
        address: student.address,
        date_of_birth: student.dateOfBirth || undefined,
        gender: student.gender || undefined,
        grade: student.grade,
        class_id: student.classId ? Number(student.classId) : undefined,
        status: student.status,
      });
      
      if (response && response.success) {
        setIsEditing(false);
        toast.success("Student profile updated successfully");
      } else {
        toast.error("Failed to update profile");
      }
    } catch (err) {
      console.error("Error updating student:", err);
      toast.error("Failed to update profile");
    }
  };

  const handleDelete = async () => {
    if (!canDelete || !student || student.status.toLowerCase() === 'inactive') return;
    setIsDeleting(true);
    try {
      const response = await api.deleteStudent(String(student.id));
      if (response && response.success) {
        toast.success("Student deactivated successfully");
        navigate("/dashboard/students");
      } else {
        toast.error("Failed to deactivate student");
        setShowDeleteConfirm(false);
        setIsDeleting(false);
      }
    } catch (err) {
      console.error("Error deactivating student:", err);
      toast.error("Failed to deactivate student");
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

  if (error || !student) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/students">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Student Profile</h1>
            </div>
          </div>
          <Card className="border-destructive">
            <CardContent className="p-6 text-center">
              <p className="text-destructive">{error || "Student not found"}</p>
              <Link to="/dashboard/students">
                <Button variant="outline" className="mt-4">
                  Back to Students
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
            <Link to="/dashboard/students">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Student Profile</h1>
              <p className="text-muted-foreground">ID: {student?.id || "N/A"}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {isEditing ? (
              <Button onClick={handleSave}>
                <Save className="w-4 h-4 mr-2" />
                Save Changes
              </Button>
            ) : (
              <>
                {canEdit && <Button variant="outline" onClick={() => setIsEditing(true)}>
                  <Edit className="w-4 h-4 mr-2" />
                  Edit Profile
                </Button>}
                {canDelete && student.status.toLowerCase() !== 'inactive' && <Button variant="destructive" onClick={() => setShowDeleteConfirm(true)}>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Deactivate
                </Button>}
              </>
            )}
          </div>
        </div>

        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <div>
                <Avatar className="w-32 h-32 border-4 border-primary/20">
                  <AvatarImage src={student?.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {student?.firstName?.[0]}{student?.lastName?.[0]}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div className="flex-1 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {student?.firstName || ""} {student?.lastName || ""}
                  </h2>
                  <p className="text-muted-foreground">{student?.grade || "N/A"} • {student?.class || "N/A"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={student?.status === "Active" ? "default" : "secondary"}>
                    {student?.status || "Unknown"}
                  </Badge>
                  <Badge variant="outline">{student?.admissionNumber || "N/A"}</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {student?.email || "N/A"}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {student?.phone || "N/A"}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    DOB: {student?.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString() : "N/A"}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-5 w-full max-w-3xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="academic">Academic</TabsTrigger>
            <TabsTrigger value="parents">Parents</TabsTrigger>
            <TabsTrigger value="health">Health</TabsTrigger>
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
                    <Input value={student.firstName} disabled={!isEditing} onChange={e=>setStudent({...student,firstName:e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Last Name</label>
                    <Input value={student.lastName} disabled={!isEditing} onChange={e=>setStudent({...student,lastName:e.target.value})} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="academic" className="space-y-6">
            {student.id && <AcademicRecordActions key={student.id} student={student.id} />}
            <Card>
              <CardHeader>
                <CardTitle>Academic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm text-muted-foreground">Grade</label>
                  <Input value={student.grade} disabled={!isEditing} onChange={e=>setStudent({...student,grade:e.target.value})} />
                </div>
                <div>
                  <label className="text-sm text-muted-foreground">Class</label>
                  {isEditing ? <select aria-label="Class" className="w-full border rounded p-2 bg-background" value={student.classId} onChange={e=>setStudent({...student,classId:e.target.value,class:String(classes.find(c=>String(c.id)===e.target.value)?.name??"")})}><option value="">Select class</option>{classes.map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select> : <Input value={student.class || "Not Set"} disabled />}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="parents" className="space-y-6">
            {student.id && <FamilyContacts learner={student.id} />}
            <Card>
              <CardHeader>
                <CardTitle>Parents/Guardians</CardTitle>
              </CardHeader>
              <CardContent>
                {student.parents && student.parents.length > 0 ? (
                  <div className="grid gap-4">
                    {student.parents.map((parent) => (
                      <div key={parent.entity_code} className="p-4 rounded-lg border bg-muted/50">
                        <p className="font-medium">{parent.name}</p>
                        <p className="text-sm text-muted-foreground">{parent.relation}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">No parents linked</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="health" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Health Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm text-muted-foreground">Blood Type</label>
                  <Input value={student.bloodType} disabled />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="documents"><PrivateDocuments entityType="student" entityId={student.id || ''}/></TabsContent>
        </Tabs>

        {/* Delete Confirmation Dialog */}
        {canDelete && showDeleteConfirm && !isEditing && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm">
              <h2 className="text-lg font-bold mb-4">Deactivate student?</h2>
              <p className="text-gray-600 mb-6">
                {student.firstName} {student.lastName} will be marked inactive. Their record and history are kept, and any linked student sign-in is disabled.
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
                  Deactivate student
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default StudentProfile;
