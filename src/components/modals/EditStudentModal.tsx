import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FormField } from "@/components/ui/form-field";
import { useFormValidation, emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";

interface Student {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  grade: string;
  class: string;
  status: "active" | "inactive" | "suspended";
  admissionDate: string;
  parentName: string;
  address: string;
}

interface EditStudentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: Student | null;
  onSave: (student: Student) => Promise<void>;
}

const validationRules = {
  firstName: { required: true, minLength: 2, maxLength: 50 },
  lastName: { required: true, minLength: 2, maxLength: 50 },
  email: { required: true, pattern: emailPattern },
  phone: { pattern: phonePattern },
  grade: { required: true },
};

export const EditStudentModal = ({
  open,
  onOpenChange,
  student,
  onSave,
}: EditStudentModalProps) => {
  const [formData, setFormData] = useState<Partial<Student>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { validateFieldOnChange, handleBlur, validateAll, clearErrors, getFieldError } = 
    useFormValidation<Partial<Student>>(validationRules);

  useEffect(() => {
    if (student) {
      setFormData({
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        email: student.email,
        phone: student.phone,
        grade: student.grade,
        class: student.class,
        status: student.status,
        admissionDate: student.admissionDate,
        parentName: student.parentName,
        address: student.address,
      });
      clearErrors();
    }
  }, [student, clearErrors]);

  const handleChange = (field: keyof Student, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    validateFieldOnChange(field, value);
  };

  const handleFieldBlur = (field: keyof Student) => {
    handleBlur(field, formData[field]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;

    if (!validateAll(formData)) {
      toast({
        title: "Validation Error",
        description: "Please fix the errors in the form before submitting.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        ...student,
        ...formData,
      } as Student);
      toast({
        title: "Student Updated",
        description: `${formData.firstName} ${formData.lastName}'s record has been updated.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update student. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!student) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Edit Student: {student.firstName} {student.lastName}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <FormField label="First Name" htmlFor="firstName" error={getFieldError("firstName")} required>
              <Input
                id="firstName"
                value={formData.firstName || ""}
                onChange={(e) => handleChange("firstName", e.target.value)}
                onBlur={() => handleFieldBlur("firstName")}
                className={cn(getFieldError("firstName") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Last Name" htmlFor="lastName" error={getFieldError("lastName")} required>
              <Input
                id="lastName"
                value={formData.lastName || ""}
                onChange={(e) => handleChange("lastName", e.target.value)}
                onBlur={() => handleFieldBlur("lastName")}
                className={cn(getFieldError("lastName") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Email" htmlFor="email" error={getFieldError("email")} required>
              <Input
                id="email"
                type="email"
                value={formData.email || ""}
                onChange={(e) => handleChange("email", e.target.value)}
                onBlur={() => handleFieldBlur("email")}
                className={cn(getFieldError("email") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Phone" htmlFor="phone" error={getFieldError("phone")}>
              <Input
                id="phone"
                value={formData.phone || ""}
                onChange={(e) => handleChange("phone", e.target.value)}
                onBlur={() => handleFieldBlur("phone")}
                className={cn(getFieldError("phone") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Grade" htmlFor="grade" error={getFieldError("grade")} required>
              <Select
                value={formData.grade || ""}
                onValueChange={(value) => handleChange("grade", value)}
              >
                <SelectTrigger className={cn(getFieldError("grade") && "border-destructive focus-visible:ring-destructive")}>
                  <SelectValue placeholder="Select grade" />
                </SelectTrigger>
                <SelectContent>
                  {["Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"].map((grade) => (
                    <SelectItem key={grade} value={grade}>
                      {grade}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Class" htmlFor="class">
              <Input
                id="class"
                value={formData.class || ""}
                onChange={(e) => handleChange("class", e.target.value)}
              />
            </FormField>

            <FormField label="Status" htmlFor="status">
              <Select
                value={formData.status || "active"}
                onValueChange={(value) => handleChange("status", value as Student["status"])}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Admission Date" htmlFor="admissionDate">
              <Input
                id="admissionDate"
                type="date"
                value={formData.admissionDate || ""}
                onChange={(e) => handleChange("admissionDate", e.target.value)}
              />
            </FormField>

            <FormField label="Parent/Guardian Name" htmlFor="parentName" className="md:col-span-2">
              <Input
                id="parentName"
                value={formData.parentName || ""}
                onChange={(e) => handleChange("parentName", e.target.value)}
              />
            </FormField>

            <FormField label="Address" htmlFor="address" className="md:col-span-2">
              <Textarea
                id="address"
                value={formData.address || ""}
                onChange={(e) => handleChange("address", e.target.value)}
                rows={2}
              />
            </FormField>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gold" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
