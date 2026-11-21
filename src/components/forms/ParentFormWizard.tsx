import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  CreditCard,
  Phone,
  Briefcase,
  Link2,
  Bell,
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
import { toast } from "sonner";
import { FormField } from "@/components/ui/form-field";
import { emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";
import { testDataGenerators } from "@/lib/testData";
interface ParentFormData {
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
  email: string;
  primaryPhone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  physicalAddress: string;
  postalAddress: string;
  city: string;
  provinceState: string;
  postalCode: string;
  relationshipToStudent: string;
  custodyStatus: string;
  primaryContact: boolean;
  employerName: string;
  occupation: string;
  workPhone: string;
  incomeBracket: string;
  feeResponsibilityPercentage: number;
  preferredContactMethod: string;
  receivesAcademicReports: boolean;
  receivesFinancialNotifications: boolean;
  portalEnabled: boolean;
  idUploaded: boolean;
  proofOfAddressUploaded: boolean;
  notes: string;
}

const initialFormData: ParentFormData = {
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
  email: "",
  primaryPhone: "",
  secondaryPhone: "",
  whatsappNumber: "",
  physicalAddress: "",
  postalAddress: "",
  city: "",
  provinceState: "",
  postalCode: "",
  relationshipToStudent: "",
  custodyStatus: "",
  primaryContact: true,
  employerName: "",
  occupation: "",
  workPhone: "",
  incomeBracket: "",
  feeResponsibilityPercentage: 100,
  preferredContactMethod: "SMS",
  receivesAcademicReports: true,
  receivesFinancialNotifications: true,
  portalEnabled: true,
  idUploaded: false,
  proofOfAddressUploaded: false,
  notes: "",
};

interface ParentFormWizardProps {
  onSubmit: (data: ParentFormData) => void;
  onCancel?: () => void;
  initialData?: Partial<ParentFormData>;
  isEditing?: boolean;
}

const steps = [
  { id: "identity", title: "Identity", icon: User },
  { id: "identification", title: "ID", icon: CreditCard },
  { id: "contact", title: "Contact", icon: Phone },
  { id: "relationship", title: "Relationship", icon: Link2 },
  { id: "employment", title: "Employment", icon: Briefcase },
  { id: "communication", title: "Preferences", icon: Bell },
  { id: "documents", title: "Documents", icon: FileText },
];

export function ParentFormWizard({ onSubmit, onCancel, initialData, isEditing = false }: ParentFormWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<ParentFormData>({ ...initialFormData, ...initialData });
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [stepErrors, setStepErrors] = useState<Record<string, string | null>>({});

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const populateTestData = () => {
    const testData = testDataGenerators.generateParentData();
    setFormData(prev => ({ ...prev, ...testData }));
    toast.success('Form populated with test data');
  };

  const updateField = <K extends keyof ParentFormData>(field: K, value: ParentFormData[K]) => {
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
      case "relationship":
        if (!formData.relationshipToStudent) {
          errors.relationshipToStudent = "Relationship is required";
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

      case "relationship":
        return (
          <div className="space-y-4">
            <FormField label="Relationship to Student" htmlFor="relationshipToStudent" error={getError("relationshipToStudent")} required>
              <Select value={formData.relationshipToStudent} onValueChange={(v) => updateField("relationshipToStudent", v)}>
                <SelectTrigger className={cn(getError("relationshipToStudent") && "border-destructive")}>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mother">Mother</SelectItem>
                  <SelectItem value="Father">Father</SelectItem>
                  <SelectItem value="Guardian">Legal Guardian</SelectItem>
                  <SelectItem value="Foster Parent">Foster Parent</SelectItem>
                  <SelectItem value="Grandparent">Grandparent</SelectItem>
                  <SelectItem value="Sponsor">Sponsor</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Custody Status" htmlFor="custodyStatus">
              <Select value={formData.custodyStatus} onValueChange={(v) => updateField("custodyStatus", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Full">Full Custody</SelectItem>
                  <SelectItem value="Shared">Shared Custody</SelectItem>
                  <SelectItem value="Visitation">Visitation Rights Only</SelectItem>
                  <SelectItem value="None">No Custody</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <div className="flex items-center gap-2">
              <Checkbox id="primary" checked={formData.primaryContact} onCheckedChange={(c) => updateField("primaryContact", c === true)} />
              <Label htmlFor="primary">Primary contact for this student</Label>
            </div>
          </div>
        );

      case "employment":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Employer" htmlFor="employerName">
                <Input value={formData.employerName} onChange={(e) => updateField("employerName", e.target.value)} />
              </FormField>
              <FormField label="Occupation" htmlFor="occupation">
                <Input value={formData.occupation} onChange={(e) => updateField("occupation", e.target.value)} />
              </FormField>
            </div>
            <FormField label="Work Phone" htmlFor="workPhone">
              <Input value={formData.workPhone} onChange={(e) => updateField("workPhone", e.target.value)} />
            </FormField>
            <FormField label="Income Bracket (Optional)" htmlFor="incomeBracket">
              <Select value={formData.incomeBracket} onValueChange={(v) => updateField("incomeBracket", v)}>
                <SelectTrigger><SelectValue placeholder="Prefer not to say" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0-100k">R0 - R100,000</SelectItem>
                  <SelectItem value="100k-250k">R100,000 - R250,000</SelectItem>
                  <SelectItem value="250k-500k">R250,000 - R500,000</SelectItem>
                  <SelectItem value="500k+">R500,000+</SelectItem>
                  <SelectItem value="prefer-not">Prefer not to say</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Fee Responsibility (%)" htmlFor="feeResponsibilityPercentage">
              <Input type="number" value={formData.feeResponsibilityPercentage} onChange={(e) => updateField("feeResponsibilityPercentage", Number(e.target.value))} min={0} max={100} />
            </FormField>
          </div>
        );

      case "communication":
        return (
          <div className="space-y-4">
            <FormField label="Preferred Contact Method" htmlFor="preferredContactMethod">
              <Select value={formData.preferredContactMethod} onValueChange={(v) => updateField("preferredContactMethod", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SMS">SMS</SelectItem>
                  <SelectItem value="Email">Email</SelectItem>
                  <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                  <SelectItem value="App">App Notification</SelectItem>
                  <SelectItem value="Phone">Phone Call</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Checkbox id="academic" checked={formData.receivesAcademicReports} onCheckedChange={(c) => updateField("receivesAcademicReports", c === true)} />
                <Label htmlFor="academic">Receive academic reports and updates</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="financial" checked={formData.receivesFinancialNotifications} onCheckedChange={(c) => updateField("receivesFinancialNotifications", c === true)} />
                <Label htmlFor="financial">Receive financial notifications (invoices, payments)</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="portal" checked={formData.portalEnabled} onCheckedChange={(c) => updateField("portalEnabled", c === true)} />
                <Label htmlFor="portal">Enable parent portal access</Label>
              </div>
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
              { key: "idUploaded", label: "ID Document", required: false },
              { key: "proofOfAddressUploaded", label: "Proof of Address", required: false },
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
            {isLastStep ? <><Check className="w-4 h-4 mr-1" />{isEditing ? "Save" : "Add Parent"}</> : <>Next<ChevronRight className="w-4 h-4 ml-1" /></>}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
