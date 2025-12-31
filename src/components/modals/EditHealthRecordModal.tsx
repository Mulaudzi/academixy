import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Save } from "lucide-react";
import { toast } from "sonner";

interface HealthRecord {
  id: string;
  studentId: string;
  studentName: string;
  class: string;
  bloodType: string;
  allergies: string[];
  medicalConditions: string[];
  medications: string[];
  emergencyContact: string;
  emergencyPhone: string;
  doctorName: string;
  doctorPhone: string;
  lastCheckup: string;
  vaccinationsUpToDate: boolean;
}

interface EditHealthRecordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: HealthRecord | null;
  onSave: (record: HealthRecord) => void;
}

export function EditHealthRecordModal({
  open,
  onOpenChange,
  record,
  onSave,
}: EditHealthRecordModalProps) {
  const [formData, setFormData] = useState<HealthRecord>({
    id: "",
    studentId: "",
    studentName: "",
    class: "",
    bloodType: "",
    allergies: [],
    medicalConditions: [],
    medications: [],
    emergencyContact: "",
    emergencyPhone: "",
    doctorName: "",
    doctorPhone: "",
    lastCheckup: "",
    vaccinationsUpToDate: true,
  });
  const [allergiesStr, setAllergiesStr] = useState("");
  const [conditionsStr, setConditionsStr] = useState("");
  const [medicationsStr, setMedicationsStr] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (record) {
      setFormData(record);
      setAllergiesStr(record.allergies.join(", "));
      setConditionsStr(record.medicalConditions.join(", "));
      setMedicationsStr(record.medications.join(", "));
    }
  }, [record]);

  const handleSave = async () => {
    if (!formData.studentName) {
      toast.error("Please fill in required fields");
      return;
    }

    setIsLoading(true);
    try {
      const updatedRecord = {
        ...formData,
        allergies: allergiesStr.split(",").map((s) => s.trim()).filter(Boolean),
        medicalConditions: conditionsStr.split(",").map((s) => s.trim()).filter(Boolean),
        medications: medicationsStr.split(",").map((s) => s.trim()).filter(Boolean),
      };
      toast.success("Health record updated successfully");
      onSave(updatedRecord);
      onOpenChange(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Health Record</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Student Name</Label>
              <Input value={formData.studentName} disabled />
            </div>
            <div>
              <Label>Blood Type</Label>
              <Select
                value={formData.bloodType}
                onValueChange={(value) => setFormData({ ...formData, bloodType: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Allergies (comma-separated)</Label>
            <Input
              value={allergiesStr}
              onChange={(e) => setAllergiesStr(e.target.value)}
              placeholder="e.g., Peanuts, Penicillin"
            />
          </div>
          <div>
            <Label>Medical Conditions (comma-separated)</Label>
            <Input
              value={conditionsStr}
              onChange={(e) => setConditionsStr(e.target.value)}
              placeholder="e.g., Asthma, Diabetes"
            />
          </div>
          <div>
            <Label>Current Medications (comma-separated)</Label>
            <Input
              value={medicationsStr}
              onChange={(e) => setMedicationsStr(e.target.value)}
              placeholder="e.g., Insulin, Ventolin"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Emergency Contact</Label>
              <Input
                value={formData.emergencyContact}
                onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                placeholder="Contact name"
              />
            </div>
            <div>
              <Label>Emergency Phone</Label>
              <Input
                value={formData.emergencyPhone}
                onChange={(e) => setFormData({ ...formData, emergencyPhone: e.target.value })}
                placeholder="+27 XX XXX XXXX"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Doctor Name</Label>
              <Input
                value={formData.doctorName}
                onChange={(e) => setFormData({ ...formData, doctorName: e.target.value })}
                placeholder="Dr. Smith"
              />
            </div>
            <div>
              <Label>Last Checkup</Label>
              <Input
                type="date"
                value={formData.lastCheckup}
                onChange={(e) => setFormData({ ...formData, lastCheckup: e.target.value })}
              />
            </div>
          </div>
          <Button onClick={handleSave} className="w-full" disabled={isLoading}>
            <Save className="w-4 h-4 mr-2" />
            {isLoading ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
