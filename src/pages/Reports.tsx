import { useState } from "react";
import {
  FileText,
  Plus,
  Download,
  Calendar,
  Users,
  BarChart3,
  PieChart,
  TrendingUp,
  Filter,
  FileSpreadsheet,
  Printer,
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

interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  lastGenerated: string;
  frequency: string;
  format: string[];
}

const reportTemplates: ReportTemplate[] = [
  { id: "R001", name: "Student Enrollment Report", description: "Complete list of enrolled students with demographics", category: "Students", lastGenerated: "2024-03-14", frequency: "Monthly", format: ["PDF", "Excel"] },
  { id: "R002", name: "Attendance Summary", description: "Daily/weekly/monthly attendance statistics", category: "Attendance", lastGenerated: "2024-03-15", frequency: "Weekly", format: ["PDF", "Excel"] },
  { id: "R003", name: "Fee Collection Report", description: "Overview of fee payments and outstanding balances", category: "Finance", lastGenerated: "2024-03-10", frequency: "Monthly", format: ["PDF", "Excel"] },
  { id: "R004", name: "Academic Performance Report", description: "Grade-wise academic performance analysis", category: "Academics", lastGenerated: "2024-03-12", frequency: "Termly", format: ["PDF"] },
  { id: "R005", name: "Teacher Workload Report", description: "Teaching hours and class assignments per teacher", category: "Staff", lastGenerated: "2024-03-08", frequency: "Monthly", format: ["PDF", "Excel"] },
  { id: "R006", name: "Transport Route Report", description: "Bus routes, capacity, and student allocations", category: "Transport", lastGenerated: "2024-03-05", frequency: "Termly", format: ["PDF"] },
  { id: "R007", name: "Library Usage Report", description: "Book circulation and popular titles", category: "Library", lastGenerated: "2024-03-01", frequency: "Monthly", format: ["PDF", "Excel"] },
  { id: "R008", name: "Discipline Summary", description: "Incidents, merits, and demerits summary", category: "Discipline", lastGenerated: "2024-03-13", frequency: "Weekly", format: ["PDF"] },
];

const categories = ["All", "Students", "Attendance", "Finance", "Academics", "Staff", "Transport", "Library", "Discipline"];

const Reports = () => {
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dateRange, setDateRange] = useState("this-month");

  const filteredReports = reportTemplates.filter((r) =>
    categoryFilter === "All" || r.category === categoryFilter
  );

  const handleGenerate = (report: ReportTemplate, format: string) => {
    toast.success(`Generating ${report.name} in ${format} format...`);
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
                  <p className="text-2xl font-bold">{reportTemplates.length}</p>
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
                  <p className="text-2xl font-bold">47</p>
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
                  <p className="text-2xl font-bold">5</p>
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
                  <p className="text-2xl font-bold">{categories.length - 1}</p>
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredReports.map((report) => (
                <Card key={report.id} className="hover:shadow-lg transition-shadow">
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
                      Last generated: {new Date(report.lastGenerated).toLocaleDateString()}
                    </div>
                    <div className="flex gap-2 pt-2 border-t">
                      {report.format.includes("PDF") && (
                        <Button size="sm" variant="outline" onClick={() => handleGenerate(report, "PDF")}>
                          <FileText className="w-4 h-4 mr-1" /> PDF
                        </Button>
                      )}
                      {report.format.includes("Excel") && (
                        <Button size="sm" variant="outline" onClick={() => handleGenerate(report, "Excel")}>
                          <FileSpreadsheet className="w-4 h-4 mr-1" /> Excel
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
                      <input type="text" className="w-full mt-1 p-2 border rounded-md" placeholder="Enter report name" />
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
                        <input type="date" className="p-2 border rounded-md" />
                        <input type="date" className="p-2 border rounded-md" />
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
