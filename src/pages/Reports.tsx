import { useState, useEffect } from "react";
import {
  FileText,
  Plus,
  Download,
  Calendar,
  BarChart3,
  Filter,
  FileSpreadsheet,
  Printer,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";

interface ReportTemplate {
  entity_code: string;
  name: string;
  description: string;
  category: string;
  last_generated: string;
  frequency: string;
  formats: string[];
}

interface ReportStats {
  total_templates: number;
  generated_this_month: number;
  scheduled_reports: number;
  categories: number;
}

const categories = ["All", "Students", "Attendance", "Finance", "Academics", "Staff", "Transport", "Library", "Discipline"];

const Reports = () => {
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dateRange, setDateRange] = useState("this-month");
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<number | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [templatesRes, statsRes] = await Promise.all([
        api.getReportTemplates({ category: categoryFilter !== "All" ? categoryFilter : undefined }),
        api.getReportStats(1) // Default school_id
      ]);
      
      if (templatesRes.success) {
        setTemplates((templatesRes.data as ReportTemplate[]) || []);
      }
      if (statsRes.success) {
        setStats(statsRes.data as ReportStats);
      }
    } catch (error) {
      console.error("Failed to fetch reports:", error);
      toast.error("Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  const filteredReports = templates.filter((r) =>
    categoryFilter === "All" || r.category === categoryFilter
  );

  const handleGenerate = async (report: ReportTemplate, format: string) => {
    setGenerating(report.id);
    try {
      const response = await api.generateReport(report.id, {
        format,
        date_range: dateRange
      });
      
      if (response.success) {
        toast.success(`${report.name} generated successfully in ${format} format`);
        // Refresh to update last_generated
        fetchData();
      } else {
        toast.error(response.message || "Failed to generate report");
      }
    } catch (error) {
      console.error("Failed to generate report:", error);
      toast.error("Failed to generate report");
    } finally {
      setGenerating(null);
    }
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      Students: "bg-blue-500/10 text-blue-500",
      Attendance: "bg-green-500/10 text-green-500",
      Finance: "bg-amber-500/10 text-amber-500",
      Academics: "bg-purple-500/10 text-purple-500",
      Staff: "bg-pink-500/10 text-pink-500",
      Transport: "bg-cyan-500/10 text-cyan-500",
      Library: "bg-orange-500/10 text-orange-500",
      Discipline: "bg-red-500/10 text-red-500",
    };
    return colors[category] || "bg-muted text-muted-foreground";
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Reports</h1>
            <p className="text-muted-foreground mt-1">Generate and export school reports</p>
          </div>
          <Button variant="gold">
            <Plus className="w-4 h-4 mr-2" />
            Custom Report
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  {loading ? (
                    <Skeleton className="h-8 w-12" />
                  ) : (
                    <p className="text-2xl font-bold">{stats?.total_templates || templates.length}</p>
                  )}
                  <p className="text-sm text-muted-foreground">Report Templates</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Download className="w-5 h-5 text-success" />
                </div>
                <div>
                  {loading ? (
                    <Skeleton className="h-8 w-12" />
                  ) : (
                    <p className="text-2xl font-bold">{stats?.generated_this_month || 0}</p>
                  )}
                  <p className="text-sm text-muted-foreground">Generated This Month</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-warning" />
                </div>
                <div>
                  {loading ? (
                    <Skeleton className="h-8 w-12" />
                  ) : (
                    <p className="text-2xl font-bold">{stats?.scheduled_reports || 0}</p>
                  )}
                  <p className="text-sm text-muted-foreground">Scheduled Reports</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5 text-accent" />
                </div>
                <div>
                  {loading ? (
                    <Skeleton className="h-8 w-12" />
                  ) : (
                    <p className="text-2xl font-bold">{stats?.categories || categories.length - 1}</p>
                  )}
                  <p className="text-sm text-muted-foreground">Categories</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="templates" className="space-y-4">
          <TabsList>
            <TabsTrigger value="templates">Report Templates</TabsTrigger>
            <TabsTrigger value="builder">Report Builder</TabsTrigger>
            <TabsTrigger value="scheduled">Scheduled Reports</TabsTrigger>
          </TabsList>

          <TabsContent value="templates" className="space-y-4">
            {/* Filters */}
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-[180px]">
                      <Filter className="w-4 h-4 mr-2" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
                    </SelectContent>
                  </Select>
                  <Select value={dateRange} onValueChange={setDateRange}>
                    <SelectTrigger className="w-[180px]">
                      <Calendar className="w-4 h-4 mr-2" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="today">Today</SelectItem>
                      <SelectItem value="this-week">This Week</SelectItem>
                      <SelectItem value="this-month">This Month</SelectItem>
                      <SelectItem value="this-term">This Term</SelectItem>
                      <SelectItem value="this-year">This Year</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Report Cards */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <Card key={i}>
                    <CardHeader className="pb-3">
                      <Skeleton className="h-6 w-20" />
                      <Skeleton className="h-5 w-full mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-32" />
                      <div className="flex gap-2 pt-2 border-t">
                        <Skeleton className="h-8 w-16" />
                        <Skeleton className="h-8 w-16" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : filteredReports.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Reports Found</h3>
                  <p className="text-muted-foreground">No report templates available for this category.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredReports.map((report) => (
                  <Card key={report.entity_code} className="hover:shadow-lg transition-shadow">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <Badge className={getCategoryColor(report.category)}>{report.category}</Badge>
                        <Badge variant="outline">{report.frequency}</Badge>
                      </div>
                      <CardTitle className="text-lg mt-2">{report.name}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="text-sm text-muted-foreground">{report.description}</p>
                      <div className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        Last generated: {report.last_generated ? new Date(report.last_generated).toLocaleDateString() : "Never"}
                      </div>
                      <div className="flex gap-2 pt-2 border-t">
                        {(report.formats || ["PDF", "Excel"]).includes("PDF") && (
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => handleGenerate(report, "PDF")}
                            disabled={generating === report.entity_code}
                          >
                            {generating === report.entity_code ? (
                              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                            ) : (
                              <FileText className="w-4 h-4 mr-1" />
                            )}
                            PDF
                          </Button>
                        )}
                        {(report.formats || ["PDF", "Excel"]).includes("Excel") && (
                          <Button 
                            size="sm" 
                            variant="outline" 
                            onClick={() => handleGenerate(report, "Excel")}
                            disabled={generating === report.entity_code}
                          >
                            {generating === report.entity_code ? (
                              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                            ) : (
                              <FileSpreadsheet className="w-4 h-4 mr-1" />
                            )}
                            Excel
                          </Button>
                        )}
                        <Button size="sm" variant="ghost">
                          <Printer className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="builder" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Custom Report Builder</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <Label>Report Name</Label>
                      <input type="text" className="w-full mt-1 p-2 border rounded-md bg-background" placeholder="Enter report name" />
                    </div>
                    <div>
                      <Label>Data Source</Label>
                      <Select>
                        <SelectTrigger><SelectValue placeholder="Select data source" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="students">Students</SelectItem>
                          <SelectItem value="teachers">Teachers</SelectItem>
                          <SelectItem value="attendance">Attendance</SelectItem>
                          <SelectItem value="grades">Grades</SelectItem>
                          <SelectItem value="finance">Finance</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Date Range</Label>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        <input type="date" className="p-2 border rounded-md bg-background" />
                        <input type="date" className="p-2 border rounded-md bg-background" />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <Label>Filters</Label>
                      <Select>
                        <SelectTrigger><SelectValue placeholder="Add filter" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="grade">By Grade</SelectItem>
                          <SelectItem value="class">By Class</SelectItem>
                          <SelectItem value="status">By Status</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Group By</Label>
                      <Select>
                        <SelectTrigger><SelectValue placeholder="Select grouping" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">None</SelectItem>
                          <SelectItem value="grade">Grade</SelectItem>
                          <SelectItem value="class">Class</SelectItem>
                          <SelectItem value="date">Date</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Output Format</Label>
                      <div className="flex gap-2 mt-1">
                        <Button variant="outline" size="sm"><FileText className="w-4 h-4 mr-1" /> PDF</Button>
                        <Button variant="outline" size="sm"><FileSpreadsheet className="w-4 h-4 mr-1" /> Excel</Button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button variant="outline">Preview</Button>
                  <Button variant="gold">Generate Report</Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="scheduled" className="space-y-4">
            <Card>
              <CardContent className="p-6 text-center">
                <Calendar className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">Scheduled Reports</h3>
                <p className="text-muted-foreground mb-4">Set up automatic report generation and delivery</p>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Schedule New Report
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Reports;