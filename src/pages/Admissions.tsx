import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import {
  Search,
  Plus,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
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
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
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
import { toast } from "sonner";
import api from "@/lib/api";

interface Admission {
  entity_code: string;
  application_number: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  gender: string;
  grade: string;
  previous_school: string;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  address: string;
  status: "pending" | "reviewing" | "approved" | "rejected" | "waitlisted" | "enrolled";
  applied_date: string;
  documents: { name: string; uploaded: boolean }[];
  notes: string;
}

interface AdmissionStats {
  total: number;
  pending: number;
  reviewing: number;
  approved: number;
  rejected: number;
}

const Admissions = () => {
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [stats, setStats] = useState<AdmissionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [selectedAdmission, setSelectedAdmission] = useState<Admission | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const [newApplication, setNewApplication] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    date_of_birth: "",
    gender: "",
    grade: "",
    previous_school: "",
    parent_name: "",
    parent_phone: "",
    parent_email: "",
    address: "",
    medical_conditions: "",
    allergies: "",
    emergency_contact: "",
    emergency_phone: "",
  });

  const [uploadedDocuments, setUploadedDocuments] = useState<{ name: string; file: File }[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await api.getAdmissions({ school_id: 1 });
      if (response.success) {
        const data = (response.data?.admissions as Admission[]) || [];
        setAdmissions(data);
        setStats({
          total: data.length,
          pending: data.filter((a) => a.status === "pending").length,
          reviewing: data.filter((a) => a.status === "reviewing").length,
          approved: data.filter((a) => a.status === "approved").length,
          rejected: data.filter((a) => a.status === "rejected").length,
        });
      }
    } catch (error) {
      console.error("Failed to fetch admissions:", error);
      toast.error("Failed to load admissions");
    } finally {
      setLoading(false);
    }
  };

  const filteredAdmissions = admissions.filter((app) => {
    const matchesSearch =
      `${app.first_name} ${app.last_name}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.application_number.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || app.status === statusFilter;
    const matchesGrade = gradeFilter === "all" || app.grade === gradeFilter;
    return matchesSearch && matchesStatus && matchesGrade;
  });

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

  const handleStatusChange = async (id: string, newStatus: Admission["status"]) => {
    try {
      const response = await api.updateAdmissionStatus(parseInt(id), newStatus);
      if (response.success) {
        setAdmissions(admissions.map((a) => (a.id === id ? { ...a, status: newStatus } : a)));
        toast.success(`Application ${newStatus}`);
      } else {
        toast.error(response.message || "Failed to update status");
      }
    } catch (error) {
      console.error("Failed to update status:", error);
      toast.error("Failed to update status");
    }
  };

  const handleSubmitApplication = async () => {
    setIsSaving(true);
    try {
      const response = await api.submitAdmission({
        ...newApplication,
        school_id: 1,
        status: "pending",
        applied_date: new Date().toISOString().split("T")[0],
      });

      if (response.success) {
        toast.success("Application submitted successfully");
        setIsNewOpen(false);
        setWizardStep(0);
        setUploadedDocuments([]);
        setNewApplication({
          first_name: "",
          last_name: "",
          email: "",
          phone: "",
          date_of_birth: "",
          gender: "",
          grade: "",
          previous_school: "",
          parent_name: "",
          parent_phone: "",
          parent_email: "",
          address: "",
          medical_conditions: "",
          allergies: "",
          emergency_contact: "",
          emergency_phone: "",
        });
        fetchData();
      } else {
        toast.error(response.message || "Failed to submit application");
      }
    } catch (error) {
      console.error("Failed to submit application:", error);
      toast.error("Failed to submit application");
    } finally {
      setIsSaving(false);
    }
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
                          value={newApplication.first_name}
                          onChange={(e) => setNewApplication({ ...newApplication, first_name: e.target.value })}
                          placeholder="First name"
                        />
                      </div>
                      <div>
                        <Label>Last Name *</Label>
                        <Input
                          value={newApplication.last_name}
                          onChange={(e) => setNewApplication({ ...newApplication, last_name: e.target.value })}
                          placeholder="Last name"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <Label>Date of Birth *</Label>
                          <HelpTooltip content="Student's date of birth for age verification and record keeping" />
                        </div>
                        <Input
                          type="date"
                          value={newApplication.date_of_birth}
                          onChange={(e) => setNewApplication({ ...newApplication, date_of_birth: e.target.value })}
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <Label>Gender *</Label>
                          <HelpTooltip content="Student's gender for statistical records" />
                        </div>
                        <Select
                          value={newApplication.gender}
                          onValueChange={(value) => setNewApplication({ ...newApplication, gender: value })}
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
                          onValueChange={(value) => setNewApplication({ ...newApplication, grade: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select grade" />
                          </SelectTrigger>
                          <SelectContent>
                            {["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map((grade) => (
                              <SelectItem key={grade} value={grade}>{grade}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Previous School</Label>
                        <Input
                          value={newApplication.previous_school}
                          onChange={(e) => setNewApplication({ ...newApplication, previous_school: e.target.value })}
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
                          onChange={(e) => setNewApplication({ ...newApplication, email: e.target.value })}
                          placeholder="student@email.com"
                        />
                      </div>
                      <div>
                        <Label>Phone</Label>
                        <Input
                          value={newApplication.phone}
                          onChange={(e) => setNewApplication({ ...newApplication, phone: e.target.value })}
                          placeholder="+27 XX XXX XXXX"
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Physical Address *</Label>
                      <Textarea
                        value={newApplication.address}
                        onChange={(e) => setNewApplication({ ...newApplication, address: e.target.value })}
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
                          value={newApplication.parent_name}
                          onChange={(e) => setNewApplication({ ...newApplication, parent_name: e.target.value })}
                          placeholder="Full name"
                        />
                      </div>
                      <div>
                        <Label>Parent Phone *</Label>
                        <Input
                          value={newApplication.parent_phone}
                          onChange={(e) => setNewApplication({ ...newApplication, parent_phone: e.target.value })}
                          placeholder="+27 XX XXX XXXX"
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Parent Email</Label>
                      <Input
                        type="email"
                        value={newApplication.parent_email}
                        onChange={(e) => setNewApplication({ ...newApplication, parent_email: e.target.value })}
                        placeholder="parent@email.com"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Emergency Contact</Label>
                        <Input
                          value={newApplication.emergency_contact}
                          onChange={(e) => setNewApplication({ ...newApplication, emergency_contact: e.target.value })}
                          placeholder="Contact name"
                        />
                      </div>
                      <div>
                        <Label>Emergency Phone</Label>
                        <Input
                          value={newApplication.emergency_phone}
                          onChange={(e) => setNewApplication({ ...newApplication, emergency_phone: e.target.value })}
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
                        value={newApplication.medical_conditions}
                        onChange={(e) => setNewApplication({ ...newApplication, medical_conditions: e.target.value })}
                        placeholder="List any medical conditions..."
                        rows={3}
                      />
                    </div>
                    <div>
                      <Label>Allergies</Label>
                      <Textarea
                        value={newApplication.allergies}
                        onChange={(e) => setNewApplication({ ...newApplication, allergies: e.target.value })}
                        placeholder="List any allergies..."
                        rows={3}
                      />
                    </div>
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold flex items-center gap-2">
                        <FileText className="w-5 h-5" /> Required Documents
                      </h3>
                      <HelpTooltip content="Please upload all required documents. You can use PDF, images, or Word documents" />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Upload all required documents before submission.
                    </p>
                    
                    {/* Document Upload Areas */}
                    <div className="space-y-3">
                      {["Birth Certificate", "Previous Report", "ID Copy", "Medical Records"].map((doc) => {
                        const uploaded = uploadedDocuments.find(d => d.name === doc);
                        return (
                          <div key={doc} className="p-4 border-2 border-dashed rounded-lg hover:border-primary transition-colors">
                            <label className="flex flex-col items-center justify-center cursor-pointer">
                              <div className="flex items-center justify-between w-full">
                                <div className="flex items-center gap-3">
                                  <FileText className="w-4 h-4 text-muted-foreground" />
                                  <div>
                                    <p className="font-medium text-sm">{doc}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {uploaded ? uploaded.file.name : "Click to upload or drag and drop"}
                                    </p>
                                  </div>
                                </div>
                                {uploaded && <CheckCircle className="w-5 h-5 text-success" />}
                              </div>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) => {
                                  if (e.target.files?.[0]) {
                                    const file = e.target.files[0];
                                    setUploadedDocuments(prev => {
                                      const filtered = prev.filter(d => d.name !== doc);
                                      return [...filtered, { name: doc, file }];
                                    });
                                    toast.success(`${doc} uploaded`);
                                  }
                                }}
                              />
                            </label>
                          </div>
                        );
                      })}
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
                  Previous
                </Button>
                {wizardStep < wizardSteps.length - 1 ? (
                  <Button onClick={() => setWizardStep(wizardStep + 1)}>Next</Button>
                ) : (
                  <Button variant="gold" onClick={handleSubmitApplication} disabled={isSaving}>
                    {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Submit Application
                  </Button>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="text-center">
                {loading ? <Skeleton className="h-8 w-12 mx-auto" /> : <p className="text-2xl font-bold">{stats?.total || 0}</p>}
                <p className="text-sm text-muted-foreground">Total</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-center">
                {loading ? <Skeleton className="h-8 w-12 mx-auto" /> : <p className="text-2xl font-bold text-muted-foreground">{stats?.pending || 0}</p>}
                <p className="text-sm text-muted-foreground">Pending</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-center">
                {loading ? <Skeleton className="h-8 w-12 mx-auto" /> : <p className="text-2xl font-bold text-primary">{stats?.reviewing || 0}</p>}
                <p className="text-sm text-muted-foreground">Reviewing</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-center">
                {loading ? <Skeleton className="h-8 w-12 mx-auto" /> : <p className="text-2xl font-bold text-success">{stats?.approved || 0}</p>}
                <p className="text-sm text-muted-foreground">Approved</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-center">
                {loading ? <Skeleton className="h-8 w-12 mx-auto" /> : <p className="text-2xl font-bold text-destructive">{stats?.rejected || 0}</p>}
                <p className="text-sm text-muted-foreground">Rejected</p>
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
                </SelectContent>
              </Select>
              <Select value={gradeFilter} onValueChange={setGradeFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Grade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Grades</SelectItem>
                  {["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map((grade) => (
                    <SelectItem key={grade} value={grade}>{grade}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-12 w-32" />
                    <Skeleton className="h-12 w-48" />
                    <Skeleton className="h-12 w-24" />
                    <Skeleton className="h-12 w-24" />
                    <Skeleton className="h-12 w-20" />
                  </div>
                ))}
              </div>
            ) : filteredAdmissions.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">
                <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No applications found</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Application #</TableHead>
                    <TableHead>Applicant</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Applied Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAdmissions.map((app) => (
                    <TableRow key={app.entity_code}>
                      <TableCell className="font-mono">{app.application_number}</TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{app.first_name} {app.last_name}</p>
                          <p className="text-sm text-muted-foreground">{app.email}</p>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="outline">{app.grade}</Badge></TableCell>
                      <TableCell>{new Date(app.applied_date).toLocaleDateString()}</TableCell>
                      <TableCell>{getStatusBadge(app.status)}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setSelectedAdmission(app); setIsViewOpen(true); }}>
                              <Eye className="w-4 h-4 mr-2" /> View
                            </DropdownMenuItem>
                            {app.status === "pending" && (
                              <DropdownMenuItem onClick={() => handleStatusChange(app.id, "reviewing")}>
                                <Clock className="w-4 h-4 mr-2" /> Start Review
                              </DropdownMenuItem>
                            )}
                            {app.status === "reviewing" && (
                              <>
                                <DropdownMenuItem onClick={() => handleStatusChange(app.id, "approved")}>
                                  <CheckCircle className="w-4 h-4 mr-2" /> Approve
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleStatusChange(app.id, "rejected")}>
                                  <XCircle className="w-4 h-4 mr-2" /> Reject
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* View Dialog */}
        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Application Details</DialogTitle>
            </DialogHeader>
            {selectedAdmission && (
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-xl font-semibold">{selectedAdmission.first_name} {selectedAdmission.last_name}</h3>
                    <p className="text-muted-foreground">{selectedAdmission.application_number}</p>
                  </div>
                  {getStatusBadge(selectedAdmission.status)}
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-muted-foreground" />
                    {selectedAdmission.email}
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-muted-foreground" />
                    {selectedAdmission.phone}
                  </div>
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-muted-foreground" />
                    {selectedAdmission.grade}
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    {new Date(selectedAdmission.date_of_birth).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-muted-foreground mt-1" />
                  <span className="text-sm">{selectedAdmission.address}</span>
                </div>
                <div className="border-t pt-4">
                  <h4 className="font-semibold mb-2">Parent/Guardian</h4>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <p>{selectedAdmission.parent_name}</p>
                    <p>{selectedAdmission.parent_phone}</p>
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Admissions;