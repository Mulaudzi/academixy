import { useState } from "react";
import { useParams, Link } from "react-router-dom";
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
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";

const mockStudent = {
  id: "STU001",
  firstName: "Thabo",
  lastName: "Molefe",
  dateOfBirth: "2008-05-15",
  gender: "Male",
  email: "thabo.molefe@student.academixy.com",
  phone: "+27 72 123 4567",
  address: "45 Oak Avenue, Sandton, Johannesburg, 2196",
  enrollmentDate: "2022-01-15",
  grade: "Grade 10",
  class: "10A",
  status: "Active",
  admissionNumber: "ADM2022001",
  nationalId: "0805155012089",
  photo: "",
  bloodType: "O+",
  allergies: ["Peanuts", "Dust"],
  medicalConditions: ["Mild Asthma"],
  emergencyContact: "+27 82 987 6543",
  previousSchool: "Parktown Primary School",
  previousGrade: "Grade 7",
  transferDate: "2022-01-10",
  extracurriculars: ["Soccer", "Chess Club", "Debate Society"],
  notes: "Excellent student with leadership potential. Class prefect for 2024.",
  parents: [
    { id: "PAR001", name: "Sipho Molefe", relation: "Father", phone: "+27 82 111 2222", email: "sipho.molefe@email.com" },
    { id: "PAR002", name: "Nomsa Molefe", relation: "Mother", phone: "+27 82 333 4444", email: "nomsa.molefe@email.com" },
  ],
  academicHistory: [
    { year: "2023", grade: "Grade 9", average: 78, position: 5 },
    { year: "2022", grade: "Grade 8", average: 75, position: 8 },
  ],
  attendance: { present: 156, absent: 4, late: 2, percentage: 96.3 },
  fees: { total: 45000, paid: 45000, balance: 0, status: "Paid" },
};

const StudentProfile = () => {
  const { id } = useParams();
  const [isEditing, setIsEditing] = useState(false);
  const [student, setStudent] = useState(mockStudent);

  const handleSave = () => {
    setIsEditing(false);
    toast.success("Student profile updated successfully");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard/students">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Student Profile</h1>
              <p className="text-muted-foreground">ID: {student.id}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {isEditing ? (
              <Button onClick={handleSave}>
                <Save className="w-4 h-4 mr-2" />
                Save Changes
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setIsEditing(true)}>
                <Edit className="w-4 h-4 mr-2" />
                Edit Profile
              </Button>
            )}
          </div>
        </div>

        {/* Profile Header Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <div className="relative">
                <Avatar className="w-32 h-32 border-4 border-primary/20">
                  <AvatarImage src={student.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {student.firstName[0]}{student.lastName[0]}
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
                    {student.firstName} {student.lastName}
                  </h2>
                  <p className="text-muted-foreground">{student.grade} • {student.class}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={student.status === "Active" ? "default" : "secondary"}>
                    {student.status}
                  </Badge>
                  <Badge variant="outline">{student.admissionNumber}</Badge>
                  <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                    Blood: {student.bloodType}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {student.email}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {student.phone}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    DOB: {new Date(student.dateOfBirth).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-primary/10">
                  <p className="text-2xl font-bold text-primary">{student.attendance.percentage}%</p>
                  <p className="text-xs text-muted-foreground">Attendance</p>
                </div>
                <div className="p-4 rounded-lg bg-accent/10">
                  <p className="text-2xl font-bold text-accent">78%</p>
                  <p className="text-xs text-muted-foreground">Average</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-5 w-full max-w-2xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="academic">Academic</TabsTrigger>
            <TabsTrigger value="parents">Parents</TabsTrigger>
            <TabsTrigger value="health">Health</TabsTrigger>
            <TabsTrigger value="fees">Fees</TabsTrigger>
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
                      <Input value={student.firstName} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Last Name</label>
                      <Input value={student.lastName} disabled={!isEditing} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Date of Birth</label>
                      <Input type="date" value={student.dateOfBirth} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Gender</label>
                      <Input value={student.gender} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">National ID</label>
                    <Input value={student.nationalId} disabled={!isEditing} />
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
                    <Input value={student.email} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Phone</label>
                    <Input value={student.phone} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input value={student.address} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Emergency Contact</label>
                    <Input value={student.emergencyContact} disabled={!isEditing} />
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Activity className="w-5 h-5" />
                    Extracurricular Activities
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {student.extracurriculars.map((activity) => (
                      <Badge key={activity} variant="secondary" className="text-sm py-1 px-3">
                        {activity}
                      </Badge>
                    ))}
                    {isEditing && (
                      <Button variant="outline" size="sm">
                        <Plus className="w-4 h-4 mr-1" />
                        Add Activity
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="academic" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <BookOpen className="w-5 h-5" />
                    Current Enrollment
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Grade</label>
                      <Input value={student.grade} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Class</label>
                      <Input value={student.class} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Enrollment Date</label>
                    <Input type="date" value={student.enrollmentDate} disabled={!isEditing} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Previous School
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm text-muted-foreground">School Name</label>
                    <Input value={student.previousSchool} disabled={!isEditing} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Previous Grade</label>
                      <Input value={student.previousGrade} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Transfer Date</label>
                      <Input type="date" value={student.transferDate} disabled={!isEditing} />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Award className="w-5 h-5" />
                    Academic History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-2 text-sm font-medium text-muted-foreground">Year</th>
                          <th className="text-left py-2 text-sm font-medium text-muted-foreground">Grade</th>
                          <th className="text-left py-2 text-sm font-medium text-muted-foreground">Average</th>
                          <th className="text-left py-2 text-sm font-medium text-muted-foreground">Position</th>
                        </tr>
                      </thead>
                      <tbody>
                        {student.academicHistory.map((record) => (
                          <tr key={record.year} className="border-b">
                            <td className="py-3">{record.year}</td>
                            <td className="py-3">{record.grade}</td>
                            <td className="py-3">{record.average}%</td>
                            <td className="py-3">#{record.position}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="parents" className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Linked Parents/Guardians
                </CardTitle>
                <Button size="sm">
                  <Plus className="w-4 h-4 mr-2" />
                  Link Parent
                </Button>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-4">
                  {student.parents.map((parent) => (
                    <div key={parent.id} className="p-4 rounded-lg border bg-muted/50">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarFallback>{parent.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium">{parent.name}</p>
                            <Badge variant="outline" className="mt-1">{parent.relation}</Badge>
                          </div>
                        </div>
                        <Link to={`/dashboard/parents/${parent.id}`}>
                          <Button variant="ghost" size="sm">View</Button>
                        </Link>
                      </div>
                      <div className="mt-3 space-y-1 text-sm text-muted-foreground">
                        <p className="flex items-center gap-2"><Phone className="w-3 h-3" />{parent.phone}</p>
                        <p className="flex items-center gap-2"><Mail className="w-3 h-3" />{parent.email}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="health" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Heart className="w-5 h-5" />
                    Medical Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm text-muted-foreground">Blood Type</label>
                    <Input value={student.bloodType} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Allergies</label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {student.allergies.map((allergy) => (
                        <Badge key={allergy} variant="destructive">{allergy}</Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Medical Conditions</label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {student.medicalConditions.map((condition) => (
                        <Badge key={condition} variant="secondary">{condition}</Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Attendance Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center p-4 rounded-lg bg-success/10">
                      <p className="text-2xl font-bold text-success">{student.attendance.present}</p>
                      <p className="text-sm text-muted-foreground">Days Present</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-destructive/10">
                      <p className="text-2xl font-bold text-destructive">{student.attendance.absent}</p>
                      <p className="text-sm text-muted-foreground">Days Absent</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-warning/10">
                      <p className="text-2xl font-bold text-warning">{student.attendance.late}</p>
                      <p className="text-sm text-muted-foreground">Late Arrivals</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-primary/10">
                      <p className="text-2xl font-bold text-primary">{student.attendance.percentage}%</p>
                      <p className="text-sm text-muted-foreground">Attendance Rate</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="fees" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Fee Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-4 gap-4">
                  <div className="text-center p-4 rounded-lg bg-muted">
                    <p className="text-2xl font-bold">R{student.fees.total.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Total Fees</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-success/10">
                    <p className="text-2xl font-bold text-success">R{student.fees.paid.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Amount Paid</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-destructive/10">
                    <p className="text-2xl font-bold text-destructive">R{student.fees.balance.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Balance</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10">
                    <Badge variant={student.fees.status === "Paid" ? "default" : "destructive"} className="text-lg py-1 px-4">
                      {student.fees.status}
                    </Badge>
                    <p className="text-sm text-muted-foreground mt-2">Status</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default StudentProfile;
