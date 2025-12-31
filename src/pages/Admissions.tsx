import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Filter,
  Eye,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  Upload,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  GraduationCap,
  Heart,
  Shield,
  MoreVertical,
  Download,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

interface Admission {
  id: string;
  applicationNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  grade: string;
  previousSchool: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  address: string;
  status: "pending" | "reviewing" | "approved" | "rejected" | "waitlisted" | "enrolled";
  appliedDate: string;
  documents: { name: string; uploaded: boolean }[];
  notes: string;
}

const mockAdmissions: Admission[] = [
  {
    id: "1",
    applicationNumber: "APP-2024-001",
    firstName: "Emma",
    lastName: "Williams",
    email: "emma.w@email.com",
    phone: "+27 82 111 2222",
    dateOfBirth: "2010-05-15",
    gender: "Female",
    grade: "Grade 8",
    previousSchool: "Greenwood Primary",
    parentName: "John Williams",
    parentPhone: "+27 82 333 4444",
    parentEmail: "john.w@email.com",
    address: "123 Oak Street, Cape Town",
    status: "pending",
    appliedDate: "2024-01-15",
    documents: [
      { name: "Birth Certificate", uploaded: true },
      { name: "Previous Report", uploaded: true },
      { name: "ID Copy", uploaded: false },
      { name: "Medical Records", uploaded: false },
    ],
    notes: "",
  },
  {
    id: "2",
    applicationNumber: "APP-2024-002",
    firstName: "Sipho",
    lastName: "Ndlovu",
    email: "sipho.n@email.com",
    phone: "+27 83 222 3333",
    dateOfBirth: "2009-08-22",
    gender: "Male",
    grade: "Grade 9",
    previousSchool: "Sunrise High",
    parentName: "Grace Ndlovu",
    parentPhone: "+27 83 555 6666",
    parentEmail: "grace.n@email.com",
    address: "456 Main Road, Johannesburg",
    status: "reviewing",
    appliedDate: "2024-01-18",
    documents: [
      { name: "Birth Certificate", uploaded: true },
      { name: "Previous Report", uploaded: true },
      { name: "ID Copy", uploaded: true },
      { name: "Medical Records", uploaded: true },
    ],
    notes: "Strong academic record",
  },
  {
    id: "3",
    applicationNumber: "APP-2024-003",
    firstName: "Lerato",
    lastName: "Moloi",
    email: "lerato.m@email.com",
    phone: "+27 84 333 4444",
    dateOfBirth: "2011-02-10",
    gender: "Female",
    grade: "Grade 7",
    previousSchool: "Valley Primary",
    parentName: "Thabo Moloi",
    parentPhone: "+27 84 777 8888",
    parentEmail: "thabo.m@email.com",
    address: "789 Church Street, Pretoria",
    status: "approved",
    appliedDate: "2024-01-10",
    documents: [
      { name: "Birth Certificate", uploaded: true },
      { name: "Previous Report", uploaded: true },
      { name: "ID Copy", uploaded: true },
      { name: "Medical Records", uploaded: true },
    ],
    notes: "Approved - awaiting enrollment",
  },
];

const Admissions = () => {
  const [admissions, setAdmissions] = useState<Admission[]>(mockAdmissions);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [selectedAdmission, setSelectedAdmission] = useState<Admission | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);

  const [newApplication, setNewApplication] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    dateOfBirth: "",
    gender: "",
    grade: "",
    previousSchool: "",
    parentName: "",
    parentPhone: "",
    parentEmail: "",
    address: "",
    medicalConditions: "",
    allergies: "",
    emergencyContact: "",
    emergencyPhone: "",
  });

  const filteredAdmissions = admissions.filter((app) => {
    const matchesSearch =
      `${app.firstName} ${app.lastName}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.applicationNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || app.status === statusFilter;
    const matchesGrade = gradeFilter === "all" || app.grade === gradeFilter;
    return matchesSearch && matchesStatus && matchesGrade;
  });

  const stats = {
    total: admissions.length,
    pending: admissions.filter((a) => a.status === "pending").length,
    reviewing: admissions.filter((a) => a.status === "reviewing").length,
    approved: admissions.filter((a) => a.status === "approved").length,
    rejected: admissions.filter((a) => a.status === "rejected").length,
  };

  const getStatusBadge = (status: Admission["status"]) => {
    const styles: Record<string, string> = {
      pending: "bg-muted text-muted-foreground",
      reviewing: "bg-primary/10 text-primary",
      approved: "bg-success/10 text-success",
      rejected: "bg-destructive/10 text-destructive",
      waitlisted: "bg-warning/10 text-warning",
      enrolled: "bg-accent/10 text-accent",
    };
    return <Badge className={styles[status]}>{status}</Badge>;
  };

  const handleStatusChange = (id: string, newStatus: Admission["status"]) => {
    setAdmissions(admissions.map((a) => (a.id === id ? { ...a, status: newStatus } : a)));
    toast.success(`Application ${newStatus}`);
  };

  const handleSubmitApplication = () => {
    const app: Admission = {
      id: String(admissions.length + 1),
      applicationNumber: `APP-2024-${String(admissions.length + 1).padStart(3, "0")}`,
      ...newApplication,
      status: "pending",
      appliedDate: new Date().toISOString().split("T")[0],
      documents: [
        { name: "Birth Certificate", uploaded: false },
        { name: "Previous Report", uploaded: false },
        { name: "ID Copy", uploaded: false },
        { name: "Medical Records", uploaded: false },
      ],
      notes: "",
    };
    setAdmissions([...admissions, app]);
    setIsNewOpen(false);
    setWizardStep(0);
    setNewApplication({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      dateOfBirth: "",
      gender: "",
      grade: "",
      previousSchool: "",
      parentName: "",
      parentPhone: "",
      parentEmail: "",
      address: "",
      medicalConditions: "",
      allergies: "",
      emergencyContact: "",
      emergencyPhone: "",
    });
    toast.success("Application submitted successfully");
  };

  const wizardSteps = [
    { title: "Student Info", icon: <User className="w-4 h-4" /> },
    { title: "Contact", icon: <Phone className="w-4 h-4" /> },
    { title: "Guardian", icon: <Shield className="w-4 h-4" /> },
    { title: "Health", icon: <Heart className="w-4 h-4" /> },
    { title: "Documents", icon: <FileText className="w-4 h-4" /> },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Admissions</h1>
            <p className="text-muted-foreground mt-1">Manage student applications and enrollments</p>
          </div>
          <Dialog open={isNewOpen} onOpenChange={setIsNewOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                New Application
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">New Admission Application</DialogTitle>
              </DialogHeader>

              {/* Wizard Progress */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    Step {wizardStep + 1} of {wizardSteps.length}
                  </span>
                  <span className="text-sm font-medium">
                    {Math.round(((wizardStep + 1) / wizardSteps.length) * 100)}%
                  </span>
                </div>
                <Progress value={((wizardStep + 1) / wizardSteps.length) * 100} className="h-2" />
                <div className="flex justify-between">
                  {wizardSteps.map((step, index) => (
                    <button
                      key={index}
                      onClick={() => setWizardStep(index)}
                      className={`flex flex-col items-center gap-1 px-2 transition-all ${
                        index <= wizardStep ? "text-primary" : "text-muted-foreground"
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          index === wizardStep
                            ? "bg-primary text-primary-foreground"
                            : index < wizardStep
                            ? "bg-success text-success-foreground"
                            : "bg-muted"
                        }`}
                      >
                        {index < wizardStep ? <CheckCircle className="w-4 h-4" /> : step.icon}
                      </div>
                      <span className="text-xs hidden sm:block">{step.title}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step Content */}
              <div className="py-4">
                {wizardStep === 0 && (
                  <div className="space-y-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <User className="w-5 h-5" /> Student Information
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>First Name *</Label>
                        <Input
                          value={newApplication.firstName}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, firstName: e.target.value })
                          }
                          placeholder="First name"
                        />
                      </div>
                      <div>
                        <Label>Last Name *</Label>
                        <Input
                          value={newApplication.lastName}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, lastName: e.target.value })
                          }
                          placeholder="Last name"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Date of Birth *</Label>
                        <Input
                          type="date"
                          value={newApplication.dateOfBirth}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, dateOfBirth: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label>Gender *</Label>
                        <Select
                          value={newApplication.gender}
                          onValueChange={(value) =>
                            setNewApplication({ ...newApplication, gender: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select gender" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Applying for Grade *</Label>
                        <Select
                          value={newApplication.grade}
                          onValueChange={(value) =>
                            setNewApplication({ ...newApplication, grade: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select grade" />
                          </SelectTrigger>
                          <SelectContent>
                            {["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map(
                              (grade) => (
                                <SelectItem key={grade} value={grade}>
                                  {grade}
                                </SelectItem>
                              )
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Previous School</Label>
                        <Input
                          value={newApplication.previousSchool}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, previousSchool: e.target.value })
                          }
                          placeholder="Previous school name"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {wizardStep === 1 && (
                  <div className="space-y-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Phone className="w-5 h-5" /> Contact Information
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Email</Label>
                        <Input
                          type="email"
                          value={newApplication.email}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, email: e.target.value })
                          }
                          placeholder="student@email.com"
                        />
                      </div>
                      <div>
                        <Label>Phone</Label>
                        <Input
                          value={newApplication.phone}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, phone: e.target.value })
                          }
                          placeholder="+27 XX XXX XXXX"
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Physical Address *</Label>
                      <Textarea
                        value={newApplication.address}
                        onChange={(e) =>
                          setNewApplication({ ...newApplication, address: e.target.value })
                        }
                        placeholder="Full residential address"
                        rows={3}
                      />
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="space-y-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Shield className="w-5 h-5" /> Parent/Guardian Information
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Parent/Guardian Name *</Label>
                        <Input
                          value={newApplication.parentName}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, parentName: e.target.value })
                          }
                          placeholder="Full name"
                        />
                      </div>
                      <div>
                        <Label>Relationship</Label>
                        <Select>
                          <SelectTrigger>
                            <SelectValue placeholder="Select relationship" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Mother">Mother</SelectItem>
                            <SelectItem value="Father">Father</SelectItem>
                            <SelectItem value="Guardian">Guardian</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Parent Email *</Label>
                        <Input
                          type="email"
                          value={newApplication.parentEmail}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, parentEmail: e.target.value })
                          }
                          placeholder="parent@email.com"
                        />
                      </div>
                      <div>
                        <Label>Parent Phone *</Label>
                        <Input
                          value={newApplication.parentPhone}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, parentPhone: e.target.value })
                          }
                          placeholder="+27 XX XXX XXXX"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Emergency Contact Name</Label>
                        <Input
                          value={newApplication.emergencyContact}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, emergencyContact: e.target.value })
                          }
                          placeholder="Emergency contact name"
                        />
                      </div>
                      <div>
                        <Label>Emergency Phone</Label>
                        <Input
                          value={newApplication.emergencyPhone}
                          onChange={(e) =>
                            setNewApplication({ ...newApplication, emergencyPhone: e.target.value })
                          }
                          placeholder="+27 XX XXX XXXX"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="space-y-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Heart className="w-5 h-5" /> Health Information
                    </h3>
                    <div>
                      <Label>Medical Conditions</Label>
                      <Textarea
                        value={newApplication.medicalConditions}
                        onChange={(e) =>
                          setNewApplication({ ...newApplication, medicalConditions: e.target.value })
                        }
                        placeholder="List any medical conditions..."
                        rows={3}
                      />
                    </div>
                    <div>
                      <Label>Allergies</Label>
                      <Textarea
                        value={newApplication.allergies}
                        onChange={(e) =>
                          setNewApplication({ ...newApplication, allergies: e.target.value })
                        }
                        placeholder="List any allergies..."
                        rows={3}
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="consent" />
                      <Label htmlFor="consent" className="text-sm">
                        I consent to share medical information with school health staff
                      </Label>
                    </div>
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <FileText className="w-5 h-5" /> Required Documents
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Upload the following documents to complete the application.
                    </p>
                    <div className="space-y-3">
                      {[
                        "Birth Certificate",
                        "ID/Passport Copy",
                        "Previous School Report",
                        "Transfer Letter",
                        "Medical Records",
                        "Proof of Address",
                      ].map((doc) => (
                        <div
                          key={doc}
                          className="flex items-center justify-between p-3 border rounded-lg"
                        >
                          <div className="flex items-center gap-3">
                            <FileText className="w-5 h-5 text-muted-foreground" />
                            <span>{doc}</span>
                          </div>
                          <Button variant="outline" size="sm">
                            <Upload className="w-4 h-4 mr-2" />
                            Upload
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center space-x-2 pt-4">
                      <Checkbox id="terms" />
                      <Label htmlFor="terms" className="text-sm">
                        I confirm all information provided is accurate and complete
                      </Label>
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation */}
              <div className="flex justify-between pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => setWizardStep(Math.max(0, wizardStep - 1))}
                  disabled={wizardStep === 0}
                >
                  Back
                </Button>
                <div className="flex gap-2">
                  {wizardStep < wizardSteps.length - 1 ? (
                    <Button variant="gold" onClick={() => setWizardStep(wizardStep + 1)}>
                      Next
                    </Button>
                  ) : (
                    <Button variant="gold" onClick={handleSubmitApplication}>
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Submit Application
                    </Button>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-xs text-muted-foreground">Total</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                  <Clock className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.pending}</p>
                  <p className="text-xs text-muted-foreground">Pending</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Eye className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.reviewing}</p>
                  <p className="text-xs text-muted-foreground">Reviewing</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <CheckCircle className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.approved}</p>
                  <p className="text-xs text-muted-foreground">Approved</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <XCircle className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.rejected}</p>
                  <p className="text-xs text-muted-foreground">Rejected</p>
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
                  placeholder="Search by name or application number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="reviewing">Reviewing</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="waitlisted">Waitlisted</SelectItem>
                </SelectContent>
              </Select>
              <Select value={gradeFilter} onValueChange={setGradeFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Grade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Grades</SelectItem>
                  {["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map(
                    (grade) => (
                      <SelectItem key={grade} value={grade}>
                        {grade}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
              <Button variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Export
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Application #</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead className="hidden md:table-cell">Grade</TableHead>
                  <TableHead className="hidden lg:table-cell">Parent</TableHead>
                  <TableHead className="hidden sm:table-cell">Applied</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAdmissions.map((app) => (
                  <TableRow key={app.id}>
                    <TableCell className="font-mono text-sm">{app.applicationNumber}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">
                          {app.firstName} {app.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground">{app.email}</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{app.grade}</TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div>
                        <p className="text-sm">{app.parentName}</p>
                        <p className="text-xs text-muted-foreground">{app.parentPhone}</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{app.appliedDate}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span className="text-sm">
                          {app.documents.filter((d) => d.uploaded).length}/{app.documents.length}
                        </span>
                        {app.documents.every((d) => d.uploaded) ? (
                          <CheckCircle className="w-4 h-4 text-success" />
                        ) : (
                          <Clock className="w-4 h-4 text-warning" />
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(app.status)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              setSelectedAdmission(app);
                              setIsViewOpen(true);
                            }}
                          >
                            <Eye className="w-4 h-4 mr-2" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Edit className="w-4 h-4 mr-2" />
                            Edit
                          </DropdownMenuItem>
                          {app.status === "pending" && (
                            <DropdownMenuItem
                              onClick={() => handleStatusChange(app.id, "reviewing")}
                            >
                              <Eye className="w-4 h-4 mr-2" />
                              Start Review
                            </DropdownMenuItem>
                          )}
                          {app.status === "reviewing" && (
                            <>
                              <DropdownMenuItem
                                onClick={() => handleStatusChange(app.id, "approved")}
                                className="text-success"
                              >
                                <CheckCircle className="w-4 h-4 mr-2" />
                                Approve
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleStatusChange(app.id, "rejected")}
                                className="text-destructive"
                              >
                                <XCircle className="w-4 h-4 mr-2" />
                                Reject
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuItem className="text-destructive">
                            <Trash2 className="w-4 h-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* View Dialog */}
        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Application Details</DialogTitle>
            </DialogHeader>
            {selectedAdmission && (
              <Tabs defaultValue="info">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="info">Student Info</TabsTrigger>
                  <TabsTrigger value="guardian">Guardian</TabsTrigger>
                  <TabsTrigger value="documents">Documents</TabsTrigger>
                </TabsList>
                <TabsContent value="info" className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Full Name</Label>
                      <p className="font-medium">
                        {selectedAdmission.firstName} {selectedAdmission.lastName}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Application #</Label>
                      <p className="font-mono">{selectedAdmission.applicationNumber}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Date of Birth</Label>
                      <p>{selectedAdmission.dateOfBirth}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Gender</Label>
                      <p>{selectedAdmission.gender}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Applying for</Label>
                      <p>{selectedAdmission.grade}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Previous School</Label>
                      <p>{selectedAdmission.previousSchool}</p>
                    </div>
                  </div>
                </TabsContent>
                <TabsContent value="guardian" className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Parent Name</Label>
                      <p className="font-medium">{selectedAdmission.parentName}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Phone</Label>
                      <p>{selectedAdmission.parentPhone}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Email</Label>
                      <p>{selectedAdmission.parentEmail}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Address</Label>
                      <p>{selectedAdmission.address}</p>
                    </div>
                  </div>
                </TabsContent>
                <TabsContent value="documents" className="space-y-4 mt-4">
                  <div className="space-y-2">
                    {selectedAdmission.documents.map((doc, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 border rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-muted-foreground" />
                          <span>{doc.name}</span>
                        </div>
                        {doc.uploaded ? (
                          <Badge className="bg-success/10 text-success">Uploaded</Badge>
                        ) : (
                          <Badge variant="outline">Pending</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Admissions;
