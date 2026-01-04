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
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FormField } from "@/components/ui/form-field";
import { useFormValidation, emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";

interface Teacher {
  id: string;
  employee_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  qualification: string;
  specialization: string;
  experience_years: number;
  salary: number;
  status: "active" | "inactive" | "on_leave";
  hire_date: string;
}

interface EditTeacherModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacher: Teacher | null;
  onSave: (teacher: Teacher) => Promise<void>;
}

const validationRules = {
  first_name: { required: true, minLength: 2, maxLength: 50 },
  last_name: { required: true, minLength: 2, maxLength: 50 },
  email: { required: true, pattern: emailPattern },
  phone: { pattern: phonePattern },
  experience_years: {
    custom: (value: string | number | boolean) => {
      const num = typeof value === 'number' ? value : parseFloat(String(value));
      if (isNaN(num) || num < 0) return "Experience must be a positive number";
      if (num > 60) return "Experience cannot exceed 60 years";
      return null;
    }
  },
  salary: {
    custom: (value: string | number | boolean) => {
      const num = typeof value === 'number' ? value : parseFloat(String(value));
      if (isNaN(num) || num < 0) return "Salary must be a positive number";
      return null;
    }
  },
};

export const EditTeacherModal = ({
  open,
  onOpenChange,
  teacher,
  onSave,
}: EditTeacherModalProps) => {
  const [formData, setFormData] = useState<Partial<Teacher>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { validateFieldOnChange, handleBlur, validateAll, clearErrors, getFieldError } = 
    useFormValidation<Partial<Teacher>>(validationRules);

  useEffect(() => {
    if (teacher) {
      setFormData({
        id: teacher.id,
        employee_id: teacher.employee_id,
        first_name: teacher.first_name,
        last_name: teacher.last_name,
        email: teacher.email,
        phone: teacher.phone,
        qualification: teacher.qualification,
        specialization: teacher.specialization,
        experience_years: teacher.experience_years,
        salary: teacher.salary,
        status: teacher.status,
        hire_date: teacher.hire_date,
      });
      clearErrors();
    }
  }, [teacher, clearErrors]);

  const handleChange = (field: keyof Teacher, value: string | number) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    validateFieldOnChange(field, value);
  };

  const handleFieldBlur = (field: keyof Teacher) => {
    handleBlur(field, formData[field]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacher) return;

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
        ...teacher,
        ...formData,
      } as Teacher);
      toast({
        title: "Teacher Updated",
        description: `${formData.first_name} ${formData.last_name}'s record has been updated.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update teacher. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!teacher) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Edit Teacher: {teacher.first_name} {teacher.last_name}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <FormField label="First Name" htmlFor="first_name" error={getFieldError("first_name")} required>
              <Input
                id="first_name"
                value={formData.first_name || ""}
                onChange={(e) => handleChange("first_name", e.target.value)}
                onBlur={() => handleFieldBlur("first_name")}
                className={cn(getFieldError("first_name") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Last Name" htmlFor="last_name" error={getFieldError("last_name")} required>
              <Input
                id="last_name"
                value={formData.last_name || ""}
                onChange={(e) => handleChange("last_name", e.target.value)}
                onBlur={() => handleFieldBlur("last_name")}
                className={cn(getFieldError("last_name") && "border-destructive focus-visible:ring-destructive")}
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

            <FormField label="Qualification" htmlFor="qualification">
              <Select
                value={formData.qualification || ""}
                onValueChange={(value) => handleChange("qualification", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select qualification" />
                </SelectTrigger>
                <SelectContent>
                  {["Bachelor's Degree", "Master's Degree", "PhD", "Diploma"].map((qual) => (
                    <SelectItem key={qual} value={qual}>
                      {qual}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Specialization" htmlFor="specialization">
              <Input
                id="specialization"
                value={formData.specialization || ""}
                onChange={(e) => handleChange("specialization", e.target.value)}
              />
            </FormField>

            <FormField label="Experience (Years)" htmlFor="experience_years" error={getFieldError("experience_years")}>
              <Input
                id="experience_years"
                type="number"
                min="0"
                value={formData.experience_years || 0}
                onChange={(e) => handleChange("experience_years", parseInt(e.target.value) || 0)}
                onBlur={() => handleFieldBlur("experience_years")}
                className={cn(getFieldError("experience_years") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Salary" htmlFor="salary" error={getFieldError("salary")}>
              <Input
                id="salary"
                type="number"
                min="0"
                value={formData.salary || 0}
                onChange={(e) => handleChange("salary", parseInt(e.target.value) || 0)}
                onBlur={() => handleFieldBlur("salary")}
                className={cn(getFieldError("salary") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Status" htmlFor="status">
              <Select
                value={formData.status || "active"}
                onValueChange={(value) => handleChange("status", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="on_leave">On Leave</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Hire Date" htmlFor="hire_date">
              <Input
                id="hire_date"
                type="date"
                value={formData.hire_date || ""}
                onChange={(e) => handleChange("hire_date", e.target.value)}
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
