import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  CreditCard,
  Phone,
  Briefcase,
  Shield,
  DollarSign,
  FileText,
  ChevronLeft,
  ChevronRight,
  Check,
  Upload,
  GraduationCap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

interface TeacherFormData {
  // Core Identity
  firstName: string;
  middleName: string;
  lastName: string;
  preferredName: string;
  gender: string;
  dateOfBirth: string;
  nationality: string;
  homeLanguage: string;

  // Identification
  identificationType: string;
  saIdNumber: string;
  passportNumber: string;
  passportCountry: string;
  taxNumber: string;

  // Contact
  email: string;
  primaryPhone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  physicalAddress: string;
  city: string;
  provinceState: string;
  postalCode: string;

  // Professional
  employeeNumber: string;
  staffType: string;
  employmentStartDate: string;
  employmentEndDate: string;
  qualificationLevel: string;
  qualificationsList: string;
  subjectsTeaching: string[];
  gradesTeaching: string[];

  // Compliance
  policeClearanceNumber: string;
  policeClearanceExpiry: string;
  saceRegistrationNumber: string;
  saceStatus: string;

  // HR & Payroll
  salaryType: string;
  baseSalary: number;
  bankName: string;
  accountNumber: string;
  branchCode: string;
  paymentMethod: string;

  // Workload
  timetableHours: number;
  maxClasses: number;
  leaveBalance: number;
  performanceNotes: string;

  // Documents
  cvUploaded: boolean;
  qualificationsUploaded: boolean;
  policeClearanceUploaded: boolean;
  saceUploaded: boolean;
  contractUploaded: boolean;

  // System
  notes: string;
  flaggedForReview: boolean;
}

const initialFormData: TeacherFormData = {
  firstName: "",
  middleName: "",
  lastName: "",
  preferredName: "",
  gender: "",
  dateOfBirth: "",
  nationality: "South African",
  homeLanguage: "",
  identificationType: "SA_ID",
  saIdNumber: "",
  passportNumber: "",
  passportCountry: "",
  taxNumber: "",
  email: "",
  primaryPhone: "",
  secondaryPhone: "",
  whatsappNumber: "",
  physicalAddress: "",
  city: "",
  provinceState: "",
  postalCode: "",
  employeeNumber: "",
  staffType: "Permanent",
  employmentStartDate: "",
  employmentEndDate: "",
  qualificationLevel: "",
  qualificationsList: "",
  subjectsTeaching: [],
  gradesTeaching: [],
  policeClearanceNumber: "",
  policeClearanceExpiry: "",
  saceRegistrationNumber: "",
  saceStatus: "",
  salaryType: "Monthly",
  baseSalary: 0,
  bankName: "",
  accountNumber: "",
  branchCode: "",
  paymentMethod: "Bank Transfer",
  timetableHours: 0,
  maxClasses: 0,
  leaveBalance: 0,
  performanceNotes: "",
  cvUploaded: false,
  qualificationsUploaded: false,
  policeClearanceUploaded: false,
  saceUploaded: false,
  contractUploaded: false,
  notes: "",
  flaggedForReview: false,
};

interface TeacherFormWizardProps {
  onSubmit: (data: TeacherFormData) => void;
  onCancel?: () => void;
  initialData?: Partial<TeacherFormData>;
  isEditing?: boolean;
}

const steps = [
  { id: "identity", title: "Identity", icon: User },
  { id: "identification", title: "ID & Tax", icon: CreditCard },
  { id: "contact", title: "Contact", icon: Phone },
  { id: "professional", title: "Professional", icon: GraduationCap },
  { id: "compliance", title: "Compliance", icon: Shield },
  { id: "payroll", title: "HR & Payroll", icon: DollarSign },
  { id: "workload", title: "Workload", icon: Briefcase },
  { id: "documents", title: "Documents", icon: FileText },
];

export function TeacherFormWizard({
  onSubmit,
  onCancel,
  initialData,
  isEditing = false,
}: TeacherFormWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<TeacherFormData>({
    ...initialFormData,
    ...initialData,
  });
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const updateField = (field: keyof TeacherFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleNext = () => {
    setCompletedSteps((prev) => new Set(prev).add(currentStep));
    if (isLastStep) {
      onSubmit(formData);
    } else {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (!isFirstStep) setCurrentStep((prev) => prev - 1);
  };

  const renderStepContent = () => {
    switch (steps[currentStep].id) {
      case "identity":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>First Name *</Label>
                <Input
                  value={formData.firstName}
                  onChange={(e) => updateField("firstName", e.target.value)}
                />
              </div>
              <div>
                <Label>Middle Name</Label>
                <Input
                  value={formData.middleName}
                  onChange={(e) => updateField("middleName", e.target.value)}
                />
              </div>
              <div>
                <Label>Last Name *</Label>
                <Input
                  value={formData.lastName}
                  onChange={(e) => updateField("lastName", e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Gender *</Label>
                <Select value={formData.gender} onValueChange={(v) => updateField("gender", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Date of Birth *</Label>
                <Input type="date" value={formData.dateOfBirth} onChange={(e) => updateField("dateOfBirth", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Nationality</Label>
                <Input value={formData.nationality} onChange={(e) => updateField("nationality", e.target.value)} />
              </div>
              <div>
                <Label>Home Language</Label>
                <Select value={formData.homeLanguage} onValueChange={(v) => updateField("homeLanguage", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="English">English</SelectItem>
                    <SelectItem value="Afrikaans">Afrikaans</SelectItem>
                    <SelectItem value="isiZulu">isiZulu</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        );

      case "identification":
        return (
          <div className="space-y-4">
            <div>
              <Label>ID Type *</Label>
              <Select value={formData.identificationType} onValueChange={(v) => updateField("identificationType", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SA_ID">SA ID</SelectItem>
                  <SelectItem value="Passport">Passport</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {formData.identificationType === "SA_ID" && (
              <div>
                <Label>SA ID Number *</Label>
                <Input value={formData.saIdNumber} onChange={(e) => updateField("saIdNumber", e.target.value)} maxLength={13} />
              </div>
            )}
            {formData.identificationType === "Passport" && (
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Passport Number *</Label><Input value={formData.passportNumber} onChange={(e) => updateField("passportNumber", e.target.value)} /></div>
                <div><Label>Country *</Label><Input value={formData.passportCountry} onChange={(e) => updateField("passportCountry", e.target.value)} /></div>
              </div>
            )}
            <div>
              <Label>Tax Number</Label>
              <Input value={formData.taxNumber} onChange={(e) => updateField("taxNumber", e.target.value)} placeholder="SARS tax number" />
            </div>
          </div>
        );

      case "contact":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Email *</Label><Input type="email" value={formData.email} onChange={(e) => updateField("email", e.target.value)} /></div>
              <div><Label>Primary Phone *</Label><Input value={formData.primaryPhone} onChange={(e) => updateField("primaryPhone", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Secondary Phone</Label><Input value={formData.secondaryPhone} onChange={(e) => updateField("secondaryPhone", e.target.value)} /></div>
              <div><Label>WhatsApp</Label><Input value={formData.whatsappNumber} onChange={(e) => updateField("whatsappNumber", e.target.value)} /></div>
            </div>
            <div><Label>Physical Address</Label><Textarea value={formData.physicalAddress} onChange={(e) => updateField("physicalAddress", e.target.value)} rows={2} /></div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>City</Label><Input value={formData.city} onChange={(e) => updateField("city", e.target.value)} /></div>
              <div><Label>Province</Label><Input value={formData.provinceState} onChange={(e) => updateField("provinceState", e.target.value)} /></div>
              <div><Label>Postal Code</Label><Input value={formData.postalCode} onChange={(e) => updateField("postalCode", e.target.value)} /></div>
            </div>
          </div>
        );

      case "professional":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Employee Number</Label><Input value={formData.employeeNumber} disabled={isEditing} placeholder="Auto-generated" /></div>
              <div>
                <Label>Staff Type *</Label>
                <Select value={formData.staffType} onValueChange={(v) => updateField("staffType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Permanent">Permanent</SelectItem>
                    <SelectItem value="Contract">Contract</SelectItem>
                    <SelectItem value="Substitute">Substitute</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Start Date *</Label><Input type="date" value={formData.employmentStartDate} onChange={(e) => updateField("employmentStartDate", e.target.value)} /></div>
              <div><Label>End Date</Label><Input type="date" value={formData.employmentEndDate} onChange={(e) => updateField("employmentEndDate", e.target.value)} /></div>
            </div>
            <div>
              <Label>Qualification Level</Label>
              <Select value={formData.qualificationLevel} onValueChange={(v) => updateField("qualificationLevel", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Diploma">Diploma</SelectItem>
                  <SelectItem value="Bachelors">Bachelor's Degree</SelectItem>
                  <SelectItem value="Honours">Honours</SelectItem>
                  <SelectItem value="Masters">Master's Degree</SelectItem>
                  <SelectItem value="PhD">PhD / Doctorate</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Qualifications List</Label><Textarea value={formData.qualificationsList} onChange={(e) => updateField("qualificationsList", e.target.value)} placeholder="List all qualifications..." rows={3} /></div>
          </div>
        );

      case "compliance":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Police Clearance Number</Label><Input value={formData.policeClearanceNumber} onChange={(e) => updateField("policeClearanceNumber", e.target.value)} /></div>
              <div><Label>Expiry Date</Label><Input type="date" value={formData.policeClearanceExpiry} onChange={(e) => updateField("policeClearanceExpiry", e.target.value)} /></div>
            </div>
            <div className="border rounded-lg p-4">
              <Label className="mb-2 block">Upload Police Clearance</Label>
              <Button variant="outline" size="sm"><Upload className="w-4 h-4 mr-2" />Choose File</Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>SACE Registration Number</Label><Input value={formData.saceRegistrationNumber} onChange={(e) => updateField("saceRegistrationNumber", e.target.value)} /></div>
              <div>
                <Label>SACE Status</Label>
                <Select value={formData.saceStatus} onValueChange={(v) => updateField("saceStatus", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Expired">Expired</SelectItem>
                    <SelectItem value="Not Applicable">Not Applicable</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        );

      case "payroll":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Salary Type</Label>
                <Select value={formData.salaryType} onValueChange={(v) => updateField("salaryType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Monthly">Monthly</SelectItem>
                    <SelectItem value="Hourly">Hourly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Base Salary (R)</Label><Input type="number" value={formData.baseSalary} onChange={(e) => updateField("baseSalary", Number(e.target.value))} /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Bank Name</Label><Input value={formData.bankName} onChange={(e) => updateField("bankName", e.target.value)} /></div>
              <div><Label>Account Number</Label><Input value={formData.accountNumber} onChange={(e) => updateField("accountNumber", e.target.value)} /></div>
              <div><Label>Branch Code</Label><Input value={formData.branchCode} onChange={(e) => updateField("branchCode", e.target.value)} /></div>
            </div>
            <div>
              <Label>Payment Method</Label>
              <Select value={formData.paymentMethod} onValueChange={(v) => updateField("paymentMethod", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                  <SelectItem value="Cash">Cash</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        );

      case "workload":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>Weekly Hours</Label><Input type="number" value={formData.timetableHours} onChange={(e) => updateField("timetableHours", Number(e.target.value))} /></div>
              <div><Label>Max Classes</Label><Input type="number" value={formData.maxClasses} onChange={(e) => updateField("maxClasses", Number(e.target.value))} /></div>
              <div><Label>Leave Balance (days)</Label><Input type="number" value={formData.leaveBalance} onChange={(e) => updateField("leaveBalance", Number(e.target.value))} /></div>
            </div>
            <div><Label>Performance Notes</Label><Textarea value={formData.performanceNotes} onChange={(e) => updateField("performanceNotes", e.target.value)} rows={4} /></div>
          </div>
        );

      case "documents":
        return (
          <div className="space-y-4">
            {[
              { key: "cvUploaded", label: "CV / Resume", required: true },
              { key: "qualificationsUploaded", label: "Qualifications", required: true },
              { key: "policeClearanceUploaded", label: "Police Clearance", required: true },
              { key: "saceUploaded", label: "SACE Certificate", required: false },
              { key: "contractUploaded", label: "Employment Contract", required: true },
            ].map((doc) => (
              <div key={doc.key} className="flex items-center justify-between p-4 border rounded-lg">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-muted-foreground" />
                  <span>{doc.label}{doc.required && <span className="text-destructive ml-1">*</span>}</span>
                </div>
                <Button variant="outline" size="sm"><Upload className="w-4 h-4 mr-2" />Upload</Button>
              </div>
            ))}
            <div><Label>Notes</Label><Textarea value={formData.notes} onChange={(e) => updateField("notes", e.target.value)} rows={3} /></div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <Card className="w-full">
      <CardContent className="p-6 space-y-6">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Step {currentStep + 1} of {steps.length}</span>
            <span className="font-medium">{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <div className="flex justify-between overflow-x-auto pb-2">
          {steps.map((step, index) => {
            const isCurrent = index === currentStep;
            const isCompleted = completedSteps.has(index);
            const StepIcon = step.icon;
            return (
              <button key={step.id} onClick={() => setCurrentStep(index)} className="flex flex-col items-center gap-1 px-2 min-w-[60px]">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isCurrent ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2" : isCompleted ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}>
                  {isCompleted && !isCurrent ? <Check className="w-4 h-4" /> : <StepIcon className="w-4 h-4" />}
                </div>
                <span className={`text-xs ${isCurrent ? "font-medium" : "text-muted-foreground"}`}>{step.title}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={currentStep} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="min-h-[300px]">
            {renderStepContent()}
          </motion.div>
        </AnimatePresence>

        <div className="flex justify-between pt-4 border-t">
          <div className="flex gap-2">
            {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
            <Button variant="outline" onClick={handleBack} disabled={isFirstStep}><ChevronLeft className="w-4 h-4 mr-1" />Back</Button>
          </div>
          <Button variant="gold" onClick={handleNext}>
            {isLastStep ? <><Check className="w-4 h-4 mr-1" />{isEditing ? "Save" : "Add Teacher"}</> : <>Next<ChevronRight className="w-4 h-4 ml-1" /></>}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default TeacherFormWizard;
