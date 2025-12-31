import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  CreditCard,
  Phone,
  Briefcase,
  DollarSign,
  Shield,
  FileText,
  ChevronLeft,
  ChevronRight,
  Check,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface StaffFormData {
  firstName: string;
  middleName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  nationality: string;
  homeLanguage: string;
  identificationType: string;
  saIdNumber: string;
  passportNumber: string;
  passportCountry: string;
  taxNumber: string;
  email: string;
  primaryPhone: string;
  secondaryPhone: string;
  physicalAddress: string;
  city: string;
  provinceState: string;
  postalCode: string;
  employeeNumber: string;
  role: string;
  department: string;
  staffType: string;
  employmentStartDate: string;
  employmentEndDate: string;
  salaryType: string;
  baseSalary: number;
  bankName: string;
  accountNumber: string;
  branchCode: string;
  adminLevel: string;
  permissions: string[];
  cvUploaded: boolean;
  idUploaded: boolean;
  policeClearanceUploaded: boolean;
  contractUploaded: boolean;
  notes: string;
}

const initialFormData: StaffFormData = {
  firstName: "",
  middleName: "",
  lastName: "",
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
  physicalAddress: "",
  city: "",
  provinceState: "",
  postalCode: "",
  employeeNumber: "",
  role: "",
  department: "",
  staffType: "Permanent",
  employmentStartDate: "",
  employmentEndDate: "",
  salaryType: "Monthly",
  baseSalary: 0,
  bankName: "",
  accountNumber: "",
  branchCode: "",
  adminLevel: "School",
  permissions: [],
  cvUploaded: false,
  idUploaded: false,
  policeClearanceUploaded: false,
  contractUploaded: false,
  notes: "",
};

interface StaffFormWizardProps {
  onSubmit: (data: StaffFormData) => void;
  onCancel?: () => void;
  initialData?: Partial<StaffFormData>;
  isEditing?: boolean;
}

const steps = [
  { id: "identity", title: "Identity", icon: User },
  { id: "identification", title: "ID & Tax", icon: CreditCard },
  { id: "contact", title: "Contact", icon: Phone },
  { id: "role", title: "Role", icon: Briefcase },
  { id: "payroll", title: "Payroll", icon: DollarSign },
  { id: "permissions", title: "Permissions", icon: Shield },
  { id: "documents", title: "Documents", icon: FileText },
];

const departments = ["Administration", "Front Office", "Finance", "Technology", "Security", "Maintenance", "Kitchen", "Transport"];

export function StaffFormWizard({ onSubmit, onCancel, initialData, isEditing = false }: StaffFormWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<StaffFormData>({ ...initialFormData, ...initialData });
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const updateField = (field: keyof StaffFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleNext = () => {
    setCompletedSteps((prev) => new Set(prev).add(currentStep));
    if (isLastStep) onSubmit(formData);
    else setCurrentStep((prev) => prev + 1);
  };

  const handleBack = () => { if (!isFirstStep) setCurrentStep((prev) => prev - 1); };

  const renderStepContent = () => {
    switch (steps[currentStep].id) {
      case "identity":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><Label>First Name *</Label><Input value={formData.firstName} onChange={(e) => updateField("firstName", e.target.value)} /></div>
              <div><Label>Middle Name</Label><Input value={formData.middleName} onChange={(e) => updateField("middleName", e.target.value)} /></div>
              <div><Label>Last Name *</Label><Input value={formData.lastName} onChange={(e) => updateField("lastName", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Gender</Label>
                <Select value={formData.gender} onValueChange={(v) => updateField("gender", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Date of Birth</Label><Input type="date" value={formData.dateOfBirth} onChange={(e) => updateField("dateOfBirth", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Nationality</Label><Input value={formData.nationality} onChange={(e) => updateField("nationality", e.target.value)} /></div>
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
              <div><Label>SA ID Number *</Label><Input value={formData.saIdNumber} onChange={(e) => updateField("saIdNumber", e.target.value)} maxLength={13} /></div>
            )}
            {formData.identificationType === "Passport" && (
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Passport Number *</Label><Input value={formData.passportNumber} onChange={(e) => updateField("passportNumber", e.target.value)} /></div>
                <div><Label>Country *</Label><Input value={formData.passportCountry} onChange={(e) => updateField("passportCountry", e.target.value)} /></div>
              </div>
            )}
            <div><Label>Tax Number</Label><Input value={formData.taxNumber} onChange={(e) => updateField("taxNumber", e.target.value)} /></div>
          </div>
        );

      case "contact":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Email *</Label><Input type="email" value={formData.email} onChange={(e) => updateField("email", e.target.value)} /></div>
              <div><Label>Primary Phone *</Label><Input value={formData.primaryPhone} onChange={(e) => updateField("primaryPhone", e.target.value)} /></div>
            </div>
            <div><Label>Secondary Phone</Label><Input value={formData.secondaryPhone} onChange={(e) => updateField("secondaryPhone", e.target.value)} /></div>
            <div><Label>Physical Address</Label><Textarea value={formData.physicalAddress} onChange={(e) => updateField("physicalAddress", e.target.value)} rows={2} /></div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>City</Label><Input value={formData.city} onChange={(e) => updateField("city", e.target.value)} /></div>
              <div><Label>Province</Label><Input value={formData.provinceState} onChange={(e) => updateField("provinceState", e.target.value)} /></div>
              <div><Label>Postal Code</Label><Input value={formData.postalCode} onChange={(e) => updateField("postalCode", e.target.value)} /></div>
            </div>
          </div>
        );

      case "role":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Employee Number</Label><Input value={formData.employeeNumber} disabled={isEditing} placeholder="Auto-generated" /></div>
              <div><Label>Role/Position *</Label><Input value={formData.role} onChange={(e) => updateField("role", e.target.value)} placeholder="e.g., Administrator, Receptionist" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Department *</Label>
                <Select value={formData.department} onValueChange={(v) => updateField("department", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Staff Type *</Label>
                <Select value={formData.staffType} onValueChange={(v) => updateField("staffType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Permanent">Permanent</SelectItem>
                    <SelectItem value="Contract">Contract</SelectItem>
                    <SelectItem value="Part-time">Part-time</SelectItem>
                    <SelectItem value="Temporary">Temporary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Start Date *</Label><Input type="date" value={formData.employmentStartDate} onChange={(e) => updateField("employmentStartDate", e.target.value)} /></div>
              <div><Label>End Date</Label><Input type="date" value={formData.employmentEndDate} onChange={(e) => updateField("employmentEndDate", e.target.value)} /></div>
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
                    <SelectItem value="Weekly">Weekly</SelectItem>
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
          </div>
        );

      case "permissions":
        return (
          <div className="space-y-4">
            <div>
              <Label>Admin Level</Label>
              <Select value={formData.adminLevel} onValueChange={(v) => updateField("adminLevel", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="None">None (Standard User)</SelectItem>
                  <SelectItem value="School">School Level</SelectItem>
                  <SelectItem value="Campus">Campus Level</SelectItem>
                  <SelectItem value="System">System Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="bg-muted/50 rounded-lg p-4">
              <p className="text-sm text-muted-foreground">
                Detailed permissions can be configured in Settings → User Management after the staff member is created.
              </p>
            </div>
          </div>
        );

      case "documents":
        return (
          <div className="space-y-4">
            {[
              { key: "cvUploaded", label: "CV / Resume", required: false },
              { key: "idUploaded", label: "ID Document", required: true },
              { key: "policeClearanceUploaded", label: "Police Clearance", required: true },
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
          <motion.div key={currentStep} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="min-h-[250px]">
            {renderStepContent()}
          </motion.div>
        </AnimatePresence>

        <div className="flex justify-between pt-4 border-t">
          <div className="flex gap-2">
            {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
            <Button variant="outline" onClick={handleBack} disabled={isFirstStep}><ChevronLeft className="w-4 h-4 mr-1" />Back</Button>
          </div>
          <Button variant="gold" onClick={handleNext}>
            {isLastStep ? <><Check className="w-4 h-4 mr-1" />{isEditing ? "Save" : "Add Staff"}</> : <>Next<ChevronRight className="w-4 h-4 ml-1" /></>}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default StaffFormWizard;
