import { useState, useEffect } from "react";
import {
  Award,
  Search,
  Filter,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Loader2,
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
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { schoolTerminology } from "@/lib/schoolProfile";

interface Grade {
  id: number;
  student_id: number;
  subject_id: number;
  class_id: number;
  exam_id?: number;
  student_name: string;
  student_code: string;
  subject_name: string;
  class_name: string;
  exam_name?: string;
  marks_obtained: number;
  grade_letter: string;
  percentage: number;
  remarks?: string;
  term: number;
  academic_year: number;
  exam_type?: string;
}

const getGradeColor = (percentage: number) => {
  if (percentage >= 80) return "text-success";
  if (percentage >= 60) return "text-warning";
  return "text-destructive";
};

const getLetterGradeBadge = (letter: string) => {
  if (letter.startsWith("A")) return "default";
  if (letter.startsWith("B")) return "secondary";
  if (letter.startsWith("C")) return "outline";
  return "destructive";
};

const getGradeStatus = (percentage: number) => {
  return percentage >= 50 ? "pass" : "fail";
};

const Grades = () => {
  const {user}=useAuth();
  const terminology=schoolTerminology(user?.school_type);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [termFilter, setTermFilter] = useState("all");

  useEffect(() => {
    const fetchGrades = async () => {
      try {
        setLoading(true);
        const response = await api.getGrades({
          term: termFilter !== "all" ? parseInt(termFilter) : undefined,
          class_code: classFilter && classFilter !== "all" ? classFilter : undefined,
          subject_code: subjectFilter && subjectFilter !== "all" ? subjectFilter : undefined,
        });

        if (response.success && Array.isArray(response.data)) {
          setGrades(response.data);
        } else {
          setGrades([]);
          toast.error("Failed to fetch grades");
        }
      } catch (error) {
        console.error("Error fetching grades:", error);
        setGrades([]);
        toast.error("Error loading grades");
      } finally {
        setLoading(false);
      }
    };

    fetchGrades();
  }, [termFilter, classFilter, subjectFilter]);

  const filteredGrades = grades.filter((grade) => {
    const matchesSearch = grade.student_name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const classes = [...new Set(grades.map((g) => g.class_name).filter(Boolean))];
  const subjects = [...new Set(grades.map((g) => g.subject_name).filter(Boolean))];
  const academicTerms = [...new Set(grades.map((g) => g.term))].sort();

  const averageGrade = filteredGrades.length
    ? filteredGrades.reduce((acc, g) => acc + (g.percentage || 0), 0) / filteredGrades.length
    : 0;

  const passRate = filteredGrades.length
    ? (
        (filteredGrades.filter(
          (g) => getGradeStatus(g.percentage || 0) === "pass"
        ).length /
          filteredGrades.length) *
        100
      ).toFixed(0)
    : "0";

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">{terminology.gradePlural}</h1>
            <p className="text-muted-foreground mt-1">
              View and manage {terminology.learnerSingular.toLowerCase()} {terminology.gradePlural.toLowerCase()}
            </p>
          </div>
          <ExportDropdown 
            module="grades" 
            data={filteredGrades.map(g => ({
              studentId: g.student_code,
              studentName: g.student_name,
              class: g.class_name,
              subject: g.subject_name,
              term: g.term,
              finalGrade: g.percentage,
              letterGrade: g.grade_letter,
              status: getGradeStatus(g.percentage || 0),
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
                  <p className="text-sm text-muted-foreground">Average {terminology.gradeSingular}</p>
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
                  <p className="text-2xl font-bold">{passRate}%</p>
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
                    {filteredGrades.filter((g) => getGradeStatus(g.percentage || 0) === "fail").length}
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
                  placeholder={`Search by ${terminology.learnerSingular.toLowerCase()} name...`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              {academicTerms.length > 0 && (
                <Select value={termFilter} onValueChange={setTermFilter}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Term" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Terms</SelectItem>
                    {academicTerms.map((t) => (
                      <SelectItem key={t} value={String(t)}>Term {t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {classes.length > 0 && (
                <Select value={classFilter} onValueChange={setClassFilter}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder={terminology.classSingular} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All {terminology.classPlural}</SelectItem>
                    {classes.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {subjects.length > 0 && (
                <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder={terminology.subjectSingular} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All {terminology.subjectPlural}</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Grades Table */}
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : filteredGrades.length === 0 ? (
              <div className="flex items-center justify-center p-8 text-muted-foreground">
                No {terminology.gradePlural.toLowerCase()} found
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{terminology.learnerSingular}</TableHead>
                    <TableHead>{terminology.classSingular}</TableHead>
                    <TableHead>{terminology.subjectSingular}</TableHead>
                    <TableHead>Marks</TableHead>
                    <TableHead>{terminology.gradeSingular}</TableHead>
                    <TableHead>Letter</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Term</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredGrades.map((grade) => (
                    <TableRow key={grade.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                            <span className="text-sm font-medium text-primary-foreground">
                              {grade.student_name.split(" ").map((n) => n[0]).join("").substring(0, 2)}
                            </span>
                          </div>
                          <div>
                            <p className="font-medium">{grade.student_name}</p>
                            <p className="text-sm text-muted-foreground">{grade.student_code}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{grade.class_name}</TableCell>
                      <TableCell>{grade.subject_name}</TableCell>
                      <TableCell>{grade.marks_obtained}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className={`text-lg font-bold ${getGradeColor(grade.percentage || 0)}`}>
                            {grade.percentage}%
                          </span>
                          <Progress value={grade.percentage || 0} className="w-20 h-2" />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getLetterGradeBadge(grade.grade_letter || "")}>
                          {grade.grade_letter}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getGradeStatus(grade.percentage || 0) === "pass" ? "default" : "destructive"}>
                          {getGradeStatus(grade.percentage || 0)}
                        </Badge>
                      </TableCell>
                      <TableCell>Term {grade.term}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Grades;
