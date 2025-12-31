import { useState } from "react";
import { useParams, Link } from "react-router-dom";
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

const mockStaff = {
  id: "STF001",
  firstName: "John",
  lastName: "Dlamini",
  dateOfBirth: "1980-07-12",
  gender: "Male",
  email: "john.dlamini@academixy.com",
  phone: "+27 83 555 1234",
  address: "78 Admin Street, Braamfontein, Johannesburg, 2001",
  hireDate: "2015-03-01",
  employeeId: "EMP2015003",
  nationalId: "8007125012089",
  department: "Administration",
  role: "Finance Officer",
  reportingTo: "Principal M. Naidoo",
  status: "Active",
  photo: "",
  qualifications: [
    { degree: "B.Com Accounting", institution: "University of Johannesburg", year: "2005" },
    { degree: "Certificate in School Administration", institution: "UNISA", year: "2010" },
  ],
  certifications: ["SAP Certified", "Pastel Payroll Certified"],
  responsibilities: [
    "Manage school finances",
    "Process fee payments",
    "Generate financial reports",
    "Manage payroll",
    "Audit compliance",
  ],
  salary: {
    basic: 35000,
    allowances: 5000,
    deductions: 9000,
    net: 31000,
  },
  performanceReviews: [
    { year: "2024", rating: 4.5, reviewer: "Principal M. Naidoo", comments: "Excellent financial management" },
    { year: "2023", rating: 4.3, reviewer: "Principal M. Naidoo", comments: "Very reliable staff member" },
  ],
  attendance: { present: 220, absent: 8, late: 2, percentage: 95.7 },
  leaveBalance: { annual: 15, sick: 10, used: 8 },
  notes: "Key member of the finance team. Handles all budgeting and financial planning.",
};

const StaffProfile = () => {
  const { id } = useParams();
  const [isEditing, setIsEditing] = useState(false);
  const [staff, setStaff] = useState(mockStaff);

  const handleSave = () => {
    setIsEditing(false);
    toast.success("Staff profile updated successfully");
  };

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
              <p className="text-muted-foreground">ID: {staff.employeeId}</p>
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
                  <AvatarImage src={staff.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {staff.firstName[0]}{staff.lastName[0]}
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
                    {staff.firstName} {staff.lastName}
                  </h2>
                  <p className="text-muted-foreground">{staff.role} • {staff.department}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={staff.status === "Active" ? "default" : "secondary"}>
                    {staff.status}
                  </Badge>
                  <Badge variant="outline">{staff.employeeId}</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {staff.email}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {staff.phone}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    Joined: {new Date(staff.hireDate).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-primary/10">
                  <p className="text-2xl font-bold text-primary">{staff.attendance.percentage}%</p>
                  <p className="text-xs text-muted-foreground">Attendance</p>
                </div>
                <div className="p-4 rounded-lg bg-accent/10">
                  <div className="flex items-center justify-center gap-1">
                    <Star className="w-5 h-5 text-accent fill-accent" />
                    <p className="text-2xl font-bold text-accent">4.5</p>
                  </div>
                  <p className="text-xs text-muted-foreground">Rating</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-4 w-full max-w-xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="role">Role</TabsTrigger>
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
                      <Input value={staff.firstName} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Last Name</label>
                      <Input value={staff.lastName} disabled={!isEditing} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Date of Birth</label>
                      <Input type="date" value={staff.dateOfBirth} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Gender</label>
                      <Input value={staff.gender} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">National ID</label>
                    <Input value={staff.nationalId} disabled={!isEditing} />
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
                    <Input value={staff.email} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Phone</label>
                    <Input value={staff.phone} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input value={staff.address} disabled={!isEditing} />
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Qualifications & Certifications
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <h4 className="font-medium text-sm text-muted-foreground">Qualifications</h4>
                      {staff.qualifications.map((qual, index) => (
                        <div key={index} className="p-3 rounded-lg border bg-muted/50">
                          <p className="font-medium text-sm">{qual.degree}</p>
                          <p className="text-xs text-muted-foreground">{qual.institution} • {qual.year}</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3">
                      <h4 className="font-medium text-sm text-muted-foreground">Certifications</h4>
                      <div className="flex flex-wrap gap-2">
                        {staff.certifications.map((cert) => (
                          <Badge key={cert} variant="secondary">{cert}</Badge>
                        ))}
                      </div>
                    </div>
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
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Department</label>
                      <Input value={staff.department} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Role</label>
                      <Input value={staff.role} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Reporting To</label>
                    <Input value={staff.reportingTo} disabled={!isEditing} />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Hire Date</label>
                    <Input type="date" value={staff.hireDate} disabled={!isEditing} />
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
                    {staff.responsibilities.map((resp, index) => (
                      <li key={index} className="flex items-center gap-2 text-sm">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        {resp}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg">Leave Balance</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid md:grid-cols-3 gap-4">
                    <div className="text-center p-4 rounded-lg bg-primary/10">
                      <p className="text-2xl font-bold text-primary">{staff.leaveBalance.annual}</p>
                      <p className="text-sm text-muted-foreground">Annual Leave Days</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-accent/10">
                      <p className="text-2xl font-bold text-accent">{staff.leaveBalance.sick}</p>
                      <p className="text-sm text-muted-foreground">Sick Leave Days</p>
                    </div>
                    <div className="text-center p-4 rounded-lg bg-warning/10">
                      <p className="text-2xl font-bold text-warning">{staff.leaveBalance.used}</p>
                      <p className="text-sm text-muted-foreground">Days Used</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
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
                  {staff.performanceReviews.map((review) => (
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

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Attendance Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-4 gap-4">
                  <div className="text-center p-4 rounded-lg bg-success/10">
                    <p className="text-2xl font-bold text-success">{staff.attendance.present}</p>
                    <p className="text-sm text-muted-foreground">Days Present</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-destructive/10">
                    <p className="text-2xl font-bold text-destructive">{staff.attendance.absent}</p>
                    <p className="text-sm text-muted-foreground">Days Absent</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-warning/10">
                    <p className="text-2xl font-bold text-warning">{staff.attendance.late}</p>
                    <p className="text-sm text-muted-foreground">Late Arrivals</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10">
                    <p className="text-2xl font-bold text-primary">{staff.attendance.percentage}%</p>
                    <p className="text-sm text-muted-foreground">Attendance Rate</p>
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

export default StaffProfile;
