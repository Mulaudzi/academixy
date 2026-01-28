import { useState, useCallback } from "react";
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
import { useFormValidation, emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";
import { testDataGenerators } from "@/lib/testData";

interface TeacherFormData {
  firstName: string;
  middleName: string;
  lastName: string;
  preferredName: string;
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
  whatsappNumber: string;
  physicalAddress: string;
  city: string;
  provinceState: string;
  postalCode: string;
  employeeNumber: string;
  staffType: string;
  employmentStartDate: string;
  employmentEndDate: string;
  qualificationLevel: string;
  qualificationsList: string;
  subjectsTeaching: string[];
  gradesTeaching: string[];
  policeClearanceNumber: string;
  policeClearanceExpiry: string;
  saceRegistrationNumber: string;
  saceStatus: string;
  salaryType: string;
  baseSalary: number;
  bankName: string;
  accountNumber: string;
  branchCode: string;
  paymentMethod: string;
  timetableHours: number;
  maxClasses: number;
  leaveBalance: number;
  performanceNotes: string;
  cvUploaded: boolean;
  qualificationsUploaded: boolean;
  policeClearanceUploaded: boolean;
  saceUploaded: boolean;
  contractUploaded: boolean;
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
  const [stepErrors, setStepErrors] = useState<Record<string, string | null>>({});

  const { clearErrors } = useFormValidation<Partial<TeacherFormData>>({});

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const populateTestData = () => {
    const testData = testDataGenerators.generateTeacherData();
    setFormData(prev => ({ ...prev, ...testData }));
    toast.success('Form populated with test data');
  };

  const updateField = (field: keyof TeacherFormData, value: any) => {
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
        if (!formData.dateOfBirth) {
          errors.dateOfBirth = "Date of birth is required";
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
      case "professional":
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
    
    if (isLastStep) {
      onSubmit(formData);
    } else {
      setCurrentStep((prev) => prev + 1);
    }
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
                  id="firstName"
                  value={formData.firstName}
                  onChange={(e) => updateField("firstName", e.target.value)}
                  className={cn(getError("firstName") && "border-destructive")}
                />
              </FormField>
              <FormField label="Middle Name" htmlFor="middleName">
                <Input
                  id="middleName"
                  value={formData.middleName}
                  onChange={(e) => updateField("middleName", e.target.value)}
                />
              </FormField>
              <FormField label="Last Name" htmlFor="lastName" error={getError("lastName")} required>
                <Input
                  id="lastName"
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
              <FormField label="Date of Birth" htmlFor="dateOfBirth" error={getError("dateOfBirth")} required>
                <Input
                  id="dateOfBirth"
                  type="date"
                  value={formData.dateOfBirth}
                  onChange={(e) => updateField("dateOfBirth", e.target.value)}
                  className={cn(getError("dateOfBirth") && "border-destructive")}
                />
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
              <Input value={formData.taxNumber} onChange={(e) => updateField("taxNumber", e.target.value)} placeholder="SARS tax number" />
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Secondary Phone" htmlFor="secondaryPhone">
                <Input value={formData.secondaryPhone} onChange={(e) => updateField("secondaryPhone", e.target.value)} />
              </FormField>
              <FormField label="WhatsApp" htmlFor="whatsappNumber">
                <Input value={formData.whatsappNumber} onChange={(e) => updateField("whatsappNumber", e.target.value)} />
              </FormField>
            </div>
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

      case "professional":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Employee Number" htmlFor="employeeNumber">
                <Input value={formData.employeeNumber} disabled={isEditing} placeholder="Auto-generated" />
              </FormField>
              <FormField label="Staff Type" htmlFor="staffType" required>
                <Select value={formData.staffType} onValueChange={(v) => updateField("staffType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Permanent">Permanent</SelectItem>
                    <SelectItem value="Contract">Contract</SelectItem>
                    <SelectItem value="Substitute">Substitute</SelectItem>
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
            <FormField label="Qualification Level" htmlFor="qualificationLevel">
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
            </FormField>
            <FormField label="Qualifications List" htmlFor="qualificationsList">
              <Textarea value={formData.qualificationsList} onChange={(e) => updateField("qualificationsList", e.target.value)} placeholder="List all qualifications..." rows={3} />
            </FormField>
          </div>
        );

      case "compliance":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Police Clearance Number" htmlFor="policeClearanceNumber">
                <Input value={formData.policeClearanceNumber} onChange={(e) => updateField("policeClearanceNumber", e.target.value)} />
              </FormField>
              <FormField label="Expiry Date" htmlFor="policeClearanceExpiry">
                <Input type="date" value={formData.policeClearanceExpiry} onChange={(e) => updateField("policeClearanceExpiry", e.target.value)} />
              </FormField>
            </div>
            <div className="border rounded-lg p-4">
              <FormField label="Upload Police Clearance" htmlFor="policeClearance">
                <Button variant="outline" size="sm"><Upload className="w-4 h-4 mr-2" />Choose File</Button>
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="SACE Registration Number" htmlFor="saceRegistrationNumber">
                <Input value={formData.saceRegistrationNumber} onChange={(e) => updateField("saceRegistrationNumber", e.target.value)} />
              </FormField>
              <FormField label="SACE Status" htmlFor="saceStatus">
                <Select value={formData.saceStatus} onValueChange={(v) => updateField("saceStatus", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Expired">Expired</SelectItem>
                    <SelectItem value="Not Applicable">Not Applicable</SelectItem>
                  </SelectContent>
                </Select>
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
            <FormField label="Payment Method" htmlFor="paymentMethod">
              <Select value={formData.paymentMethod} onValueChange={(v) => updateField("paymentMethod", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                  <SelectItem value="Cash">Cash</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        );

      case "workload":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField label="Weekly Hours" htmlFor="timetableHours">
                <Input type="number" value={formData.timetableHours} onChange={(e) => updateField("timetableHours", Number(e.target.value))} />
              </FormField>
              <FormField label="Max Classes" htmlFor="maxClasses">
                <Input type="number" value={formData.maxClasses} onChange={(e) => updateField("maxClasses", Number(e.target.value))} />
              </FormField>
              <FormField label="Leave Balance (days)" htmlFor="leaveBalance">
                <Input type="number" value={formData.leaveBalance} onChange={(e) => updateField("leaveBalance", Number(e.target.value))} />
              </FormField>
            </div>
            <FormField label="Performance Notes" htmlFor="performanceNotes">
              <Textarea value={formData.performanceNotes} onChange={(e) => updateField("performanceNotes", e.target.value)} rows={3} />
            </FormField>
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
              { key: "qualificationsUploaded", label: "Qualifications", required: false },
              { key: "policeClearanceUploaded", label: "Police Clearance", required: false },
              { key: "saceUploaded", label: "SACE Certificate", required: false },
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
                <Button variant="outline" size="sm" onClick={() => fileInputRef?.current?.click?.()}><Upload className="w-4 h-4 mr-2" />Upload</Button>
              </div>
            ))}
            <FormField label="Additional Notes" htmlFor="notes">
              <Textarea value={formData.notes} onChange={(e) => updateField("notes", e.target.value)} rows={3} placeholder="Add any additional information about your documents or qualifications..." />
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
            {isLastStep ? <><Check className="w-4 h-4 mr-1" />{isEditing ? "Save" : "Add Teacher"}</> : <>Next<ChevronRight className="w-4 h-4 ml-1" /></>}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
