import { useState } from "react";
import {
  Award,
  Search,
  Filter,
  TrendingUp,
  TrendingDown,
  BarChart3,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";

interface StudentGrade {
  id: string;
  studentId: string;
  studentName: string;
  class: string;
  subject: string;
  term: string;
  assessments: {
    name: string;
    score: number;
    maxScore: number;
    weight: number;
  }[];
  finalGrade: number;
  letterGrade: string;
  status: "pass" | "fail" | "pending";
}

const mockGrades: StudentGrade[] = [
  {
    id: "G001",
    studentId: "S001",
    studentName: "Sarah Johnson",
    class: "Grade 10A",
    subject: "Mathematics",
    term: "Term 1",
    assessments: [
      { name: "Test 1", score: 78, maxScore: 100, weight: 20 },
      { name: "Assignment", score: 85, maxScore: 100, weight: 15 },
      { name: "Mid-term", score: 72, maxScore: 100, weight: 30 },
      { name: "Final", score: 80, maxScore: 100, weight: 35 },
    ],
    finalGrade: 78,
    letterGrade: "B+",
    status: "pass",
  },
  {
    id: "G002",
    studentId: "S001",
    studentName: "Sarah Johnson",
    class: "Grade 10A",
    subject: "English",
    term: "Term 1",
    assessments: [
      { name: "Essay", score: 88, maxScore: 100, weight: 25 },
      { name: "Oral", score: 90, maxScore: 100, weight: 20 },
      { name: "Mid-term", score: 85, maxScore: 100, weight: 25 },
      { name: "Final", score: 87, maxScore: 100, weight: 30 },
    ],
    finalGrade: 87,
    letterGrade: "A",
    status: "pass",
  },
  {
    id: "G003",
    studentId: "S002",
    studentName: "James Johnson",
    class: "Grade 8B",
    subject: "Mathematics",
    term: "Term 1",
    assessments: [
      { name: "Test 1", score: 65, maxScore: 100, weight: 20 },
      { name: "Assignment", score: 70, maxScore: 100, weight: 15 },
      { name: "Mid-term", score: 58, maxScore: 100, weight: 30 },
      { name: "Final", score: 62, maxScore: 100, weight: 35 },
    ],
    finalGrade: 62,
    letterGrade: "C",
    status: "pass",
  },
  {
    id: "G004",
    studentId: "S003",
    studentName: "Peter Van Der Merwe",
    class: "Grade 11A",
    subject: "Physical Sciences",
    term: "Term 1",
    assessments: [
      { name: "Practical", score: 92, maxScore: 100, weight: 25 },
      { name: "Test", score: 88, maxScore: 100, weight: 20 },
      { name: "Mid-term", score: 90, maxScore: 100, weight: 25 },
      { name: "Final", score: 94, maxScore: 100, weight: 30 },
    ],
    finalGrade: 91,
    letterGrade: "A+",
    status: "pass",
  },
  {
    id: "G005",
    studentId: "S004",
    studentName: "Thabo Nkosi",
    class: "Grade 9A",
    subject: "History",
    term: "Term 1",
    assessments: [
      { name: "Essay", score: 45, maxScore: 100, weight: 25 },
      { name: "Project", score: 50, maxScore: 100, weight: 20 },
      { name: "Mid-term", score: 42, maxScore: 100, weight: 25 },
      { name: "Final", score: 48, maxScore: 100, weight: 30 },
    ],
    finalGrade: 46,
    letterGrade: "F",
    status: "fail",
  },
];

const getGradeColor = (grade: number) => {
  if (grade >= 80) return "text-success";
  if (grade >= 60) return "text-warning";
  return "text-destructive";
};

const getLetterGradeBadge = (letter: string) => {
  if (letter.startsWith("A")) return "default";
  if (letter.startsWith("B")) return "secondary";
  if (letter.startsWith("C")) return "outline";
  return "destructive";
};

const Grades = () => {
  const [grades, setGrades] = useState<StudentGrade[]>(mockGrades);
  const [searchTerm, setSearchTerm] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [termFilter, setTermFilter] = useState("Term 1");

  const filteredGrades = grades.filter((grade) => {
    const matchesSearch = grade.studentName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesClass = classFilter === "all" || grade.class === classFilter;
    const matchesSubject = subjectFilter === "all" || grade.subject === subjectFilter;
    const matchesTerm = grade.term === termFilter;
    return matchesSearch && matchesClass && matchesSubject && matchesTerm;
  });

  const classes = [...new Set(grades.map((g) => g.class))];
  const subjects = [...new Set(grades.map((g) => g.subject))];

  const averageGrade = filteredGrades.length
    ? filteredGrades.reduce((acc, g) => acc + g.finalGrade, 0) / filteredGrades.length
    : 0;

  const passRate = filteredGrades.length
    ? (filteredGrades.filter((g) => g.status === "pass").length / filteredGrades.length) * 100
    : 0;

  const handleExport = () => {
    toast.success("Grades exported to Excel");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Grades & Results</h1>
            <p className="text-muted-foreground mt-1">
              View and manage student grades and academic results
            </p>
          </div>
          <ExportDropdown 
            module="grades" 
            data={filteredGrades.map(g => ({
              studentId: g.studentId,
              studentName: g.studentName,
              class: g.class,
              subject: g.subject,
              term: g.term,
              finalGrade: g.finalGrade,
              letterGrade: g.letterGrade,
              status: g.status,
            }))} 
            filename="grades_export" 
          />
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Award className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{filteredGrades.length}</p>
                  <p className="text-sm text-muted-foreground">Total Records</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{averageGrade.toFixed(1)}%</p>
                  <p className="text-sm text-muted-foreground">Average Grade</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{passRate.toFixed(0)}%</p>
                  <p className="text-sm text-muted-foreground">Pass Rate</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <TrendingDown className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {filteredGrades.filter((g) => g.status === "fail").length}
                  </p>
                  <p className="text-sm text-muted-foreground">At Risk</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by student name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={termFilter} onValueChange={setTermFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Term" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Term 1">Term 1</SelectItem>
                  <SelectItem value="Term 2">Term 2</SelectItem>
                  <SelectItem value="Term 3">Term 3</SelectItem>
                  <SelectItem value="Term 4">Term 4</SelectItem>
                </SelectContent>
              </Select>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Class" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Classes</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Subjects</SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Grades Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Assessments</TableHead>
                  <TableHead>Final Grade</TableHead>
                  <TableHead>Letter</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredGrades.map((grade) => (
                  <TableRow key={grade.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                          <span className="text-sm font-medium text-primary-foreground">
                            {grade.studentName.split(" ").map((n) => n[0]).join("")}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium">{grade.studentName}</p>
                          <p className="text-sm text-muted-foreground">{grade.studentId}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{grade.class}</TableCell>
                    <TableCell>{grade.subject}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {grade.assessments.slice(0, 2).map((a) => (
                          <div key={a.name} className="flex items-center gap-2 text-xs">
                            <span className="w-16 truncate">{a.name}:</span>
                            <span className={getGradeColor(a.score)}>{a.score}%</span>
                          </div>
                        ))}
                        {grade.assessments.length > 2 && (
                          <span className="text-xs text-muted-foreground">
                            +{grade.assessments.length - 2} more
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className={`text-lg font-bold ${getGradeColor(grade.finalGrade)}`}>
                          {grade.finalGrade}%
                        </span>
                        <Progress value={grade.finalGrade} className="w-20 h-2" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getLetterGradeBadge(grade.letterGrade)}>
                        {grade.letterGrade}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={grade.status === "pass" ? "default" : "destructive"}>
                        {grade.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Grades;
