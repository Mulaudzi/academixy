import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  CreditCard,
  Phone,
  GraduationCap,
  Heart,
  Shield,
  Bus,
  FileText,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertCircle,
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

interface StudentFormData {
  // Core Identity
  firstName: string;
  middleName: string;
  lastName: string;
  preferredName: string;
  gender: string;
  dateOfBirth: string;
  nationality: string;
  homeLanguage: string;
  otherLanguages: string[];
  placeOfBirth: string;
  citizenshipStatus: string;
  race: string;
  religion: string;

  // Identification
  identificationType: string;
  saIdNumber: string;
  passportNumber: string;
  passportCountry: string;
  birthCertificateNumber: string;
  identificationVerified: boolean;
  identificationNotes: string;

  // Contact
  email: string;
  primaryPhone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  physicalAddress: string;
  postalAddress: string;
  city: string;
  provinceState: string;
  country: string;
  postalCode: string;

  // Academic
  studentNumber: string;
  admissionDate: string;
  gradeLevel: string;
  classId: string;
  academicYear: string;
  enrollmentStatus: string;
  previousSchool: string;

  // Health & Safety
  medicalConditions: string;
  allergies: string;
  chronicIllnesses: string;
  medicationRequired: string;
  bloodType: string;
  doctorName: string;
  doctorContact: string;
  medicalAidName: string;
  medicalAidNumber: string;
  emergencyNotes: string;

  // Guardianship
  primaryGuardianId: string;
  secondaryGuardianId: string;
  custodyNotes: string;
  pickupPermissions: string;
  legalRestrictions: string;

  // Transport & Boarding
  transportRequired: boolean;
  transportRouteId: string;
  hostelResident: boolean;
  hostelName: string;
  dormRoom: string;
  boardingStatus: string;

  // Documents
  birthCertificateUploaded: boolean;
  idOrPassportUploaded: boolean;
  previousSchoolReportUploaded: boolean;
  transferLetterUploaded: boolean;
  medicalRecordsUploaded: boolean;

  // System
  riskFlag: boolean;
  notes: string;
  flaggedForReview: boolean;
}

const initialFormData: StudentFormData = {
  firstName: "",
  middleName: "",
  lastName: "",
  preferredName: "",
  gender: "",
  dateOfBirth: "",
  nationality: "South African",
  homeLanguage: "",
  otherLanguages: [],
  placeOfBirth: "",
  citizenshipStatus: "Citizen",
  race: "",
  religion: "",
  identificationType: "",
  saIdNumber: "",
  passportNumber: "",
  passportCountry: "",
  birthCertificateNumber: "",
  identificationVerified: false,
  identificationNotes: "",
  email: "",
  primaryPhone: "",
  secondaryPhone: "",
  whatsappNumber: "",
  physicalAddress: "",
  postalAddress: "",
  city: "",
  provinceState: "",
  country: "South Africa",
  postalCode: "",
  studentNumber: "",
  admissionDate: "",
  gradeLevel: "",
  classId: "",
  academicYear: new Date().getFullYear().toString(),
  enrollmentStatus: "Active",
  previousSchool: "",
  medicalConditions: "",
  allergies: "",
  chronicIllnesses: "",
  medicationRequired: "",
  bloodType: "",
  doctorName: "",
  doctorContact: "",
  medicalAidName: "",
  medicalAidNumber: "",
  emergencyNotes: "",
  primaryGuardianId: "",
  secondaryGuardianId: "",
  custodyNotes: "",
  pickupPermissions: "",
  legalRestrictions: "",
  transportRequired: false,
  transportRouteId: "",
  hostelResident: false,
  hostelName: "",
  dormRoom: "",
  boardingStatus: "",
  birthCertificateUploaded: false,
  idOrPassportUploaded: false,
  previousSchoolReportUploaded: false,
  transferLetterUploaded: false,
  medicalRecordsUploaded: false,
  riskFlag: false,
  notes: "",
  flaggedForReview: false,
};

interface StudentFormWizardProps {
  onSubmit: (data: StudentFormData) => void;
  onCancel?: () => void;
  initialData?: Partial<StudentFormData>;
  isEditing?: boolean;
}

const steps = [
  { id: "identity", title: "Identity", icon: User, description: "Core personal information" },
  { id: "identification", title: "ID Documents", icon: CreditCard, description: "Identification details" },
  { id: "contact", title: "Contact", icon: Phone, description: "Contact information" },
  { id: "academic", title: "Academic", icon: GraduationCap, description: "Academic details" },
  { id: "health", title: "Health", icon: Heart, description: "Medical information" },
  { id: "guardians", title: "Guardians", icon: Shield, description: "Parent/Guardian links" },
  { id: "transport", title: "Transport", icon: Bus, description: "Transport & Boarding" },
  { id: "documents", title: "Documents", icon: FileText, description: "Required documents" },
];

export function StudentFormWizard({
  onSubmit,
  onCancel,
  initialData,
  isEditing = false,
}: StudentFormWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<StudentFormData>({
    ...initialFormData,
    ...initialData,
  });
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [skippedSteps, setSkippedSteps] = useState<Set<number>>(new Set());

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const updateField = (field: keyof StudentFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const validateCurrentStep = (): boolean => {
    switch (steps[currentStep].id) {
      case "identity":
        if (!formData.firstName || !formData.lastName || !formData.dateOfBirth) {
          toast.error("Please fill in First Name, Last Name, and Date of Birth");
          return false;
        }
        return true;
      case "identification":
        // ID is optional - can be skipped or use "None" option
        if (formData.identificationType === "SA_ID" && !formData.saIdNumber) {
          toast.error("Please enter SA ID Number or select a different ID type");
          return false;
        }
        if (formData.identificationType === "Passport" && (!formData.passportNumber || !formData.passportCountry)) {
          toast.error("Please enter Passport Number and Country");
          return false;
        }
        return true;
      case "academic":
        if (!formData.gradeLevel) {
          toast.error("Please select a Grade Level");
          return false;
        }
        return true;
      default:
        return true; // Other steps are optional
    }
  };

  const handleNext = () => {
    if (!validateCurrentStep()) {
      return;
    }
    
    setCompletedSteps((prev) => new Set(prev).add(currentStep));
    if (isLastStep) {
      // Check for missing required fields and flag if needed
      const missingRequired = !formData.firstName || !formData.lastName || !formData.dateOfBirth;
      if (missingRequired) {
        setFormData((prev) => ({ ...prev, flaggedForReview: true }));
      }
      onSubmit(formData);
    } else {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (!isFirstStep) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    setSkippedSteps((prev) => new Set(prev).add(currentStep));
    if (!isLastStep) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const goToStep = (index: number) => {
    if (index <= currentStep || completedSteps.has(index - 1)) {
      setCurrentStep(index);
    }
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
                  placeholder="First name"
                />
              </div>
              <div>
                <Label>Middle Name</Label>
                <Input
                  value={formData.middleName}
                  onChange={(e) => updateField("middleName", e.target.value)}
                  placeholder="Middle name"
                />
              </div>
              <div>
                <Label>Last Name *</Label>
                <Input
                  value={formData.lastName}
                  onChange={(e) => updateField("lastName", e.target.value)}
                  placeholder="Last name"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Preferred Name</Label>
                <Input
                  value={formData.preferredName}
                  onChange={(e) => updateField("preferredName", e.target.value)}
                  placeholder="Nickname or preferred name"
                />
              </div>
              <div>
                <Label>Gender *</Label>
                <Select value={formData.gender} onValueChange={(v) => updateField("gender", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                    <SelectItem value="Prefer not to say">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Date of Birth *</Label>
                <Input
                  type="date"
                  value={formData.dateOfBirth}
                  onChange={(e) => updateField("dateOfBirth", e.target.value)}
                />
              </div>
              <div>
                <Label>Place of Birth</Label>
                <Input
                  value={formData.placeOfBirth}
                  onChange={(e) => updateField("placeOfBirth", e.target.value)}
                  placeholder="City, Country"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Nationality</Label>
                <Input
                  value={formData.nationality}
                  onChange={(e) => updateField("nationality", e.target.value)}
                  placeholder="Nationality"
                />
              </div>
              <div>
                <Label>Citizenship Status</Label>
                <Select
                  value={formData.citizenshipStatus}
                  onValueChange={(v) => updateField("citizenshipStatus", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Citizen">Citizen</SelectItem>
                    <SelectItem value="Permanent Resident">Permanent Resident</SelectItem>
                    <SelectItem value="Refugee">Refugee</SelectItem>
                    <SelectItem value="Study Permit">Study Permit</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Home Language</Label>
                <Select
                  value={formData.homeLanguage}
                  onValueChange={(v) => updateField("homeLanguage", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="English">English</SelectItem>
                    <SelectItem value="Afrikaans">Afrikaans</SelectItem>
                    <SelectItem value="isiZulu">isiZulu</SelectItem>
                    <SelectItem value="isiXhosa">isiXhosa</SelectItem>
                    <SelectItem value="Sepedi">Sepedi</SelectItem>
                    <SelectItem value="Setswana">Setswana</SelectItem>
                    <SelectItem value="Sesotho">Sesotho</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Religion (Optional)</Label>
                <Input
                  value={formData.religion}
                  onChange={(e) => updateField("religion", e.target.value)}
                  placeholder="Religion"
                />
              </div>
            </div>
          </div>
        );

      case "identification":
        return (
          <div className="space-y-4">
            <div>
              <Label>Identification Type *</Label>
              <Select
                value={formData.identificationType}
                onValueChange={(v) => updateField("identificationType", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select ID type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SA_ID">South African ID</SelectItem>
                  <SelectItem value="Passport">Passport</SelectItem>
                  <SelectItem value="Birth_Certificate">Birth Certificate</SelectItem>
                  <SelectItem value="None">None (Generate System ID)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.identificationType === "SA_ID" && (
              <div>
                <Label>SA ID Number *</Label>
                <Input
                  value={formData.saIdNumber}
                  onChange={(e) => updateField("saIdNumber", e.target.value)}
                  placeholder="13-digit SA ID number"
                  maxLength={13}
                />
              </div>
            )}

            {formData.identificationType === "Passport" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Passport Number *</Label>
                  <Input
                    value={formData.passportNumber}
                    onChange={(e) => updateField("passportNumber", e.target.value)}
                    placeholder="Passport number"
                  />
                </div>
                <div>
                  <Label>Passport Country *</Label>
                  <Input
                    value={formData.passportCountry}
                    onChange={(e) => updateField("passportCountry", e.target.value)}
                    placeholder="Issuing country"
                  />
                </div>
              </div>
            )}

            {formData.identificationType === "Birth_Certificate" && (
              <div>
                <Label>Birth Certificate Number</Label>
                <Input
                  value={formData.birthCertificateNumber}
                  onChange={(e) => updateField("birthCertificateNumber", e.target.value)}
                  placeholder="Birth certificate number"
                />
              </div>
            )}

            {formData.identificationType === "None" && (
              <div className="bg-warning/10 border border-warning/20 rounded-lg p-4">
                <div className="flex items-center gap-2 text-warning">
                  <AlertCircle className="w-5 h-5" />
                  <span className="font-medium">No ID Document</span>
                </div>
                <p className="text-sm text-muted-foreground mt-2">
                  A temporary system ID will be generated. This student will be flagged for document
                  follow-up.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Checkbox
                id="verified"
                checked={formData.identificationVerified}
                onCheckedChange={(c) => updateField("identificationVerified", c)}
              />
              <Label htmlFor="verified">ID document has been verified</Label>
            </div>

            <div>
              <Label>ID Verification Notes</Label>
              <Textarea
                value={formData.identificationNotes}
                onChange={(e) => updateField("identificationNotes", e.target.value)}
                placeholder="Notes about ID verification..."
                rows={3}
              />
            </div>

            <div className="border rounded-lg p-4">
              <Label className="mb-2 block">Upload ID Document</Label>
              <div className="flex items-center gap-3">
                <Button variant="outline" size="sm">
                  <Upload className="w-4 h-4 mr-2" />
                  Choose File
                </Button>
                <span className="text-sm text-muted-foreground">PDF, JPG, PNG (max 5MB)</span>
              </div>
            </div>
          </div>
        );

      case "contact":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Email Address</Label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="student@email.com"
                />
              </div>
              <div>
                <Label>Primary Phone *</Label>
                <Input
                  value={formData.primaryPhone}
                  onChange={(e) => updateField("primaryPhone", e.target.value)}
                  placeholder="+27 XX XXX XXXX"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Secondary Phone</Label>
                <Input
                  value={formData.secondaryPhone}
                  onChange={(e) => updateField("secondaryPhone", e.target.value)}
                  placeholder="+27 XX XXX XXXX"
                />
              </div>
              <div>
                <Label>WhatsApp Number</Label>
                <Input
                  value={formData.whatsappNumber}
                  onChange={(e) => updateField("whatsappNumber", e.target.value)}
                  placeholder="+27 XX XXX XXXX"
                />
              </div>
            </div>
            <div>
              <Label>Physical Address *</Label>
              <Textarea
                value={formData.physicalAddress}
                onChange={(e) => updateField("physicalAddress", e.target.value)}
                placeholder="Street address"
                rows={2}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>City</Label>
                <Input
                  value={formData.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  placeholder="City"
                />
              </div>
              <div>
                <Label>Province/State</Label>
                <Select
                  value={formData.provinceState}
                  onValueChange={(v) => updateField("provinceState", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select province" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Eastern Cape">Eastern Cape</SelectItem>
                    <SelectItem value="Free State">Free State</SelectItem>
                    <SelectItem value="Gauteng">Gauteng</SelectItem>
                    <SelectItem value="KwaZulu-Natal">KwaZulu-Natal</SelectItem>
                    <SelectItem value="Limpopo">Limpopo</SelectItem>
                    <SelectItem value="Mpumalanga">Mpumalanga</SelectItem>
                    <SelectItem value="Northern Cape">Northern Cape</SelectItem>
                    <SelectItem value="North West">North West</SelectItem>
                    <SelectItem value="Western Cape">Western Cape</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Postal Code</Label>
                <Input
                  value={formData.postalCode}
                  onChange={(e) => updateField("postalCode", e.target.value)}
                  placeholder="0000"
                />
              </div>
            </div>
            <div>
              <Label>Postal Address (if different)</Label>
              <Textarea
                value={formData.postalAddress}
                onChange={(e) => updateField("postalAddress", e.target.value)}
                placeholder="PO Box or postal address"
                rows={2}
              />
            </div>
          </div>
        );

      case "academic":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Student Number</Label>
                <Input
                  value={formData.studentNumber}
                  onChange={(e) => updateField("studentNumber", e.target.value)}
                  placeholder="Auto-generated if blank"
                  disabled={isEditing}
                />
                <p className="text-xs text-muted-foreground mt-1">Leave blank to auto-generate</p>
              </div>
              <div>
                <Label>Admission Date *</Label>
                <Input
                  type="date"
                  value={formData.admissionDate}
                  onChange={(e) => updateField("admissionDate", e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Grade Level *</Label>
                <Select
                  value={formData.gradeLevel}
                  onValueChange={(v) => updateField("gradeLevel", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    {["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map(
                      (g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Class</Label>
                <Select value={formData.classId} onValueChange={(v) => updateField("classId", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A">Class A</SelectItem>
                    <SelectItem value="B">Class B</SelectItem>
                    <SelectItem value="C">Class C</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Academic Year</Label>
                <Input
                  value={formData.academicYear}
                  onChange={(e) => updateField("academicYear", e.target.value)}
                  placeholder="2024"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Enrollment Status</Label>
                <Select
                  value={formData.enrollmentStatus}
                  onValueChange={(v) => updateField("enrollmentStatus", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Withdrawn">Withdrawn</SelectItem>
                    <SelectItem value="Graduated">Graduated</SelectItem>
                    <SelectItem value="Suspended">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Previous School</Label>
                <Input
                  value={formData.previousSchool}
                  onChange={(e) => updateField("previousSchool", e.target.value)}
                  placeholder="Name of previous school"
                />
              </div>
            </div>
          </div>
        );

      case "health":
        return (
          <div className="space-y-4">
            <div className="bg-muted/50 rounded-lg p-4 mb-4">
              <p className="text-sm text-muted-foreground">
                Health information is kept confidential and shared only with authorized school health
                staff.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Blood Type</Label>
                <Select value={formData.bloodType} onValueChange={(v) => updateField("bloodType", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select blood type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A+">A+</SelectItem>
                    <SelectItem value="A-">A-</SelectItem>
                    <SelectItem value="B+">B+</SelectItem>
                    <SelectItem value="B-">B-</SelectItem>
                    <SelectItem value="AB+">AB+</SelectItem>
                    <SelectItem value="AB-">AB-</SelectItem>
                    <SelectItem value="O+">O+</SelectItem>
                    <SelectItem value="O-">O-</SelectItem>
                    <SelectItem value="Unknown">Unknown</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Medical Aid</Label>
                <Input
                  value={formData.medicalAidName}
                  onChange={(e) => updateField("medicalAidName", e.target.value)}
                  placeholder="Medical aid provider"
                />
              </div>
            </div>
            <div>
              <Label>Medical Aid Number</Label>
              <Input
                value={formData.medicalAidNumber}
                onChange={(e) => updateField("medicalAidNumber", e.target.value)}
                placeholder="Membership number"
              />
            </div>
            <div>
              <Label>Medical Conditions</Label>
              <Textarea
                value={formData.medicalConditions}
                onChange={(e) => updateField("medicalConditions", e.target.value)}
                placeholder="List any medical conditions (e.g., asthma, epilepsy, diabetes)..."
                rows={3}
              />
            </div>
            <div>
              <Label>Allergies</Label>
              <Textarea
                value={formData.allergies}
                onChange={(e) => updateField("allergies", e.target.value)}
                placeholder="List any allergies (food, medication, environmental)..."
                rows={2}
              />
            </div>
            <div>
              <Label>Chronic Illnesses</Label>
              <Textarea
                value={formData.chronicIllnesses}
                onChange={(e) => updateField("chronicIllnesses", e.target.value)}
                placeholder="Any chronic conditions requiring ongoing treatment..."
                rows={2}
              />
            </div>
            <div>
              <Label>Medication Required</Label>
              <Textarea
                value={formData.medicationRequired}
                onChange={(e) => updateField("medicationRequired", e.target.value)}
                placeholder="List any regular medications..."
                rows={2}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Doctor Name</Label>
                <Input
                  value={formData.doctorName}
                  onChange={(e) => updateField("doctorName", e.target.value)}
                  placeholder="Family doctor"
                />
              </div>
              <div>
                <Label>Doctor Contact</Label>
                <Input
                  value={formData.doctorContact}
                  onChange={(e) => updateField("doctorContact", e.target.value)}
                  placeholder="+27 XX XXX XXXX"
                />
              </div>
            </div>
            <div>
              <Label>Emergency Medical Notes</Label>
              <Textarea
                value={formData.emergencyNotes}
                onChange={(e) => updateField("emergencyNotes", e.target.value)}
                placeholder="Any critical information for emergencies..."
                rows={2}
              />
            </div>
          </div>
        );

      case "guardians":
        return (
          <div className="space-y-4">
            <div className="bg-muted/50 rounded-lg p-4 mb-4">
              <p className="text-sm text-muted-foreground">
                Link parents/guardians to this student. You can add multiple guardians with different
                relationships.
              </p>
            </div>
            <div>
              <Label>Primary Guardian</Label>
              <Select
                value={formData.primaryGuardianId}
                onValueChange={(v) => updateField("primaryGuardianId", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select primary guardian" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="P001">Mary Johnson (Mother)</SelectItem>
                  <SelectItem value="P002">Robert Johnson (Father)</SelectItem>
                  <SelectItem value="new">+ Add New Guardian</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Secondary Guardian</Label>
              <Select
                value={formData.secondaryGuardianId}
                onValueChange={(v) => updateField("secondaryGuardianId", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select secondary guardian (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="P001">Mary Johnson (Mother)</SelectItem>
                  <SelectItem value="P002">Robert Johnson (Father)</SelectItem>
                  <SelectItem value="new">+ Add New Guardian</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Custody Notes</Label>
              <Textarea
                value={formData.custodyNotes}
                onChange={(e) => updateField("custodyNotes", e.target.value)}
                placeholder="Any custody arrangements or notes..."
                rows={2}
              />
            </div>
            <div>
              <Label>Pickup Permissions</Label>
              <Textarea
                value={formData.pickupPermissions}
                onChange={(e) => updateField("pickupPermissions", e.target.value)}
                placeholder="Who is authorized to pick up the student..."
                rows={2}
              />
            </div>
            <div>
              <Label>Legal Restrictions</Label>
              <Textarea
                value={formData.legalRestrictions}
                onChange={(e) => updateField("legalRestrictions", e.target.value)}
                placeholder="Any legal restrictions regarding custody or contact..."
                rows={2}
              />
            </div>
          </div>
        );

      case "transport":
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <Checkbox
                id="transport"
                checked={formData.transportRequired}
                onCheckedChange={(c) => updateField("transportRequired", c)}
              />
              <Label htmlFor="transport">Student requires school transport</Label>
            </div>

            {formData.transportRequired && (
              <div>
                <Label>Transport Route</Label>
                <Select
                  value={formData.transportRouteId}
                  onValueChange={(v) => updateField("transportRouteId", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select route" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="R001">Route 1 - Northern Suburbs</SelectItem>
                    <SelectItem value="R002">Route 2 - Southern Suburbs</SelectItem>
                    <SelectItem value="R003">Route 3 - City Center</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="border-t pt-4 mt-4">
              <div className="flex items-center gap-2 mb-4">
                <Checkbox
                  id="hostel"
                  checked={formData.hostelResident}
                  onCheckedChange={(c) => updateField("hostelResident", c)}
                />
                <Label htmlFor="hostel">Student is a hostel/boarding resident</Label>
              </div>

              {formData.hostelResident && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Hostel Name</Label>
                      <Input
                        value={formData.hostelName}
                        onChange={(e) => updateField("hostelName", e.target.value)}
                        placeholder="Hostel name"
                      />
                    </div>
                    <div>
                      <Label>Dorm/Room</Label>
                      <Input
                        value={formData.dormRoom}
                        onChange={(e) => updateField("dormRoom", e.target.value)}
                        placeholder="Room number"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Boarding Status</Label>
                    <Select
                      value={formData.boardingStatus}
                      onValueChange={(v) => updateField("boardingStatus", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Full Boarding">Full Boarding (7 days)</SelectItem>
                        <SelectItem value="Weekly Boarding">Weekly Boarding (Mon-Fri)</SelectItem>
                        <SelectItem value="Occasional">Occasional Boarding</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case "documents":
        return (
          <div className="space-y-4">
            <div className="bg-muted/50 rounded-lg p-4 mb-4">
              <p className="text-sm text-muted-foreground">
                Upload required documents. Missing documents will flag the student for follow-up.
              </p>
            </div>

            {[
              { key: "birthCertificateUploaded", label: "Birth Certificate", required: true },
              { key: "idOrPassportUploaded", label: "ID or Passport Copy", required: true },
              { key: "previousSchoolReportUploaded", label: "Previous School Report", required: false },
              { key: "transferLetterUploaded", label: "Transfer Letter", required: false },
              { key: "medicalRecordsUploaded", label: "Medical Records", required: false },
            ].map((doc) => (
              <div
                key={doc.key}
                className="flex items-center justify-between p-4 border rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <span className="font-medium">{doc.label}</span>
                    {doc.required && <span className="text-destructive ml-1">*</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {formData[doc.key as keyof StudentFormData] ? (
                    <Badge className="bg-success/10 text-success">Uploaded</Badge>
                  ) : (
                    <Button variant="outline" size="sm">
                      <Upload className="w-4 h-4 mr-2" />
                      Upload
                    </Button>
                  )}
                </div>
              </div>
            ))}

            <div className="border-t pt-4 mt-4">
              <div>
                <Label>Additional Notes</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  placeholder="Any additional notes about this student..."
                  rows={3}
                />
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <Card className="w-full">
      <CardContent className="p-6 space-y-6">
        {/* Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Step {currentStep + 1} of {steps.length}
            </span>
            <span className="font-medium">{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Step Indicators */}
        <div className="flex items-center justify-between overflow-x-auto pb-2">
          {steps.map((step, index) => {
            const isCompleted = completedSteps.has(index);
            const isSkipped = skippedSteps.has(index);
            const isCurrent = index === currentStep;
            const StepIcon = step.icon;

            return (
              <button
                key={step.id}
                onClick={() => goToStep(index)}
                className="flex flex-col items-center gap-1 px-2 min-w-[60px] transition-all"
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                    isCurrent
                      ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2"
                      : isCompleted
                      ? "bg-success text-success-foreground"
                      : isSkipped
                      ? "bg-warning/20 text-warning border border-warning"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {isCompleted && !isCurrent ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <StepIcon className="w-4 h-4" />
                  )}
                </div>
                <span
                  className={`text-xs text-center line-clamp-1 ${
                    isCurrent ? "text-foreground font-medium" : "text-muted-foreground"
                  }`}
                >
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Step Header */}
        <div className="border-b pb-4">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            {(() => {
              const StepIcon = steps[currentStep].icon;
              return <StepIcon className="w-5 h-5" />;
            })()}
            {steps[currentStep].title}
          </h3>
          <p className="text-sm text-muted-foreground">{steps[currentStep].description}</p>
        </div>

        {/* Step Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="min-h-[300px]"
          >
            {renderStepContent()}
          </motion.div>
        </AnimatePresence>

        {/* Navigation */}
        <div className="flex items-center justify-between pt-4 border-t">
          <div className="flex gap-2">
            {onCancel && (
              <Button variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button variant="outline" onClick={handleBack} disabled={isFirstStep}>
              <ChevronLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </div>

          <div className="flex gap-2">
            {!isLastStep && (
              <Button variant="ghost" onClick={handleSkip}>
                Skip
              </Button>
            )}
            <Button variant="gold" onClick={handleNext}>
              {isLastStep ? (
                <>
                  <Check className="w-4 h-4 mr-1" />
                  {isEditing ? "Save Changes" : "Enroll Student"}
                </>
              ) : (
                <>
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default StudentFormWizard;
