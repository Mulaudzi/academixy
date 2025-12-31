import { useState } from "react";
import { useParams, Link } from "react-router-dom";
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
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";

const mockParent = {
  id: "PAR001",
  firstName: "Sipho",
  lastName: "Molefe",
  email: "sipho.molefe@email.com",
  phone: "+27 82 111 2222",
  alternatePhone: "+27 82 999 8888",
  address: "45 Oak Avenue, Sandton, Johannesburg, 2196",
  occupation: "Software Engineer",
  employer: "Tech Solutions Ltd",
  workPhone: "+27 11 555 6666",
  nationalId: "7805155012089",
  status: "Active",
  photo: "",
  isEmergencyContact: true,
  canPickup: true,
  hasPaidFees: true,
  linkedStudents: [
    {
      id: "STU001",
      name: "Thabo Molefe",
      relation: "Father",
      grade: "Grade 10",
      class: "10A",
      photo: "",
    },
    {
      id: "STU002",
      name: "Naledi Molefe",
      relation: "Father",
      grade: "Grade 8",
      class: "8B",
      photo: "",
    },
  ],
  consentForms: [
    { name: "Photo Release", signed: true, date: "2024-01-15" },
    { name: "Field Trip Permission", signed: true, date: "2024-02-20" },
    { name: "Medical Authorization", signed: true, date: "2024-01-15" },
  ],
  feesSummary: {
    totalDue: 90000,
    totalPaid: 90000,
    balance: 0,
  },
  communicationPreferences: {
    email: true,
    sms: true,
    whatsapp: true,
    appNotifications: true,
  },
  notes: "Very involved parent. Attends all parent-teacher meetings. Member of School Governing Body.",
};

const ParentProfile = () => {
  const { id } = useParams();
  const [isEditing, setIsEditing] = useState(false);
  const [parent, setParent] = useState(mockParent);

  const handleSave = () => {
    setIsEditing(false);
    toast.success("Parent profile updated successfully");
  };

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
              <p className="text-muted-foreground">ID: {parent.id}</p>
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
                  <AvatarImage src={parent.photo} />
                  <AvatarFallback className="text-3xl bg-primary/10 text-primary">
                    {parent.firstName[0]}{parent.lastName[0]}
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
                    {parent.firstName} {parent.lastName}
                  </h2>
                  <p className="text-muted-foreground">{parent.occupation} at {parent.employer}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={parent.status === "Active" ? "default" : "secondary"}>
                    {parent.status}
                  </Badge>
                  {parent.isEmergencyContact && (
                    <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">
                      Emergency Contact
                    </Badge>
                  )}
                  {parent.canPickup && (
                    <Badge variant="outline" className="bg-success/10 text-success border-success/20">
                      Authorized Pickup
                    </Badge>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="w-4 h-4" />
                    {parent.email}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="w-4 h-4" />
                    {parent.phone}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="w-4 h-4" />
                    {parent.address.split(',')[0]}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-primary/10">
                  <p className="text-2xl font-bold text-primary">{parent.linkedStudents.length}</p>
                  <p className="text-xs text-muted-foreground">Students</p>
                </div>
                <div className="p-4 rounded-lg bg-success/10">
                  <p className="text-2xl font-bold text-success">R0</p>
                  <p className="text-xs text-muted-foreground">Balance</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className="grid grid-cols-4 w-full max-w-xl">
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="students">Students</TabsTrigger>
            <TabsTrigger value="fees">Fees</TabsTrigger>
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
                      <Input value={parent.firstName} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Last Name</label>
                      <Input value={parent.lastName} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">National ID</label>
                    <Input value={parent.nationalId} disabled={!isEditing} />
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
                    <Input value={parent.email} disabled={!isEditing} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Phone</label>
                      <Input value={parent.phone} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Alternate Phone</label>
                      <Input value={parent.alternatePhone} disabled={!isEditing} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground">Address</label>
                    <Input value={parent.address} disabled={!isEditing} />
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Briefcase className="w-5 h-5" />
                    Work Information
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="text-sm text-muted-foreground">Occupation</label>
                      <Input value={parent.occupation} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Employer</label>
                      <Input value={parent.employer} disabled={!isEditing} />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">Work Phone</label>
                      <Input value={parent.workPhone} disabled={!isEditing} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="students" className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Linked Students
                </CardTitle>
                <Button size="sm">
                  <Plus className="w-4 h-4 mr-2" />
                  Link Student
                </Button>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-4">
                  {parent.linkedStudents.map((student) => (
                    <div key={student.id} className="p-4 rounded-lg border bg-muted/50">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <Avatar className="w-12 h-12">
                            <AvatarImage src={student.photo} />
                            <AvatarFallback>{student.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium">{student.name}</p>
                            <p className="text-sm text-muted-foreground">{student.grade} • {student.class}</p>
                            <Badge variant="outline" className="mt-1">{student.relation}</Badge>
                          </div>
                        </div>
                        <Link to={`/dashboard/students/${student.id}`}>
                          <Button variant="ghost" size="sm">View</Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="fees" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <CreditCard className="w-5 h-5" />
                  Fees Summary (All Students)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="text-center p-4 rounded-lg bg-muted">
                    <p className="text-2xl font-bold">R{parent.feesSummary.totalDue.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Total Fees Due</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-success/10">
                    <p className="text-2xl font-bold text-success">R{parent.feesSummary.totalPaid.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Total Paid</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10">
                    <p className="text-2xl font-bold text-primary">R{parent.feesSummary.balance.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">Outstanding Balance</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="documents" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Consent Forms
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {parent.consentForms.map((form) => (
                    <div key={form.name} className="flex items-center justify-between p-3 rounded-lg border">
                      <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${form.signed ? 'bg-success' : 'bg-warning'}`} />
                        <div>
                          <p className="font-medium">{form.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {form.signed ? `Signed on ${new Date(form.date).toLocaleDateString()}` : 'Pending signature'}
                          </p>
                        </div>
                      </div>
                      <Badge variant={form.signed ? "default" : "secondary"}>
                        {form.signed ? "Signed" : "Pending"}
                      </Badge>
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

export default ParentProfile;
