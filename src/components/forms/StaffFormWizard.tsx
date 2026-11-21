import { useState, useCallback } from "react";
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { FormField } from "@/components/ui/form-field";
import { emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";
import { testDataGenerators } from "@/lib/testData";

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
  const [stepErrors, setStepErrors] = useState<Record<string, string | null>>({});

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const populateTestData = () => {
    const testData = testDataGenerators.generateStaffData();
    setFormData(prev => ({ ...prev, ...testData }));
    toast.success('Form populated with test data');
  };

  const updateField = <K extends keyof StaffFormData>(field: K, value: StaffFormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (stepErrors[field]) {
      setStepErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const validateCurrentStep = useCallback((): boolean => {
    const errors: Record<string, string | null> = {};
    let isValid = true;

    switch (steps[currentStep].id) {
      case "identity":
        if (!formData.firstName?.trim()) {
          errors.firstName = "First name is required";
          isValid = false;
        } else if (formData.firstName.length < 2) {
          errors.firstName = "First name must be at least 2 characters";
          isValid = false;
        }
        if (!formData.lastName?.trim()) {
          errors.lastName = "Last name is required";
          isValid = false;
        }
        break;
      case "identification":
        if (formData.identificationType === "SA_ID" && !formData.saIdNumber) {
          errors.saIdNumber = "SA ID Number is required";
          isValid = false;
        } else if (formData.identificationType === "SA_ID" && formData.saIdNumber.length !== 13) {
          errors.saIdNumber = "SA ID must be 13 digits";
          isValid = false;
        }
        if (formData.identificationType === "Passport") {
          if (!formData.passportNumber) {
            errors.passportNumber = "Passport number is required";
            isValid = false;
          }
          if (!formData.passportCountry) {
            errors.passportCountry = "Passport country is required";
            isValid = false;
          }
        }
        break;
      case "contact":
        if (!formData.email?.trim()) {
          errors.email = "Email is required";
          isValid = false;
        } else if (!emailPattern.test(formData.email)) {
          errors.email = "Invalid email address";
          isValid = false;
        }
        if (!formData.primaryPhone?.trim()) {
          errors.primaryPhone = "Primary phone is required";
          isValid = false;
        } else if (!phonePattern.test(formData.primaryPhone)) {
          errors.primaryPhone = "Invalid phone number";
          isValid = false;
        }
        break;
      case "role":
        if (!formData.role?.trim()) {
          errors.role = "Role is required";
          isValid = false;
        }
        if (!formData.department) {
          errors.department = "Department is required";
          isValid = false;
        }
        if (!formData.employmentStartDate) {
          errors.employmentStartDate = "Start date is required";
          isValid = false;
        }
        break;
      case "payroll":
        if (formData.baseSalary < 0) {
          errors.baseSalary = "Salary cannot be negative";
          isValid = false;
        }
        break;
    }

    setStepErrors(errors);
    if (!isValid) {
      toast.error("Please fix the errors before continuing");
    }
    return isValid;
  }, [currentStep, formData]);

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    
    setCompletedSteps((prev) => new Set(prev).add(currentStep));
    setStepErrors({});
    
    if (isLastStep) onSubmit(formData);
    else setCurrentStep((prev) => prev + 1);
  };

  const handleBack = () => {
    if (!isFirstStep) {
      setStepErrors({});
      setCurrentStep((prev) => prev - 1);
    }
  };

  const getError = (field: string): string | null => stepErrors[field] || null;

  const renderStepContent = () => {
    switch (steps[currentStep].id) {
      case "identity":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField label="First Name" htmlFor="firstName" error={getError("firstName")} required>
                <Input
                  value={formData.firstName}
                  onChange={(e) => updateField("firstName", e.target.value)}
                  className={cn(getError("firstName") && "border-destructive")}
                />
              </FormField>
              <FormField label="Middle Name" htmlFor="middleName">
                <Input value={formData.middleName} onChange={(e) => updateField("middleName", e.target.value)} />
              </FormField>
              <FormField label="Last Name" htmlFor="lastName" error={getError("lastName")} required>
                <Input
                  value={formData.lastName}
                  onChange={(e) => updateField("lastName", e.target.value)}
                  className={cn(getError("lastName") && "border-destructive")}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Gender" htmlFor="gender">
                <Select value={formData.gender} onValueChange={(v) => updateField("gender", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Date of Birth" htmlFor="dateOfBirth">
                <Input type="date" value={formData.dateOfBirth} onChange={(e) => updateField("dateOfBirth", e.target.value)} />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Nationality" htmlFor="nationality">
                <Input value={formData.nationality} onChange={(e) => updateField("nationality", e.target.value)} />
              </FormField>
              <FormField label="Home Language" htmlFor="homeLanguage">
                <Select value={formData.homeLanguage} onValueChange={(v) => updateField("homeLanguage", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="English">English</SelectItem>
                    <SelectItem value="Afrikaans">Afrikaans</SelectItem>
                    <SelectItem value="isiZulu">isiZulu</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          </div>
        );

      case "identification":
        return (
          <div className="space-y-4">
            <FormField label="ID Type" htmlFor="identificationType" required>
              <Select value={formData.identificationType} onValueChange={(v) => updateField("identificationType", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SA_ID">SA ID</SelectItem>
                  <SelectItem value="Passport">Passport</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            {formData.identificationType === "SA_ID" && (
              <FormField label="SA ID Number" htmlFor="saIdNumber" error={getError("saIdNumber")} required>
                <Input
                  value={formData.saIdNumber}
                  onChange={(e) => updateField("saIdNumber", e.target.value)}
                  className={cn(getError("saIdNumber") && "border-destructive")}
                  maxLength={13}
                />
              </FormField>
            )}
            {formData.identificationType === "Passport" && (
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Passport Number" htmlFor="passportNumber" error={getError("passportNumber")} required>
                  <Input
                    value={formData.passportNumber}
                    onChange={(e) => updateField("passportNumber", e.target.value)}
                    className={cn(getError("passportNumber") && "border-destructive")}
                  />
                </FormField>
                <FormField label="Country" htmlFor="passportCountry" error={getError("passportCountry")} required>
                  <Input
                    value={formData.passportCountry}
                    onChange={(e) => updateField("passportCountry", e.target.value)}
                    className={cn(getError("passportCountry") && "border-destructive")}
                  />
                </FormField>
              </div>
            )}
            <FormField label="Tax Number" htmlFor="taxNumber">
              <Input value={formData.taxNumber} onChange={(e) => updateField("taxNumber", e.target.value)} />
            </FormField>
          </div>
        );

      case "contact":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Email" htmlFor="email" error={getError("email")} required>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  className={cn(getError("email") && "border-destructive")}
                />
              </FormField>
              <FormField label="Primary Phone" htmlFor="primaryPhone" error={getError("primaryPhone")} required>
                <Input
                  value={formData.primaryPhone}
                  onChange={(e) => updateField("primaryPhone", e.target.value)}
                  className={cn(getError("primaryPhone") && "border-destructive")}
                />
              </FormField>
            </div>
            <FormField label="Secondary Phone" htmlFor="secondaryPhone">
              <Input value={formData.secondaryPhone} onChange={(e) => updateField("secondaryPhone", e.target.value)} />
            </FormField>
            <FormField label="Physical Address" htmlFor="physicalAddress">
              <Textarea value={formData.physicalAddress} onChange={(e) => updateField("physicalAddress", e.target.value)} rows={2} />
            </FormField>
            <div className="grid grid-cols-3 gap-4">
              <FormField label="City" htmlFor="city">
                <Input value={formData.city} onChange={(e) => updateField("city", e.target.value)} />
              </FormField>
              <FormField label="Province" htmlFor="provinceState">
                <Input value={formData.provinceState} onChange={(e) => updateField("provinceState", e.target.value)} />
              </FormField>
              <FormField label="Postal Code" htmlFor="postalCode">
                <Input value={formData.postalCode} onChange={(e) => updateField("postalCode", e.target.value)} />
              </FormField>
            </div>
          </div>
        );

      case "role":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Employee Number" htmlFor="employeeNumber">
                <Input value={formData.employeeNumber} disabled={isEditing} placeholder="Auto-generated" />
              </FormField>
              <FormField label="Role/Position" htmlFor="role" error={getError("role")} required>
                <Input
                  value={formData.role}
                  onChange={(e) => updateField("role", e.target.value)}
                  className={cn(getError("role") && "border-destructive")}
                  placeholder="e.g., Administrator, Receptionist"
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Department" htmlFor="department" error={getError("department")} required>
                <Select value={formData.department} onValueChange={(v) => updateField("department", v)}>
                  <SelectTrigger className={cn(getError("department") && "border-destructive")}>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Staff Type" htmlFor="staffType" required>
                <Select value={formData.staffType} onValueChange={(v) => updateField("staffType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Permanent">Permanent</SelectItem>
                    <SelectItem value="Contract">Contract</SelectItem>
                    <SelectItem value="Part-time">Part-time</SelectItem>
                    <SelectItem value="Temporary">Temporary</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Start Date" htmlFor="employmentStartDate" error={getError("employmentStartDate")} required>
                <Input
                  type="date"
                  value={formData.employmentStartDate}
                  onChange={(e) => updateField("employmentStartDate", e.target.value)}
                  className={cn(getError("employmentStartDate") && "border-destructive")}
                />
              </FormField>
              <FormField label="End Date" htmlFor="employmentEndDate">
                <Input type="date" value={formData.employmentEndDate} onChange={(e) => updateField("employmentEndDate", e.target.value)} />
              </FormField>
            </div>
          </div>
        );

      case "payroll":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Salary Type" htmlFor="salaryType">
                <Select value={formData.salaryType} onValueChange={(v) => updateField("salaryType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Monthly">Monthly</SelectItem>
                    <SelectItem value="Hourly">Hourly</SelectItem>
                    <SelectItem value="Weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Base Salary (R)" htmlFor="baseSalary" error={getError("baseSalary")}>
                <Input
                  type="number"
                  value={formData.baseSalary}
                  onChange={(e) => updateField("baseSalary", Number(e.target.value))}
                  className={cn(getError("baseSalary") && "border-destructive")}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField label="Bank Name" htmlFor="bankName">
                <Input value={formData.bankName} onChange={(e) => updateField("bankName", e.target.value)} />
              </FormField>
              <FormField label="Account Number" htmlFor="accountNumber">
                <Input value={formData.accountNumber} onChange={(e) => updateField("accountNumber", e.target.value)} />
              </FormField>
              <FormField label="Branch Code" htmlFor="branchCode">
                <Input value={formData.branchCode} onChange={(e) => updateField("branchCode", e.target.value)} />
              </FormField>
            </div>
          </div>
        );

      case "permissions":
        return (
          <div className="space-y-4">
            <FormField label="Admin Level" htmlFor="adminLevel">
              <Select value={formData.adminLevel} onValueChange={(v) => updateField("adminLevel", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="None">None (Standard User)</SelectItem>
                  <SelectItem value="School">School Level</SelectItem>
                  <SelectItem value="Campus">Campus Level</SelectItem>
                  <SelectItem value="System">System Admin</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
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
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
              <p className="text-sm text-blue-800">
                <span className="font-medium">Note:</span> All document uploads are optional. You can upload documents now or later from your profile.
              </p>
            </div>
            {[
              { key: "cvUploaded", label: "CV / Resume", required: false },
              { key: "idUploaded", label: "ID Document", required: false },
              { key: "policeClearanceUploaded", label: "Police Clearance", required: false },
              { key: "contractUploaded", label: "Employment Contract", required: false },
            ].map((doc) => (
              <div key={doc.key} className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <span>{doc.label}</span>
                    {!doc.required && <Badge variant="outline" className="ml-2 text-xs bg-green-50 text-green-700">Optional</Badge>}
                  </div>
                </div>
                <Button variant="outline" size="sm"><Upload className="w-4 h-4 mr-2" />Upload</Button>
              </div>
            ))}
            <FormField label="Notes" htmlFor="notes">
              <Textarea value={formData.notes} onChange={(e) => updateField("notes", e.target.value)} rows={3} />
            </FormField>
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
            <Button 
              variant="secondary" 
              onClick={populateTestData}
              title="Auto-fill form with test data"
              className="text-xs"
            >
              🧪 Fill Test Data
            </Button>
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
