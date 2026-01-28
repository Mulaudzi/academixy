import { useState, useMemo, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface Student {
  id: string;
  name: string;
  grade: string;
  class?: string;
}

interface LinkStudentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentName: string;
  students: Student[];
  linkedStudentIds?: string[];
  onLink: (studentId: string, relation: string) => void;
}

export const LinkStudentModal = ({
  open,
  onOpenChange,
  parentName,
  students,
  linkedStudentIds = [],
  onLink,
}: LinkStudentModalProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGrade, setSelectedGrade] = useState<string>("all");
  const [selectedClass, setSelectedClass] = useState<string>("all");
  const [selectedRelation, setSelectedRelation] = useState<string>("mother");
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);

  // Get unique grades
  const grades = useMemo(() => {
    const gradeSet = new Set(students.map((s) => s.grade));
    return Array.from(gradeSet).sort();
  }, [students]);

  // Get unique classes for selected grade
  const classes = useMemo(() => {
    const filteredByGrade = selectedGrade === "all" 
      ? students 
      : students.filter((s) => s.grade === selectedGrade);
    
    const classSet = new Set(
      filteredByGrade
        .filter((s) => s.class)
        .map((s) => s.class as string)
    );
    return Array.from(classSet).sort();
  }, [students, selectedGrade]);

  // Filter students based on search term, selected grade, and selected class
  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      // Don't show already linked students
      if (linkedStudentIds.includes(student.id)) {
        return false;
      }

      // Filter by search term
      const matchesSearch = student.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());

      // Filter by grade
      const matchesGrade =
        selectedGrade === "all" || student.grade === selectedGrade;

      // Filter by class
      const matchesClass = 
        selectedClass === "all" || !selectedClass || student.class === selectedClass;

      return matchesSearch && matchesGrade && matchesClass;
    });
  }, [students, searchTerm, selectedGrade, selectedClass, linkedStudentIds]);

  // Reset class filter when grade changes
  useEffect(() => {
    setSelectedClass("all");
  }, [selectedGrade]);

  const relationOptions = [
    { value: "mother", label: "Mother" },
    { value: "father", label: "Father" },
    { value: "guardian", label: "Guardian" },
    { value: "grandparent", label: "Grandparent" },
    { value: "sibling", label: "Sibling" },
    { value: "other", label: "Other" },
  ];

  const handleLink = () => {
    if (selectedStudent) {
      onLink(selectedStudent, selectedRelation);
      setSelectedStudent(null);
      setSearchTerm("");
      setSelectedGrade("all");
      setSelectedClass("all");
      setSelectedRelation("mother");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[95vh] p-0 flex flex-col">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="text-xl">
            Link Student to {parentName}
          </DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Select a student and relationship type
          </p>
        </DialogHeader>

        <div className="flex-1 overflow-hidden flex flex-col gap-4 px-6 min-h-0">
          {/* Filters */}
          <div className="space-y-4 border-b pb-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search student by name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Grade Filter */}
            <div>
              <Label className="text-sm font-medium mb-2 block">
                Filter by Grade Class
              </Label>
              <Select value={selectedGrade} onValueChange={setSelectedGrade}>
                <SelectTrigger>
                  <SelectValue placeholder="Select grade class" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Grades</SelectItem>
                  {grades.map((grade) => (
                    <SelectItem key={grade} value={grade}>
                      {grade}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Class Filter - Only show if classes are available */}
            {classes.length > 0 && (
              <div>
                <Label className="text-sm font-medium mb-2 block">
                  Filter by Class
                </Label>
                <Select value={selectedClass} onValueChange={setSelectedClass}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Classes</SelectItem>
                    {classes.map((cls) => (
                      <SelectItem key={cls} value={cls}>
                        {cls}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Relationship Type */}
            <div>
              <Label className="text-sm font-medium mb-3 block">
                Select Relationship Type
              </Label>
              <RadioGroup
                value={selectedRelation}
                onValueChange={setSelectedRelation}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {relationOptions.map((option) => (
                    <div
                      key={option.value}
                      className="flex items-center space-x-2 p-2 border rounded-lg cursor-pointer hover:bg-accent/50 transition"
                    >
                      <RadioGroupItem
                        value={option.value}
                        id={option.value}
                      />
                      <Label
                        htmlFor={option.value}
                        className="cursor-pointer text-sm"
                      >
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </div>
              </RadioGroup>
            </div>
          </div>

          {/* Student List */}
          <div className="flex-1 overflow-hidden flex flex-col min-h-0 gap-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                Available Students ({filteredStudents.length})
              </p>
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="text-xs text-primary hover:underline"
                >
                  Clear search
                </button>
              )}
            </div>

            <ScrollArea className="flex-1 border rounded-lg w-full overflow-y-auto">
              <div className="p-4 pr-4">
                {filteredStudents.length > 0 ? (
                  <div className="space-y-2">
                    {filteredStudents.map((student) => (
                      <Card
                        key={student.id}
                        className={`cursor-pointer transition ${
                          selectedStudent === student.id
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/50"
                      }`}
                      onClick={() => setSelectedStudent(student.id)}
                    >
                      <CardContent className="p-3 flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-medium text-sm">{student.name}</p>
                          <div className="flex gap-2 mt-1">
                            <Badge variant="outline" className="text-xs">
                              {student.grade}
                            </Badge>
                            {student.class && (
                              <Badge variant="secondary" className="text-xs">
                                {student.class}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <div className="w-4 h-4 rounded border-2 border-muted-foreground flex items-center justify-center">
                          {selectedStudent === student.id && (
                            <div className="w-2 h-2 bg-primary rounded-full" />
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-32 text-muted-foreground">
                  <div className="text-center">
                    <p className="text-sm">
                      {students.length === 0
                        ? "No students available"
                        : linkedStudentIds.length === students.length
                        ? "All students are already linked"
                        : "No students match your filters"}
                    </p>
                    {searchTerm && (
                      <button
                        onClick={() => setSearchTerm("")}
                        className="text-xs text-primary hover:underline mt-2"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                </div>
              )}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 border-t pt-4 px-6 pb-6">
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              setSelectedStudent(null);
              setSearchTerm("");
              setSelectedGrade("all");
              setSelectedClass("all");
              setSelectedRelation("mother");
            }}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            onClick={handleLink}
            disabled={!selectedStudent}
            className="flex-1"
          >
            Link as {relationOptions.find(r => r.value === selectedRelation)?.label}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
