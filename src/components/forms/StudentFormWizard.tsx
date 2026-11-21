import { useState, useCallback } from "react";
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
import { useFormValidation, emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { testDataGenerators } from "@/lib/testData";

interface StudentFormData {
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
  identificationType: string;
  saIdNumber: string;
  passportNumber: string;
  passportCountry: string;
  birthCertificateNumber: string;
  identificationVerified: boolean;
  identificationNotes: string;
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
  studentNumber: string;
  admissionDate: string;
  gradeLevel: string;
  classId: string;
  academicYear: string;
  enrollmentStatus: string;
  previousSchool: string;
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
  primaryGuardianId: string;
  secondaryGuardianId: string;
  custodyNotes: string;
  pickupPermissions: string;
  legalRestrictions: string;
  transportRequired: boolean;
  transportRouteId: string;
  hostelResident: boolean;
  hostelName: string;
  dormRoom: string;
  boardingStatus: string;
  birthCertificateUploaded: boolean;
  idOrPassportUploaded: boolean;
  previousSchoolReportUploaded: boolean;
  transferLetterUploaded: boolean;
  medicalRecordsUploaded: boolean;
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

// Step-specific validation rules
const stepValidationRules: Record<string, Record<string, import('@/hooks/useFormValidation').ValidationRule>> = {
  identity: {
    firstName: { required: true, minLength: 2, maxLength: 50 },
    lastName: { required: true, minLength: 2, maxLength: 50 },
    dateOfBirth: { required: true },
  },
  identification: {},
  contact: {
    email: { pattern: emailPattern },
    primaryPhone: { pattern: phonePattern },
  },
  academic: {
    gradeLevel: { required: true },
  },
  health: {},
  guardians: {},
  transport: {},
  documents: {},
};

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
  const [stepErrors, setStepErrors] = useState<Record<string, string | null>>({});

  const currentStepId = steps[currentStep].id;
  const { validateFieldOnChange, handleBlur, validateAll, clearErrors, getFieldError } = 
    useFormValidation<Partial<StudentFormData>>(stepValidationRules[currentStepId] || {});

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;

  const populateTestData = () => {
    const testData = testDataGenerators.generateStudentData();
    setFormData(prev => ({ ...prev, ...testData }));
    toast.success('Form populated with test data');
  };

  const updateField = <K extends keyof StudentFormData>(field: K, value: StudentFormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    validateFieldOnChange(field, value);
    // Clear step error when user starts typing
    if (stepErrors[field]) {
      setStepErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const handleFieldBlur = (field: keyof StudentFormData) => {
    handleBlur(field, formData[field]);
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
        } else if (formData.lastName.length < 2) {
          errors.lastName = "Last name must be at least 2 characters";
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
        if (formData.email && !emailPattern.test(formData.email)) {
          errors.email = "Invalid email address";
          isValid = false;
        }
        if (formData.primaryPhone && !phonePattern.test(formData.primaryPhone)) {
          errors.primaryPhone = "Invalid phone number";
          isValid = false;
        }
        break;
      case "academic":
        if (!formData.gradeLevel) {
          errors.gradeLevel = "Grade level is required";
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
    if (!validateCurrentStep()) {
      return;
    }
    
    setCompletedSteps((prev) => new Set(prev).add(currentStep));
    clearErrors();
    
    if (isLastStep) {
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
      clearErrors();
      setStepErrors({});
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    setSkippedSteps((prev) => new Set(prev).add(currentStep));
    clearErrors();
    setStepErrors({});
    if (!isLastStep) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const goToStep = (index: number) => {
    if (index <= currentStep || completedSteps.has(index - 1)) {
      clearErrors();
      setStepErrors({});
      setCurrentStep(index);
    }
  };

  const getError = (field: string): string | null => {
    return stepErrors[field] || getFieldError(field);
  };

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
                  onBlur={() => handleFieldBlur("firstName")}
                  className={cn(getError("firstName") && "border-destructive")}
                  placeholder="First name"
                />
              </FormField>
              <FormField label="Middle Name" htmlFor="middleName">
                <Input
                  id="middleName"
                  value={formData.middleName}
                  onChange={(e) => updateField("middleName", e.target.value)}
                  placeholder="Middle name"
                />
              </FormField>
              <FormField label="Last Name" htmlFor="lastName" error={getError("lastName")} required>
                <Input
                  id="lastName"
                  value={formData.lastName}
                  onChange={(e) => updateField("lastName", e.target.value)}
                  onBlur={() => handleFieldBlur("lastName")}
                  className={cn(getError("lastName") && "border-destructive")}
                  placeholder="Last name"
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Preferred Name" htmlFor="preferredName">
                <Input
                  id="preferredName"
                  value={formData.preferredName}
                  onChange={(e) => updateField("preferredName", e.target.value)}
                  placeholder="Nickname or preferred name"
                />
              </FormField>
              <FormField label="Gender" htmlFor="gender">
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
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Date of Birth" htmlFor="dateOfBirth" error={getError("dateOfBirth")} required>
                <Input
                  id="dateOfBirth"
                  type="date"
                  value={formData.dateOfBirth}
                  onChange={(e) => updateField("dateOfBirth", e.target.value)}
                  onBlur={() => handleFieldBlur("dateOfBirth")}
                  className={cn(getError("dateOfBirth") && "border-destructive")}
                />
              </FormField>
              <FormField label="Place of Birth" htmlFor="placeOfBirth">
                <Input
                  id="placeOfBirth"
                  value={formData.placeOfBirth}
                  onChange={(e) => updateField("placeOfBirth", e.target.value)}
                  placeholder="City, Country"
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Nationality" htmlFor="nationality">
                <Input
                  id="nationality"
                  value={formData.nationality}
                  onChange={(e) => updateField("nationality", e.target.value)}
                  placeholder="Nationality"
                />
              </FormField>
              <FormField label="Citizenship Status" htmlFor="citizenshipStatus">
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
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Home Language" htmlFor="homeLanguage">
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
              </FormField>
              <FormField label="Religion (Optional)" htmlFor="religion">
                <Input
                  id="religion"
                  value={formData.religion}
                  onChange={(e) => updateField("religion", e.target.value)}
                  placeholder="Religion"
                />
              </FormField>
            </div>
          </div>
        );

      case "identification":
        return (
          <div className="space-y-4">
            <FormField label="Identification Type" htmlFor="identificationType">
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
            </FormField>

            {formData.identificationType === "SA_ID" && (
              <FormField label="SA ID Number" htmlFor="saIdNumber" error={getError("saIdNumber")} required>
                <Input
                  id="saIdNumber"
                  value={formData.saIdNumber}
                  onChange={(e) => updateField("saIdNumber", e.target.value)}
                  onBlur={() => handleFieldBlur("saIdNumber")}
                  className={cn(getError("saIdNumber") && "border-destructive")}
                  placeholder="13-digit SA ID number"
                  maxLength={13}
                />
              </FormField>
            )}

            {formData.identificationType === "Passport" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label="Passport Number" htmlFor="passportNumber" error={getError("passportNumber")} required>
                  <Input
                    id="passportNumber"
                    value={formData.passportNumber}
                    onChange={(e) => updateField("passportNumber", e.target.value)}
                    onBlur={() => handleFieldBlur("passportNumber")}
                    className={cn(getError("passportNumber") && "border-destructive")}
                    placeholder="Passport number"
                  />
                </FormField>
                <FormField label="Passport Country" htmlFor="passportCountry" error={getError("passportCountry")} required>
                  <Input
                    id="passportCountry"
                    value={formData.passportCountry}
                    onChange={(e) => updateField("passportCountry", e.target.value)}
                    onBlur={() => handleFieldBlur("passportCountry")}
                    className={cn(getError("passportCountry") && "border-destructive")}
                    placeholder="Issuing country"
                  />
                </FormField>
              </div>
            )}

            {formData.identificationType === "Birth_Certificate" && (
              <FormField label="Birth Certificate Number" htmlFor="birthCertificateNumber">
                <Input
                  id="birthCertificateNumber"
                  value={formData.birthCertificateNumber}
                  onChange={(e) => updateField("birthCertificateNumber", e.target.value)}
                  placeholder="Birth certificate number"
                />
              </FormField>
            )}

            {formData.identificationType === "None" && (
              <div className="bg-warning/10 border border-warning/20 rounded-lg p-4">
                <div className="flex items-center gap-2 text-warning">
                  <AlertCircle className="w-5 h-5" />
                  <span className="font-medium">System ID will be generated</span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  A unique system identifier will be created for this student.
                </p>
              </div>
            )}

            <FormField label="Identification Notes" htmlFor="identificationNotes">
              <Textarea
                id="identificationNotes"
                value={formData.identificationNotes}
                onChange={(e) => updateField("identificationNotes", e.target.value)}
                placeholder="Any notes about identification documents..."
                rows={2}
              />
            </FormField>
          </div>
        );

      case "contact":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Email" htmlFor="email" error={getError("email")}>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  onBlur={() => handleFieldBlur("email")}
                  className={cn(getError("email") && "border-destructive")}
                  placeholder="student@email.com"
                />
              </FormField>
              <FormField label="Primary Phone" htmlFor="primaryPhone" error={getError("primaryPhone")}>
                <Input
                  id="primaryPhone"
                  value={formData.primaryPhone}
                  onChange={(e) => updateField("primaryPhone", e.target.value)}
                  onBlur={() => handleFieldBlur("primaryPhone")}
                  className={cn(getError("primaryPhone") && "border-destructive")}
                  placeholder="+27 XX XXX XXXX"
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Secondary Phone" htmlFor="secondaryPhone">
                <Input
                  id="secondaryPhone"
                  value={formData.secondaryPhone}
                  onChange={(e) => updateField("secondaryPhone", e.target.value)}
                />
              </FormField>
              <FormField label="WhatsApp Number" htmlFor="whatsappNumber">
                <Input
                  id="whatsappNumber"
                  value={formData.whatsappNumber}
                  onChange={(e) => updateField("whatsappNumber", e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Physical Address" htmlFor="physicalAddress">
              <Textarea
                id="physicalAddress"
                value={formData.physicalAddress}
                onChange={(e) => updateField("physicalAddress", e.target.value)}
                rows={2}
              />
            </FormField>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField label="City" htmlFor="city">
                <Input
                  id="city"
                  value={formData.city}
                  onChange={(e) => updateField("city", e.target.value)}
                />
              </FormField>
              <FormField label="Province/State" htmlFor="provinceState">
                <Input
                  id="provinceState"
                  value={formData.provinceState}
                  onChange={(e) => updateField("provinceState", e.target.value)}
                />
              </FormField>
              <FormField label="Postal Code" htmlFor="postalCode">
                <Input
                  id="postalCode"
                  value={formData.postalCode}
                  onChange={(e) => updateField("postalCode", e.target.value)}
                />
              </FormField>
            </div>
          </div>
        );

      case "academic":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Student Number" htmlFor="studentNumber">
                <Input
                  id="studentNumber"
                  value={formData.studentNumber}
                  onChange={(e) => updateField("studentNumber", e.target.value)}
                  placeholder="Auto-generated if left blank"
                  disabled={isEditing}
                />
              </FormField>
              <FormField label="Admission Date" htmlFor="admissionDate">
                <Input
                  id="admissionDate"
                  type="date"
                  value={formData.admissionDate}
                  onChange={(e) => updateField("admissionDate", e.target.value)}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Grade Level" htmlFor="gradeLevel" error={getError("gradeLevel")} required>
                <Select
                  value={formData.gradeLevel}
                  onValueChange={(v) => updateField("gradeLevel", v)}
                >
                  <SelectTrigger className={cn(getError("gradeLevel") && "border-destructive")}>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    {["Grade R", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map((g) => (
                      <SelectItem key={g} value={g}>{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Enrollment Status" htmlFor="enrollmentStatus">
                <Select
                  value={formData.enrollmentStatus}
                  onValueChange={(v) => updateField("enrollmentStatus", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Withdrawn">Withdrawn</SelectItem>
                    <SelectItem value="Graduated">Graduated</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <FormField label="Previous School" htmlFor="previousSchool">
              <Input
                id="previousSchool"
                value={formData.previousSchool}
                onChange={(e) => updateField("previousSchool", e.target.value)}
                placeholder="Name of previous school"
              />
            </FormField>
          </div>
        );

      case "health":
        return (
          <div className="space-y-4">
            <FormField label="Medical Conditions" htmlFor="medicalConditions">
              <Textarea
                id="medicalConditions"
                value={formData.medicalConditions}
                onChange={(e) => updateField("medicalConditions", e.target.value)}
                placeholder="List any medical conditions..."
                rows={2}
              />
            </FormField>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Allergies" htmlFor="allergies">
                <Input
                  id="allergies"
                  value={formData.allergies}
                  onChange={(e) => updateField("allergies", e.target.value)}
                  placeholder="Food, medication, environmental..."
                />
              </FormField>
              <FormField label="Blood Type" htmlFor="bloodType">
                <Select
                  value={formData.bloodType}
                  onValueChange={(v) => updateField("bloodType", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"].map((bt) => (
                      <SelectItem key={bt} value={bt}>{bt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Doctor Name" htmlFor="doctorName">
                <Input
                  id="doctorName"
                  value={formData.doctorName}
                  onChange={(e) => updateField("doctorName", e.target.value)}
                />
              </FormField>
              <FormField label="Doctor Contact" htmlFor="doctorContact">
                <Input
                  id="doctorContact"
                  value={formData.doctorContact}
                  onChange={(e) => updateField("doctorContact", e.target.value)}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Medical Aid Name" htmlFor="medicalAidName">
                <Input
                  id="medicalAidName"
                  value={formData.medicalAidName}
                  onChange={(e) => updateField("medicalAidName", e.target.value)}
                />
              </FormField>
              <FormField label="Medical Aid Number" htmlFor="medicalAidNumber">
                <Input
                  id="medicalAidNumber"
                  value={formData.medicalAidNumber}
                  onChange={(e) => updateField("medicalAidNumber", e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Emergency Notes" htmlFor="emergencyNotes">
              <Textarea
                id="emergencyNotes"
                value={formData.emergencyNotes}
                onChange={(e) => updateField("emergencyNotes", e.target.value)}
                placeholder="Special instructions for emergencies..."
                rows={2}
              />
            </FormField>
          </div>
        );

      case "guardians":
        return (
          <div className="space-y-4">
            <div className="bg-muted/50 rounded-lg p-4">
              <p className="text-sm text-muted-foreground">
                Link parents/guardians after creating the student record. You can add guardians from the Parents module.
              </p>
            </div>
            <FormField label="Custody Notes" htmlFor="custodyNotes">
              <Textarea
                id="custodyNotes"
                value={formData.custodyNotes}
                onChange={(e) => updateField("custodyNotes", e.target.value)}
                placeholder="Any custody arrangements or notes..."
                rows={2}
              />
            </FormField>
            <FormField label="Pickup Permissions" htmlFor="pickupPermissions">
              <Textarea
                id="pickupPermissions"
                value={formData.pickupPermissions}
                onChange={(e) => updateField("pickupPermissions", e.target.value)}
                placeholder="Who is authorized to pick up this student..."
                rows={2}
              />
            </FormField>
            <FormField label="Legal Restrictions" htmlFor="legalRestrictions">
              <Textarea
                id="legalRestrictions"
                value={formData.legalRestrictions}
                onChange={(e) => updateField("legalRestrictions", e.target.value)}
                placeholder="Any legal restrictions or court orders..."
                rows={2}
              />
            </FormField>
          </div>
        );

      case "transport":
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-4 border rounded-lg">
              <Checkbox
                id="transportRequired"
                checked={formData.transportRequired}
                onCheckedChange={(c) => updateField("transportRequired", c === true)}
              />
              <Label htmlFor="transportRequired">Requires school transport</Label>
            </div>
            {formData.transportRequired && (
              <FormField label="Transport Route" htmlFor="transportRouteId">
                <Select
                  value={formData.transportRouteId}
                  onValueChange={(v) => updateField("transportRouteId", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select route" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="route1">Route 1 - Northern Suburbs</SelectItem>
                    <SelectItem value="route2">Route 2 - Southern Areas</SelectItem>
                    <SelectItem value="route3">Route 3 - Eastern Districts</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            )}
            <div className="flex items-center gap-3 p-4 border rounded-lg">
              <Checkbox
                id="hostelResident"
                checked={formData.hostelResident}
                onCheckedChange={(c) => updateField("hostelResident", c === true)}
              />
              <Label htmlFor="hostelResident">Hostel/Boarding resident</Label>
            </div>
            {formData.hostelResident && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label="Hostel Name" htmlFor="hostelName">
                  <Input
                    id="hostelName"
                    value={formData.hostelName}
                    onChange={(e) => updateField("hostelName", e.target.value)}
                  />
                </FormField>
                <FormField label="Dorm/Room" htmlFor="dormRoom">
                  <Input
                    id="dormRoom"
                    value={formData.dormRoom}
                    onChange={(e) => updateField("dormRoom", e.target.value)}
                  />
                </FormField>
              </div>
            )}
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
              { key: "birthCertificateUploaded", label: "Birth Certificate", required: false },
              { key: "idOrPassportUploaded", label: "ID / Passport", required: false },
              { key: "previousSchoolReportUploaded", label: "Previous School Report", required: false },
              { key: "transferLetterUploaded", label: "Transfer Letter", required: false },
              { key: "medicalRecordsUploaded", label: "Medical Records", required: false },
            ].map((doc) => (
              <div key={doc.key} className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <span>{doc.label}</span>
                    {!doc.required && <Badge variant="outline" className="ml-2 text-xs bg-green-50 text-green-700">Optional</Badge>}
                  </div>
                </div>
                <Button variant="outline" size="sm">
                  <Upload className="w-4 h-4 mr-2" />
                  Upload
                </Button>
              </div>
            ))}
            <FormField label="Additional Notes" htmlFor="notes">
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder="Any additional notes about this student..."
                rows={3}
              />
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
        {/* Progress */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">
              Step {currentStep + 1} of {steps.length}
            </span>
            <span className="font-medium">{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Step indicators */}
        <div className="flex justify-between overflow-x-auto pb-2">
          {steps.map((step, index) => {
            const isCurrent = index === currentStep;
            const isCompleted = completedSteps.has(index);
            const isSkipped = skippedSteps.has(index);
            const StepIcon = step.icon;

            return (
              <button
                key={step.id}
                onClick={() => goToStep(index)}
                className="flex flex-col items-center gap-1 px-2 min-w-[60px]"
                disabled={index > currentStep && !completedSteps.has(index - 1)}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isCurrent
                      ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2"
                      : isCompleted
                      ? "bg-success text-success-foreground"
                      : isSkipped
                      ? "bg-warning/20 text-warning"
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
                  className={`text-xs ${
                    isCurrent ? "font-medium" : "text-muted-foreground"
                  }`}
                >
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Step content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="min-h-[300px]"
          >
            {renderStepContent()}
          </motion.div>
        </AnimatePresence>

        {/* Navigation */}
        <div className="flex justify-between pt-4 border-t">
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
            <Button 
              variant="secondary" 
              onClick={populateTestData}
              title="Auto-fill form with test data"
              className="text-xs"
            >
              🧪 Fill Test Data
            </Button>
          </div>
          <div className="flex gap-2">
            {!["identity", "academic"].includes(steps[currentStep].id) && !isLastStep && (
              <Button variant="ghost" onClick={handleSkip}>
                Skip
              </Button>
            )}
            <Button variant="gold" onClick={handleNext}>
              {isLastStep ? (
                <>
                  <Check className="w-4 h-4 mr-1" />
                  {isEditing ? "Save Changes" : "Add Student"}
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
