import { useState } from "react";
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

interface ParentFormData {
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

  // Contact
  email: string;
  primaryPhone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  physicalAddress: string;
  postalAddress: string;
  city: string;
  provinceState: string;
  postalCode: string;

  // Relationship
  relationshipToStudent: string;
  custodyStatus: string;
  primaryContact: boolean;

  // Employment
  employerName: string;
  occupation: string;
  workPhone: string;
  incomeBracket: string;
  feeResponsibilityPercentage: number;

  // Communication
  preferredContactMethod: string;
  receivesAcademicReports: boolean;
  receivesFinancialNotifications: boolean;
  portalEnabled: boolean;

  // Documents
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

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const updateField = (field: keyof ParentFormData, value: any) => {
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

      case "relationship":
        return (
          <div className="space-y-4">
            <div>
              <Label>Relationship to Student *</Label>
              <Select value={formData.relationshipToStudent} onValueChange={(v) => updateField("relationshipToStudent", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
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
            </div>
            <div>
              <Label>Custody Status</Label>
              <Select value={formData.custodyStatus} onValueChange={(v) => updateField("custodyStatus", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Full">Full Custody</SelectItem>
                  <SelectItem value="Shared">Shared Custody</SelectItem>
                  <SelectItem value="Visitation">Visitation Rights Only</SelectItem>
                  <SelectItem value="None">No Custody</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="primary" checked={formData.primaryContact} onCheckedChange={(c) => updateField("primaryContact", c)} />
              <Label htmlFor="primary">Primary contact for this student</Label>
            </div>
          </div>
        );

      case "employment":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>Employer</Label><Input value={formData.employerName} onChange={(e) => updateField("employerName", e.target.value)} /></div>
              <div><Label>Occupation</Label><Input value={formData.occupation} onChange={(e) => updateField("occupation", e.target.value)} /></div>
            </div>
            <div><Label>Work Phone</Label><Input value={formData.workPhone} onChange={(e) => updateField("workPhone", e.target.value)} /></div>
            <div>
              <Label>Income Bracket (Optional)</Label>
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
            </div>
            <div><Label>Fee Responsibility (%)</Label><Input type="number" value={formData.feeResponsibilityPercentage} onChange={(e) => updateField("feeResponsibilityPercentage", Number(e.target.value))} min={0} max={100} /></div>
          </div>
        );

      case "communication":
        return (
          <div className="space-y-4">
            <div>
              <Label>Preferred Contact Method</Label>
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
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Checkbox id="academic" checked={formData.receivesAcademicReports} onCheckedChange={(c) => updateField("receivesAcademicReports", c)} />
                <Label htmlFor="academic">Receive academic reports and updates</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="financial" checked={formData.receivesFinancialNotifications} onCheckedChange={(c) => updateField("receivesFinancialNotifications", c)} />
                <Label htmlFor="financial">Receive financial notifications (invoices, payments)</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="portal" checked={formData.portalEnabled} onCheckedChange={(c) => updateField("portalEnabled", c)} />
                <Label htmlFor="portal">Enable parent portal access</Label>
              </div>
            </div>
          </div>
        );

      case "documents":
        return (
          <div className="space-y-4">
            {[
              { key: "idUploaded", label: "ID Document", required: true },
              { key: "proofOfAddressUploaded", label: "Proof of Address", required: false },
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
            {isLastStep ? <><Check className="w-4 h-4 mr-1" />{isEditing ? "Save" : "Add Parent"}</> : <>Next<ChevronRight className="w-4 h-4 ml-1" /></>}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default ParentFormWizard;
