import { useState } from "react";
import { useParams, Link } from "react-router-dom";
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
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";

const mockTeacher = {
  id: "TCH001",
  firstName: "Dr. Sarah",
  lastName: "van der Merwe",
  dateOfBirth: "1985-03-20",
  gender: "Female",
  email: "sarah.vandermerwe@academixy.com",
  phone: "+27 82 456 7890",
  address: "123 Education Lane, Rosebank, Johannesburg, 2196",
  hireDate: "2018-01-15",
  employeeId: "EMP2018001",
  nationalId: "8503200567089",
  department: "Science",
  designation: "Senior Teacher",
  status: "Active",
  photo: "",
  qualifications: [
    { degree: "PhD in Chemistry", institution: "University of Cape Town", year: "2012" },
    { degree: "M.Ed in Science Education", institution: "UNISA", year: "2008" },
    { degree: "B.Sc Hons Chemistry", institution: "Wits University", year: "2006" },
  ],
  certifications: ["SACE Registered", "Cambridge Assessment Certified", "First Aid Level 2"],
  subjects: ["Chemistry", "Physical Science", "Mathematics"],
  classes: ["Grade 10A", "Grade 11B", "Grade 12A"],
  yearsExperience: 12,
  salary: {
    basic: 45000,
    allowances: 8000,
    deductions: 12000,
    net: 41000,
  },
  performanceReviews: [
    { year: "2024", rating: 4.8, reviewer: "Principal M. Naidoo", comments: "Exceptional educator" },
    { year: "2023", rating: 4.6, reviewer: "Principal M. Naidoo", comments: "Outstanding performance" },
  ],
  attendance: { present: 180, absent: 5, late: 3, percentage: 95.7 },
  notes: "Department head for Science. Leads the Science Olympiad team. Published research on innovative teaching methods.",
};

const TeacherProfile = () => {
  const { id } = useParams();
  const [isEditing, setIsEditing] = useState(false);
  const [teacher, setTeacher] = useState(mockTeacher);

  const handleSave = () => {
    setIsEditing(false);
    toast.success("Teacher profile updated successfully");
  };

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
              <p className="text-muted-foreground">ID: {teacher.employeeId}</p>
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
                  <AvatarImage src={teacher.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {teacher.firstName[0]}{teacher.lastName[0]}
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
                    {teacher.firstName} {teacher.lastName}
                  </h2>
                  <p className="text-muted-foreground">{teacher.designation} • {teacher.department}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={teacher.status === "Active" ? "default" : "secondary"}>
                    {teacher.status}
                  </Badge>
                  <Badge variant="outline">{teacher.employeeId}</Badge>
                  <Badge variant="outline" className="bg-accent/10 text-accent border-accent/20">
                    {teacher.yearsExperience} Years Experience
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {teacher.email}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {teacher.phone}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    Joined: {new Date(teacher.hireDate).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-primary/10">
                  <p className="text-2xl font-bold text-primary">{teacher.attendance.percentage}%</p>
                  <p className="text-xs text-muted-foreground">Attendance</p>
                </div>
                <div className="p-4 rounded-lg bg-accent/10">
                  <div className="flex items-center justify-center gap-1">
                    <Star className="w-5 h-5 text-accent fill-accent" />
                    <p className="text-2xl font-bold text-accent">4.8</p>
                  </div>
                  <p className="text-xs text-muted-foreground">Rating</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-5 w-full max-w-2xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="qualifications">Qualifications</TabsTrigger>
            <TabsTrigger value="classes">Classes</TabsTrigger>
            <TabsTrigger value="salary">Salary</TabsTrigger>
            <TabsTrigger value="performance">Performance</TabsTrigger>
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
                      <Input value={teacher.firstName} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Last Name</label>
                      <Input value={teacher.lastName} disabled={!isEditing} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Date of Birth</label>
                      <Input type="date" value={teacher.dateOfBirth} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Gender</label>
                      <Input value={teacher.gender} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">National ID</label>
                    <Input value={teacher.nationalId} disabled={!isEditing} />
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
                    <Input value={teacher.email} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Phone</label>
                    <Input value={teacher.phone} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input value={teacher.address} disabled={!isEditing} />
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
                      <Input value={teacher.department} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Designation</label>
                      <Input value={teacher.designation} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Hire Date</label>
                      <Input type="date" value={teacher.hireDate} disabled={!isEditing} />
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
                    {teacher.qualifications.map((qual, index) => (
                      <div key={index} className="p-4 rounded-lg border bg-muted/50">
                        <p className="font-medium">{qual.degree}</p>
                        <p className="text-sm text-muted-foreground">{qual.institution}</p>
                        <Badge variant="outline" className="mt-2">{qual.year}</Badge>
                      </div>
                    ))}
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
                    {teacher.certifications.map((cert) => (
                      <Badge key={cert} variant="secondary" className="py-2 px-3">
                        {cert}
                      </Badge>
                    ))}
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
                    {teacher.subjects.map((subject) => (
                      <Badge key={subject} className="py-2 px-4 text-sm">
                        {subject}
                      </Badge>
                    ))}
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
                  {teacher.classes.map((cls) => (
                    <div key={cls} className="p-4 rounded-lg border bg-muted/50 text-center">
                      <BookOpen className="w-8 h-8 mx-auto mb-2 text-primary" />
                      <p className="font-medium">{cls}</p>
                      <p className="text-sm text-muted-foreground">35 Students</p>
                    </div>
                  ))}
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
                  {teacher.performanceReviews.map((review) => (
                    <div key={review.year} className="p-4 rounded-lg border">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Badge>{review.year}</Badge>
                          <span className="text-sm text-muted-foreground">Reviewed by {review.reviewer}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Star className="w-5 h-5 text-accent fill-accent" />
                          <span className="font-bold text-lg">{review.rating}</span>
                          <span className="text-muted-foreground">/ 5</span>
                        </div>
                      </div>
                      <Progress value={review.rating * 20} className="h-2 mb-2" />
                      <p className="text-sm text-muted-foreground italic">"{review.comments}"</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default TeacherProfile;
