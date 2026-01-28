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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Grade {
  grade_code?: string;
  student_code: string;
  exam_code: string;
  marks: number;
  grade_letter: string;
  remarks: string;
}

interface EditGradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: Grade | null;
  onSave: (data: Grade) => Promise<void>;
}

const gradeLetters = ["A", "B", "C", "D", "E", "F"];

export function EditGradeModal({
  open,
  onOpenChange,
  data,
  onSave,
}: EditGradeModalProps) {
  const [formData, setFormData] = useState<Grade>({
    student_code: "",
    exam_code: "",
    marks: 0,
    grade_letter: "",
    remarks: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (data) {
      setFormData(data);
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.student_code || !formData.exam_code || formData.marks < 0) {
      toast({
        title: "Validation Error",
        description: "Please fill in required fields",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await onSave(formData);
      onOpenChange(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {data?.grade_code ? "Edit Grade" : "Add Grade"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="student">Student Code *</Label>
              <Input
                id="student"
                value={formData.student_code}
                onChange={(e) =>
                  setFormData({ ...formData, student_code: e.target.value })
                }
                placeholder="Student code"
              />
            </div>
            <div>
              <Label htmlFor="exam">Exam Code *</Label>
              <Input
                id="exam"
                value={formData.exam_code}
                onChange={(e) =>
                  setFormData({ ...formData, exam_code: e.target.value })
                }
                placeholder="Exam code"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="marks">Marks *</Label>
              <Input
                id="marks"
                type="number"
                min="0"
                max="100"
                value={formData.marks}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    marks: parseInt(e.target.value),
                  })
                }
                placeholder="0-100"
              />
            </div>
            <div>
              <Label htmlFor="grade">Grade Letter</Label>
              <Select
                value={formData.grade_letter}
                onValueChange={(value) =>
                  setFormData({ ...formData, grade_letter: value })
                }
              >
                <SelectTrigger id="grade">
                  <SelectValue placeholder="Select grade" />
                </SelectTrigger>
                <SelectContent>
                  {gradeLetters.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="remarks">Remarks</Label>
            <Textarea
              id="remarks"
              value={formData.remarks}
              onChange={(e) =>
                setFormData({ ...formData, remarks: e.target.value })
              }
              placeholder="Any remarks about the grade"
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
