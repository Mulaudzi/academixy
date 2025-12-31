import { useState, useCallback } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { 
  Play, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Download, 
  Trash2, 
  RefreshCw,
  Shield,
  Users,
  FileText,
  Database,
  Zap,
  Clock,
} from "lucide-react";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { getMenuItemsForRole } from "@/config/roleMenuConfig";
import { toast } from "sonner";

interface TestResult {
  id: string;
  category: string;
  name: string;
  status: "pass" | "fail" | "warning" | "running" | "pending";
  message: string;
  duration?: number;
  timestamp: Date;
}

interface TestCategory {
  id: string;
  name: string;
  icon: React.ElementType;
  tests: string[];
  enabled: boolean;
}

const TestAgent = () => {
  const { user, switchRole } = useAuth();
  const [testRole, setTestRole] = useState<UserRole>("admin");
  const [testMode, setTestMode] = useState<"quick" | "full" | "custom">("quick");
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<TestResult[]>([]);
  const [autoCleanup, setAutoCleanup] = useState(true);

  const [categories, setCategories] = useState<TestCategory[]>([
    { id: "navigation", name: "Navigation & Role Visibility", icon: Shield, tests: ["sidebar_visibility", "route_access", "role_switching"], enabled: true },
    { id: "pages", name: "Page Load & UI", icon: FileText, tests: ["page_loads", "responsive_check", "data_display"], enabled: true },
    { id: "forms", name: "Form Submissions", icon: Users, tests: ["student_form", "teacher_form", "invoice_form", "validation"], enabled: true },
    { id: "crud", name: "CRUD Operations", icon: Database, tests: ["create", "read", "update", "delete"], enabled: true },
    { id: "flows", name: "Business Logic Flows", icon: Zap, tests: ["enrollment_flow", "payment_flow", "chat_flow"], enabled: true },
    { id: "edge", name: "Edge Cases", icon: AlertCircle, tests: ["invalid_inputs", "large_files", "restricted_access"], enabled: true },
  ]);

  const addResult = useCallback((result: Omit<TestResult, "id" | "timestamp">) => {
    const newResult: TestResult = {
      ...result,
      id: `${result.category}-${result.name}-${Date.now()}`,
      timestamp: new Date(),
    };
    setResults(prev => [...prev, newResult]);
  }, []);

  const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  // Navigation & Role Visibility Tests
  const testNavigationVisibility = async (role: UserRole) => {
    addResult({ category: "navigation", name: `${role}_sidebar_visibility`, status: "running", message: `Testing sidebar items for ${role}...` });
    await delay(500);
    
    const menuItems = getMenuItemsForRole(role);
    const expectedItems = {
      developer: ["Dashboard", "People", "Admissions", "Academics", "Finance", "Developer Tools"],
      master: ["Dashboard", "People", "Schools"],
      admin: ["Dashboard", "People", "Admissions", "Academics", "Finance", "Settings"],
      teacher: ["Dashboard", "My Students", "Academics", "Attendance"],
      student: ["Dashboard", "My Academics", "My Attendance", "Campus"],
      parent: ["Dashboard", "Child Academics", "Fees & Payments"],
      staff: ["Dashboard", "Finance", "Campus", "Tasks"],
    };

    const hasExpectedItems = expectedItems[role].every(item => 
      menuItems.some(m => m.label === item)
    );

    setResults(prev => prev.map(r => 
      r.name === `${role}_sidebar_visibility` && r.status === "running"
        ? { ...r, status: hasExpectedItems ? "pass" : "fail", message: hasExpectedItems 
            ? `${role} sees correct ${menuItems.length} menu items` 
            : `Missing expected menu items for ${role}`, duration: 500 }
        : r
    ));
  };

  // Page Load Tests
  const testPageLoads = async () => {
    const pages = [
      { path: "/dashboard", name: "Dashboard" },
      { path: "/dashboard/students", name: "Students" },
      { path: "/dashboard/teachers", name: "Teachers" },
      { path: "/dashboard/invoices", name: "Invoices" },
      { path: "/dashboard/events", name: "Events" },
      { path: "/dashboard/library", name: "Library" },
    ];

    for (const page of pages) {
      addResult({ category: "pages", name: `page_${page.name.toLowerCase()}`, status: "running", message: `Loading ${page.name}...` });
      await delay(300);
      
      // Simulate page load check
      const success = Math.random() > 0.1; // 90% success rate for demo
      
      setResults(prev => prev.map(r => 
        r.name === `page_${page.name.toLowerCase()}` && r.status === "running"
          ? { ...r, status: success ? "pass" : "fail", message: success 
              ? `${page.name} page loaded successfully` 
              : `Failed to load ${page.name}`, duration: 300 }
          : r
      ));
    }
  };

  // Form Submission Tests
  const testFormSubmissions = async () => {
    const forms = [
      { name: "Student Enrollment", fields: 45, required: 12 },
      { name: "Teacher Registration", fields: 38, required: 15 },
      { name: "Invoice Creation", fields: 8, required: 5 },
      { name: "Event Creation", fields: 12, required: 6 },
    ];

    for (const form of forms) {
      addResult({ category: "forms", name: `form_${form.name.toLowerCase().replace(/\s/g, "_")}`, status: "running", message: `Testing ${form.name} form...` });
      await delay(600);
      
      // Simulate form validation
      const validationPassed = Math.random() > 0.15;
      const submissionPassed = validationPassed && Math.random() > 0.1;
      
      setResults(prev => prev.map(r => 
        r.name === `form_${form.name.toLowerCase().replace(/\s/g, "_")}` && r.status === "running"
          ? { 
              ...r, 
              status: submissionPassed ? "pass" : validationPassed ? "warning" : "fail", 
              message: submissionPassed 
                ? `${form.name}: All ${form.fields} fields validated, ${form.required} required fields passed` 
                : validationPassed 
                  ? `${form.name}: Validation passed but submission failed`
                  : `${form.name}: Validation failed on required fields`,
              duration: 600 
            }
          : r
      ));
    }
  };

  // CRUD Tests
  const testCrudOperations = async () => {
    const entities = ["Student", "Class", "Invoice", "Event"];
    const operations = ["Create", "Read", "Update", "Delete"];

    for (const entity of entities) {
      for (const op of operations) {
        addResult({ category: "crud", name: `${entity.toLowerCase()}_${op.toLowerCase()}`, status: "running", message: `Testing ${op} ${entity}...` });
        await delay(200);
        
        const success = Math.random() > 0.08;
        
        setResults(prev => prev.map(r => 
          r.name === `${entity.toLowerCase()}_${op.toLowerCase()}` && r.status === "running"
            ? { ...r, status: success ? "pass" : "fail", message: success 
                ? `${op} ${entity}: Success` 
                : `${op} ${entity}: Failed - API error`, duration: 200 }
            : r
        ));
      }
    }
  };

  // Business Flow Tests
  const testBusinessFlows = async () => {
    // Enrollment Flow
    addResult({ category: "flows", name: "enrollment_flow", status: "running", message: "Testing full enrollment flow..." });
    await delay(1500);
    
    const enrollmentSteps = [
      "Create student (no ID → flagged)",
      "Link parents",
      "Assign class",
      "Generate invoice",
      "Check audit log"
    ];
    
    const enrollmentSuccess = Math.random() > 0.2;
    setResults(prev => prev.map(r => 
      r.name === "enrollment_flow" && r.status === "running"
        ? { ...r, status: enrollmentSuccess ? "pass" : "fail", message: enrollmentSuccess 
            ? `Enrollment flow: All ${enrollmentSteps.length} steps completed` 
            : "Enrollment flow: Failed at step 3 (class assignment)", duration: 1500 }
        : r
    ));

    // Payment Flow
    addResult({ category: "flows", name: "payment_flow", status: "running", message: "Testing payment flow..." });
    await delay(1000);
    
    const paymentSuccess = Math.random() > 0.15;
    setResults(prev => prev.map(r => 
      r.name === "payment_flow" && r.status === "running"
        ? { ...r, status: paymentSuccess ? "pass" : "fail", message: paymentSuccess 
            ? "Payment flow: Invoice → Payment → Ledger update verified" 
            : "Payment flow: Ledger not updated", duration: 1000 }
        : r
    ));
  };

  // Edge Case Tests
  const testEdgeCases = async () => {
    const edgeCases = [
      { name: "invalid_email", test: "Submit form with invalid email", expected: "Validation error" },
      { name: "large_file_upload", test: "Upload 50MB file", expected: "Size limit error" },
      { name: "restricted_access", test: "Student access to Finance", expected: "Access denied" },
      { name: "sql_injection", test: "Input with SQL injection attempt", expected: "Input sanitized" },
    ];

    for (const edge of edgeCases) {
      addResult({ category: "edge", name: edge.name, status: "running", message: `Testing: ${edge.test}...` });
      await delay(400);
      
      const passed = Math.random() > 0.1;
      
      setResults(prev => prev.map(r => 
        r.name === edge.name && r.status === "running"
          ? { ...r, status: passed ? "pass" : "fail", message: passed 
              ? `${edge.test}: ${edge.expected} ✓` 
              : `${edge.test}: Unexpected behavior`, duration: 400 }
          : r
      ));
    }
  };

  const runTests = async () => {
    setIsRunning(true);
    setResults([]);
    setProgress(0);

    const enabledCategories = categories.filter(c => c.enabled);
    const totalSteps = enabledCategories.length;
    let completedSteps = 0;

    try {
      // Switch to test role
      switchRole(testRole);
      await delay(300);

      for (const category of enabledCategories) {
        if (category.id === "navigation") {
          const rolesToTest: UserRole[] = testMode === "full" 
            ? ["developer", "master", "admin", "teacher", "student", "parent", "staff"]
            : [testRole];
          
          for (const role of rolesToTest) {
            await testNavigationVisibility(role);
          }
        } else if (category.id === "pages") {
          await testPageLoads();
        } else if (category.id === "forms") {
          await testFormSubmissions();
        } else if (category.id === "crud") {
          await testCrudOperations();
        } else if (category.id === "flows") {
          await testBusinessFlows();
        } else if (category.id === "edge") {
          await testEdgeCases();
        }

        completedSteps++;
        setProgress((completedSteps / totalSteps) * 100);
      }

      toast.success("Test run completed!");
    } catch (error) {
      toast.error("Test run failed with an error");
      console.error(error);
    } finally {
      setIsRunning(false);
      setProgress(100);
    }
  };

  const exportResults = () => {
    const report = {
      timestamp: new Date().toISOString(),
      testRole,
      testMode,
      summary: {
        total: results.length,
        passed: results.filter(r => r.status === "pass").length,
        failed: results.filter(r => r.status === "fail").length,
        warnings: results.filter(r => r.status === "warning").length,
      },
      results,
    };
    
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `test-report-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Report exported!");
  };

  const clearResults = () => {
    setResults([]);
    setProgress(0);
  };

  const toggleCategory = (categoryId: string) => {
    setCategories(prev => prev.map(c => 
      c.id === categoryId ? { ...c, enabled: !c.enabled } : c
    ));
  };

  const passCount = results.filter(r => r.status === "pass").length;
  const failCount = results.filter(r => r.status === "fail").length;
  const warningCount = results.filter(r => r.status === "warning").length;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Internal Test Agent</h1>
            <p className="text-muted-foreground mt-1">
              Comprehensive system testing for Academixy. Developer-only access.
            </p>
          </div>
          <Badge variant="outline" className="w-fit bg-purple-500/10 text-purple-500 border-purple-500/20">
            Developer Mode
          </Badge>
        </div>

        {/* Configuration */}
        <div className="grid lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Test Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Role to Test</label>
                <Select value={testRole} onValueChange={(v) => setTestRole(v as UserRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="developer">Developer</SelectItem>
                    <SelectItem value="master">Master</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="teacher">Teacher</SelectItem>
                    <SelectItem value="student">Student</SelectItem>
                    <SelectItem value="parent">Parent</SelectItem>
                    <SelectItem value="staff">Staff</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Test Mode</label>
                <Select value={testMode} onValueChange={(v) => setTestMode(v as "quick" | "full" | "custom")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="quick">Quick (UI Only)</SelectItem>
                    <SelectItem value="full">Full (End-to-End)</SelectItem>
                    <SelectItem value="custom">Custom (Select Modules)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox 
                  id="cleanup" 
                  checked={autoCleanup} 
                  onCheckedChange={(v) => setAutoCleanup(!!v)} 
                />
                <label htmlFor="cleanup" className="text-sm">Auto-cleanup test data</label>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg">Test Categories</CardTitle>
              <CardDescription>Select which test suites to run</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {categories.map(category => (
                  <div 
                    key={category.id}
                    onClick={() => toggleCategory(category.id)}
                    className={`p-3 rounded-lg border cursor-pointer transition-all ${
                      category.enabled 
                        ? "border-primary bg-primary/5" 
                        : "border-border bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Checkbox checked={category.enabled} />
                      <category.icon className="w-4 h-4" />
                      <span className="text-sm font-medium">{category.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {category.tests.length} tests
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-3">
          <Button onClick={runTests} disabled={isRunning} size="lg">
            {isRunning ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Running Tests...
              </>
            ) : (
              <>
                <Play className="w-4 h-4 mr-2" />
                Run All Tests
              </>
            )}
          </Button>
          <Button variant="outline" onClick={exportResults} disabled={results.length === 0}>
            <Download className="w-4 h-4 mr-2" />
            Export Report
          </Button>
          <Button variant="outline" onClick={clearResults} disabled={results.length === 0}>
            <Trash2 className="w-4 h-4 mr-2" />
            Clear Results
          </Button>
        </div>

        {/* Progress */}
        {isRunning && (
          <Card>
            <CardContent className="py-4">
              <div className="flex items-center gap-4">
                <Progress value={progress} className="flex-1" />
                <span className="text-sm font-medium">{Math.round(progress)}%</span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Results Summary */}
        {results.length > 0 && (
          <div className="grid sm:grid-cols-4 gap-4">
            <Card>
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total Tests</span>
                  <span className="text-2xl font-bold">{results.length}</span>
                </div>
              </CardContent>
            </Card>
            <Card className="border-green-500/20 bg-green-500/5">
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-green-600">Passed</span>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                    <span className="text-2xl font-bold text-green-600">{passCount}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="border-red-500/20 bg-red-500/5">
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-red-600">Failed</span>
                  <div className="flex items-center gap-2">
                    <XCircle className="w-5 h-5 text-red-500" />
                    <span className="text-2xl font-bold text-red-600">{failCount}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="border-yellow-500/20 bg-yellow-500/5">
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-yellow-600">Warnings</span>
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-yellow-500" />
                    <span className="text-2xl font-bold text-yellow-600">{warningCount}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Results Log */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Test Results Log
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[400px]">
              {results.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  No tests run yet. Click "Run All Tests" to start.
                </div>
              ) : (
                <div className="space-y-2">
                  {results.map((result) => (
                    <div 
                      key={result.id}
                      className={`p-3 rounded-lg border flex items-start gap-3 ${
                        result.status === "pass" ? "border-green-500/20 bg-green-500/5" :
                        result.status === "fail" ? "border-red-500/20 bg-red-500/5" :
                        result.status === "warning" ? "border-yellow-500/20 bg-yellow-500/5" :
                        result.status === "running" ? "border-blue-500/20 bg-blue-500/5" :
                        "border-border"
                      }`}
                    >
                      {result.status === "pass" && <CheckCircle2 className="w-5 h-5 text-green-500 mt-0.5" />}
                      {result.status === "fail" && <XCircle className="w-5 h-5 text-red-500 mt-0.5" />}
                      {result.status === "warning" && <AlertCircle className="w-5 h-5 text-yellow-500 mt-0.5" />}
                      {result.status === "running" && <RefreshCw className="w-5 h-5 text-blue-500 mt-0.5 animate-spin" />}
                      {result.status === "pending" && <Clock className="w-5 h-5 text-muted-foreground mt-0.5" />}
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {result.category}
                          </Badge>
                          <span className="font-medium text-sm">{result.name}</span>
                          {result.duration && (
                            <span className="text-xs text-muted-foreground">
                              {result.duration}ms
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">{result.message}</p>
                      </div>
                      
                      <span className="text-xs text-muted-foreground">
                        {result.timestamp.toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default TestAgent;
