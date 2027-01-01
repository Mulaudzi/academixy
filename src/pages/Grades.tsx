import {Face} from '@/components/dashboard/CampusPictures'
import {useSearchParams} from 'react-router-dom';
import { useState, useEffect } from "react";
import {
  Award,
  Search,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { Card, CardContent } from "@/components/ui/card";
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
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { schoolTerminology } from "@/lib/schoolProfile";

import {canAct} from '@/config/navigationAccess'
import {Button} from '@/components/ui/button'
interface Grade {
  pending_review?:string|null;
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
  percentage: number | string | null;
  remarks?: string;
  term: number;
  academic_year: number;
  exam_type?: string;
}

function numericPercentage(value: Grade['percentage']): number | null {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const percentage = Number(value);
  return Number.isFinite(percentage) ? percentage : null;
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
  const [revision,refresh]=useState(0)
  const [busy,setBusy]=useState(false)
  async function release(g:Grade){
    if(!g.pending_review||busy||!canAct(user,'grades:release')) return
    setBusy(true)
    try{
      await api.put('/grades/'+g.id,{release:g.pending_review})
      toast.success('Mark released')
    }catch(e){toast.error(e instanceof Error?e.message:'Review the current mark before release.')}
    finally{refresh(x=>x+1);setBusy(false)}
  }
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [params]=useSearchParams();
  const [classFilter, setClassFilter] = useState(params.get('class_code')||"all");
  const [subjectFilter, setSubjectFilter] = useState(params.get('subject_code')||"all");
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
  }, [revision, termFilter, classFilter, subjectFilter]);

  const [dot,selectDot]=useState<number>()
  const [list,setList]=useState(false)
  const filteredGrades = grades.filter((grade) => {
    const matchesSearch = grade.student_name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const marked=filteredGrades.filter(g=>numericPercentage(g.percentage)!==null)
  const point=marked.find(g=>g.id===dot)
  const classes = [...new Set(grades.map((g) => g.class_name).filter(Boolean))];
  const subjects = [...new Set(grades.map((g) => g.subject_name).filter(Boolean))];
  const academicTerms = [...new Set(grades.map((g) => g.term))].sort();

  const percentages = filteredGrades.map((grade) => numericPercentage(grade.percentage))
    .filter((percentage): percentage is number => percentage !== null);
  const passed = percentages.filter((percentage) => getGradeStatus(percentage) === 'pass').length;
  const averageGrade = percentages.length
    ? (percentages.reduce((sum, percentage) => sum + percentage, 0) / percentages.length).toFixed(1) + '%'
    : '—';
  const passRate = percentages.length ? Math.round(passed / percentages.length * 100) + '%' : '—';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">{terminology.gradePlural}</h1>
            <p className="text-muted-foreground mt-1">
              {user?.role==='teacher'?'Review each saved mark before releasing it.':'Results by subject and period.'}
            </p>
          </div>
          <ExportDropdown module="grades" filename="grades_export" />
        </div>

        {!loading&&!list&&marked.length>0&&<section className="mb-5 space-y-3 rounded-2xl bg-muted p-4" aria-label="Marks by percentage">
                <h2 className="text-lg font-bold">Choose a dot to see the result</h2>

                <div className="markLine">{Array.from({length:11},(_,i)=>i).filter(i=>marked.some(g=>Math.round(Number(g.percentage)/10)===i)).map(i=><div key={i}>
                  {marked.filter(g=>Math.round(Number(g.percentage)/10)===i).map(g=>
                   <button type="button" key={g.id} data-phase-action aria-label={g.student_name+' '+g.subject_name+' '+g.percentage+'%'} aria-pressed={dot===g.id} onClick={()=>selectDot(g.id)}/>)}
                  {i*10}%
                </div>)}</div>
                <p className="mt-2 text-sm">Each dot is one mark, grouped to the nearest ten percent.</p>
                {point&&<div role="status" className="markFace flex flex-wrap items-center gap-2"><Face id={point.student_id}/><strong>{point.student_name}</strong> {point.subject_name} &middot; {point.percentage}%</div>}
              </section>}
        <p className="flex flex-wrap gap-3 rounded-xl bg-muted p-3">
          <strong>{filteredGrades.length} results</strong> <span>Average {averageGrade}</span>
          <span>Pass rate {passRate}</span><span>{percentages.length - passed} below pass mark</span>
        </p>
        <details><summary className="cursor-pointer py-3 font-semibold">Search and filter results</summary>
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

        </details>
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
              <><button className="mb-4 rounded-lg border p-2" onClick={()=>setList(!list)}>{list?'Show results cards':'List'}</button>
              {!list?<><section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{filteredGrades.map(g=>{
                const p=numericPercentage(g.percentage)
                return <article key={g.id} className="rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-2 [&_img]:w-10"><Face id={g.student_id}/><strong>{g.student_name}</strong></div>
                  <h3 className="mt-3 font-semibold">{g.subject_name} / {g.exam_name||g.exam_type}</h3>
                  <p>{g.class_name} &middot; Period {g.term} &middot; {g.academic_year}</p>
                  <div className="my-2 h-3 overflow-hidden rounded-full bg-muted"><div className="h-full bg-orange-400" style={{width:Math.max(0,Math.min(p??0,100))+'%'}}/></div>
                  <p>{Number(g.marks_obtained)} marks {p!==null&&<> / <strong>{p}%</strong></>} {g.grade_letter}</p><p>{g.remarks}</p>
                  {g.pending_review && <div className="mt-2 flex flex-wrap items-center gap-2">Awaiting teacher release
                    {canAct(user,'grades:release') && <Button disabled={busy} onClick={()=>void release(g)}>Release mark</Button>}
                  </div>}
                </article>
              })}</section></>:<Table>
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
                  {filteredGrades.map((grade) => {
                    const percentage = numericPercentage(grade.percentage);
                    const status = percentage === null ? null : getGradeStatus(percentage);
                    return (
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
                          {percentage === null ? '—' : <>
                            <span className={`text-lg font-bold ${getGradeColor(percentage)}`}>
                              {percentage.toFixed(2)}%
                            </span>
                            <Progress value={percentage} className="w-20 h-2" />
                          </>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getLetterGradeBadge(grade.grade_letter || "")}>
                          {grade.grade_letter}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {status === null ? '—' : <Badge variant={status === "pass" ? "default" : "destructive"}>
                          {status}
                        </Badge>}
                      </TableCell>
                      <TableCell>Term {grade.term}</TableCell>
                    </TableRow>
                  );})}
                </TableBody>
              </Table>}</>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Grades;
