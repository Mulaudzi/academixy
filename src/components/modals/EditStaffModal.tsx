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

interface Staff {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  department: string;
  date_of_birth: string;
  hire_date: string;
  salary: number;
  status: "active" | "inactive" | "on-leave";
  address: string;
}

interface EditStaffModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: Staff | null;
  onSave: (staff: Staff) => Promise<void>;
}

const departments = ["Administration", "Front Office", "Technology", "Finance", "Security", "Maintenance"];

const validationRules = {
  first_name: { required: true, minLength: 2, maxLength: 50 },
  last_name: { required: true, minLength: 2, maxLength: 50 },
  email: { required: true, pattern: emailPattern },
  phone: { pattern: phonePattern },
  role: { required: true, minLength: 2, maxLength: 50 },
  salary: {
    custom: (value: string | number | boolean) => {
      const num = typeof value === 'number' ? value : parseFloat(String(value));
      if (isNaN(num) || num < 0) return "Salary must be a positive number";
      return null;
    }
  },
  address: { maxLength: 500 },
};

export const EditStaffModal = ({
  open,
  onOpenChange,
  staff,
  onSave,
}: EditStaffModalProps) => {
  const [formData, setFormData] = useState<Partial<Staff>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { validateFieldOnChange, handleBlur, validateAll, clearErrors, getFieldError } = 
    useFormValidation<Partial<Staff>>(validationRules);

  useEffect(() => {
    if (staff) {
      setFormData({
        id: staff.id,
        first_name: staff.first_name,
        last_name: staff.last_name,
        email: staff.email,
        phone: staff.phone,
        role: staff.role,
        department: staff.department,
        date_of_birth: staff.date_of_birth,
        hire_date: staff.hire_date,
        salary: staff.salary,
        status: staff.status,
        address: staff.address,
      });
      clearErrors();
    }
  }, [staff, clearErrors]);

  const handleChange = (field: keyof Staff, value: string | number) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    validateFieldOnChange(field, value);
  };

  const handleFieldBlur = (field: keyof Staff) => {
    handleBlur(field, formData[field]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staff) return;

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
        ...staff,
        ...formData,
      } as Staff);
      toast({
        title: "Staff Updated",
        description: `${formData.first_name} ${formData.last_name}'s record has been updated.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update staff member. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!staff) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Edit Staff: {staff.first_name} {staff.last_name}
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

            <FormField label="Role" htmlFor="role" error={getFieldError("role")} required>
              <Input
                id="role"
                value={formData.role || ""}
                onChange={(e) => handleChange("role", e.target.value)}
                onBlur={() => handleFieldBlur("role")}
                className={cn(getFieldError("role") && "border-destructive focus-visible:ring-destructive")}
              />
            </FormField>

            <FormField label="Department" htmlFor="department">
              <Select
                value={formData.department || ""}
                onValueChange={(value) => handleChange("department", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Date of Birth" htmlFor="date_of_birth">
              <Input
                id="date_of_birth"
                type="date"
                value={formData.date_of_birth || ""}
                onChange={(e) => handleChange("date_of_birth", e.target.value)}
              />
            </FormField>

            <FormField label="Hire Date" htmlFor="hire_date">
              <Input
                id="hire_date"
                type="date"
                value={formData.hire_date || ""}
                onChange={(e) => handleChange("hire_date", e.target.value)}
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
                  <SelectItem value="on-leave">On Leave</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Address" htmlFor="address" error={getFieldError("address")} className="md:col-span-2">
              <Textarea
                id="address"
                value={formData.address || ""}
                onChange={(e) => handleChange("address", e.target.value)}
                onBlur={() => handleFieldBlur("address")}
                rows={2}
                className={cn(getFieldError("address") && "border-destructive focus-visible:ring-destructive")}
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
