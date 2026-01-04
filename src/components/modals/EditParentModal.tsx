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
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { FormField } from "@/components/ui/form-field";
import { useFormValidation, emailPattern, phonePattern } from "@/hooks/useFormValidation";
import { cn } from "@/lib/utils";

interface Parent {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  occupation: string;
  address: string;
  emergency_contact: boolean;
  status: "active" | "inactive";
}

interface EditParentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parent: Parent | null;
  onSave: (parent: Parent) => Promise<void>;
}

const validationRules = {
  first_name: { required: true, minLength: 2, maxLength: 50 },
  last_name: { required: true, minLength: 2, maxLength: 50 },
  email: { required: true, pattern: emailPattern },
  phone: { pattern: phonePattern },
  occupation: { maxLength: 100 },
  address: { maxLength: 500 },
};

export const EditParentModal = ({
  open,
  onOpenChange,
  parent,
  onSave,
}: EditParentModalProps) => {
  const [formData, setFormData] = useState<Partial<Parent>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { validateFieldOnChange, handleBlur, validateAll, clearErrors, getFieldError } = 
    useFormValidation<Partial<Parent>>(validationRules);

  useEffect(() => {
    if (parent) {
      setFormData({
        id: parent.id,
        first_name: parent.first_name,
        last_name: parent.last_name,
        email: parent.email,
        phone: parent.phone,
        occupation: parent.occupation,
        address: parent.address,
        emergency_contact: parent.emergency_contact,
        status: parent.status,
      });
      clearErrors();
    }
  }, [parent, clearErrors]);

  const handleChange = (field: keyof Parent, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (typeof value === 'string') {
      validateFieldOnChange(field, value);
    }
  };

  const handleFieldBlur = (field: keyof Parent) => {
    handleBlur(field, formData[field]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parent) return;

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
        ...parent,
        ...formData,
      } as Parent);
      toast({
        title: "Parent Updated",
        description: `${formData.first_name} ${formData.last_name}'s record has been updated.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update parent. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!parent) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Edit Parent: {parent.first_name} {parent.last_name}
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

            <FormField label="Occupation" htmlFor="occupation" error={getFieldError("occupation")}>
              <Input
                id="occupation"
                value={formData.occupation || ""}
                onChange={(e) => handleChange("occupation", e.target.value)}
                onBlur={() => handleFieldBlur("occupation")}
                className={cn(getFieldError("occupation") && "border-destructive focus-visible:ring-destructive")}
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

            <div className="flex items-center justify-between md:col-span-2 p-3 border rounded-lg">
              <div>
                <Label htmlFor="emergency_contact">Emergency Contact</Label>
                <p className="text-sm text-muted-foreground">
                  Mark this parent as an emergency contact
                </p>
              </div>
              <Switch
                id="emergency_contact"
                checked={formData.emergency_contact || false}
                onCheckedChange={(checked) => handleChange("emergency_contact", checked)}
              />
            </div>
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
