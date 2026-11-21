import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Pause,
  RotateCcw,
  Copy,
  Download,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Database,
  Shield,
  Globe,
  Server,
  Layers,
  Zap,
  FileText,
  ChevronDown,
  ChevronRight,
  Trash2,
  Eye,
  RefreshCw,
  Terminal,
  Activity,
  Lock,
  Unlock,
  Users,
  BookOpen,
  Car,
  Heart,
  Calendar,
  DollarSign,
  GraduationCap,
  ClipboardList,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  TestResult,
  TestSuite,
  TestCategory,
  SystemTestRunner,
  generateTestReport,
  TestStatus,
} from "@/lib/testRunner";

import { API_BASE_URL } from "@/config/constants";

const AutomatedTestDashboard = () => {
  const { toast } = useToast();
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTest, setCurrentTest] = useState<string>("");
  const [results, setResults] = useState<TestResult[]>([]);
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
  const [showPassedTests, setShowPassedTests] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [logs, setLogs] = useState<string[]>([]);
  const [testSuites] = useState<TestSuite[]>(() => SystemTestRunner.getTestSuites());
  const logsEndRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(false);
  const ownedRunRef = useRef<{
    controller: AbortController;
    paused: boolean;
    wake?: () => void;
    completed: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const run = ownedRunRef.current;
      ownedRunRef.current = null;
      if (run) {
        run.controller.abort();
        run.paused = false;
        run.wake?.();
        run.wake = undefined;
      }
    };
  }, []);

  // Auto-scroll logs
  useEffect(() => {
    const viewport = logsEndRef.current?.closest<HTMLElement>("[data-radix-scroll-area-viewport]");
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [logs]);

  const addLog = useCallback((message: string, type: "info" | "success" | "error" | "warn" = "info") => {
    const timestamp = new Date().toISOString().split("T")[1].split(".")[0];
    const prefix = {
      info: "ℹ️",
      success: "✅",
      error: "❌",
      warn: "⚠️",
    }[type];
    setLogs(prev => [...prev, `[${timestamp}] ${prefix} ${message}`]);
  }, []);

  const runAllTests = useCallback(async () => {
    if (!mountedRef.current || ownedRunRef.current) return;
    const run = {
      controller: new AbortController(),
      paused: false,
      wake: undefined as (() => void) | undefined,
      completed: 0,
      total: testSuites.reduce((total, suite) => total + suite.tests.length, 0),
    };
    ownedRunRef.current = run;
    const current = () => mountedRef.current && ownedRunRef.current === run && !run.controller.signal.aborted;
    setIsRunning(true);
    setIsPaused(false);
    setProgress(0);
    setCurrentTest("");
    setResults([]);
    setLogs([]);
    addLog("🚀 Starting Automated Test Suite...", "info");

    try {
      if (run.total === 0) {
        addLog("No tests are available; no tests were run.", "warn");
        toast({ title: "No tests available", description: "No tests were run" });
        return;
      }
      for (const suite of testSuites) {
        if (!current()) return;
        addLog(`\n📦 Running Suite: ${suite.name}`, "info");
        for (const test of suite.tests) {
          while (run.paused && current()) {
            await new Promise<void>(resolve => { run.wake = resolve; });
            run.wake = undefined;
          }
          if (!current()) return;
          setCurrentTest(test.name);
          addLog(`  🔄 Running: ${test.name}`, "info");
          let testResult: TestResult;
          try {
            const startTime = Date.now();
            const result = await test.run(run.controller.signal);
            if (!current()) return;
            const duration = Date.now() - startTime;
            testResult = { ...result, duration, suite: suite.name, category: suite.category };
            if (result.status === "pass") {
              addLog(`  ✅ PASS: ${test.name} (${duration}ms)`, "success");
            } else if (result.status === "fail") {
              addLog(`  ❌ FAIL: ${test.name} - ${result.error || "Unknown error"}`, "error");
            } else {
              addLog(`  ⚠️ WARN: ${test.name} - ${result.error || result.status}`, "warn");
            }
          } catch (error: unknown) {
            if (!current()) return;
            const message = (error instanceof Error ? error.message : String(error)) || "Test execution failed";
            testResult = { name: test.name, status: "fail", error: message, duration: 0, suite: suite.name, category: suite.category };
            addLog(`  ❌ ERROR: ${test.name} - ${message}`, "error");
          }
          if (!current()) return;
          setResults(previous => [...previous, testResult]);
          run.completed++;
          setProgress((run.completed / run.total) * 100);
        }
      }
      if (!current()) return;
      addLog(`\n🏁 Test Suite Complete!`, "info");
      toast({ title: "Test Suite Complete", description: `Finished running ${run.completed} tests` });
    } finally {
      if (current()) {
        ownedRunRef.current = null;
        setIsRunning(false);
        setIsPaused(false);
        setCurrentTest("");
      }
    }
  }, [addLog, testSuites, toast]);

  const stopTests = useCallback(() => {
    const run = ownedRunRef.current;
    if (!mountedRef.current || !run) return;
    ownedRunRef.current = null;
    run.controller.abort();
    run.paused = false;
    run.wake?.();
    run.wake = undefined;
    setIsRunning(false);
    setIsPaused(false);
    setCurrentTest("");
    addLog(`🛑 Tests stopped by user (${run.completed}/${run.total} completed)`, "warn");
  }, [addLog]);

  const pauseTests = useCallback(() => {
    const run = ownedRunRef.current;
    if (!mountedRef.current || !run || run.controller.signal.aborted) return;
    run.paused = !run.paused;
    setIsPaused(run.paused);
    if (!run.paused) {
      run.wake?.();
      run.wake = undefined;
    }
    addLog(run.paused ? "⏸️ Tests paused; the current test may finish before the next starts" : "▶️ Tests resumed", "info");
  }, [addLog]);

  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast({ title: "Copied to clipboard" });
  };

  const copyAllErrors = () => {
    const errors = results
      .filter(r => r.status === "fail")
      .map(r => `${r.suite} > ${r.name}: ${r.error}`)
      .join("\n");
    copyToClipboard(errors || "No errors found");
  };

  const exportReport = () => {
    const report = generateTestReport(results, testSuites);
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `test-report-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusIcon = (status: TestStatus) => {
    switch (status) {
      case "pass":
        return <CheckCircle className="w-4 h-4 text-success" />;
      case "fail":
        return <XCircle className="w-4 h-4 text-destructive" />;
      case "warn":
        return <AlertTriangle className="w-4 h-4 text-warning" />;
      case "skip":
        return <Clock className="w-4 h-4 text-muted-foreground" />;
      default:
        return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getCategoryIcon = (category: string) => {
    const icons: Record<string, React.ReactNode> = {
      api: <Globe className="w-4 h-4" />,
      auth: <Shield className="w-4 h-4" />,
      database: <Database className="w-4 h-4" />,
      frontend: <Layers className="w-4 h-4" />,
      integration: <Zap className="w-4 h-4" />,
      security: <Lock className="w-4 h-4" />,
      performance: <Activity className="w-4 h-4" />,
      "role-access": <Users className="w-4 h-4" />,
      "workflow": <BookOpen className="w-4 h-4" />,
      "data-persistence": <Database className="w-4 h-4" />,
      "page-rendering": <Layers className="w-4 h-4" />,
    };
    return icons[category] || <FileText className="w-4 h-4" />;
  };

  const filteredResults = results.filter(r => {
    if (!showPassedTests && r.status === "pass") return false;
    if (selectedCategory !== "all" && r.category !== selectedCategory) return false;
    return true;
  });

  const stats = {
    total: results.length,
    passed: results.filter(r => r.status === "pass").length,
    failed: results.filter(r => r.status === "fail").length,
    warned: results.filter(r => r.status === "warn").length,
    skipped: results.filter(r => r.status === "skip").length,
  };

  const successRate = stats.total > 0 ? Math.round((stats.passed / stats.total) * 100) : 0;

  const groupedResults = filteredResults.reduce((acc, result) => {
    const key = result.suite || "Other";
    if (!acc[key]) acc[key] = [];
    acc[key].push(result);
    return acc;
  }, {} as Record<string, TestResult[]>);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">
              Automated Test Dashboard
            </h1>
            <p className="text-muted-foreground font-body mt-1">
              Comprehensive system testing with real-time diagnostics
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={runAllTests}
              disabled={isRunning}
              variant="gold"
              size="lg"
            >
              <Play className="w-4 h-4 mr-2" />
              Run All Tests
            </Button>
            {isRunning && (
              <>
                <Button variant="outline" size="icon" aria-label={isPaused ? "Resume tests" : "Pause tests"} onClick={pauseTests}>
                  {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </Button>
                <Button variant="destructive" size="icon" aria-label="Stop tests" onClick={stopTests}>
                  <XCircle className="w-4 h-4" />
                </Button>
              </>
            )}
            <Button variant="outline" size="icon" aria-label="Clear results" disabled={isRunning} onClick={() => setResults([])}>
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Progress Bar */}
        {isRunning && (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="py-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">
                  {isPaused ? "Paused" : "Running"}: {currentTest}
                </span>
                <span className="text-sm text-muted-foreground">
                  {Math.round(progress)}%
                </span>
              </div>
              <Progress value={progress} className="h-2" />
            </CardContent>
          </Card>
        )}

        {/* Stats Overview */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card>
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Tests</p>
                  <p className="text-2xl font-bold">{stats.total}</p>
                </div>
                <ClipboardList className="w-8 h-8 text-muted-foreground/30" />
              </div>
            </CardContent>
          </Card>
          <Card className="border-success/20 bg-success/5">
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-success">Passed</p>
                  <p className="text-2xl font-bold text-success">{stats.passed}</p>
                </div>
                <CheckCircle className="w-8 h-8 text-success/30" />
              </div>
            </CardContent>
          </Card>
          <Card className="border-destructive/20 bg-destructive/5">
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-destructive">Failed</p>
                  <p className="text-2xl font-bold text-destructive">{stats.failed}</p>
                </div>
                <XCircle className="w-8 h-8 text-destructive/30" />
              </div>
            </CardContent>
          </Card>
          <Card className="border-warning/20 bg-warning/5">
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-warning">Warnings</p>
                  <p className="text-2xl font-bold text-warning">{stats.warned}</p>
                </div>
                <AlertTriangle className="w-8 h-8 text-warning/30" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Success Rate</p>
                  <p className="text-2xl font-bold">{successRate}%</p>
                </div>
                <Activity className="w-8 h-8 text-muted-foreground/30" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Test Results */}
          <div className="lg:col-span-2 space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="font-display text-lg">Test Results</CardTitle>
                  <CardDescription>
                    {filteredResults.length} of {results.length} tests shown
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Show passed</span>
                    <Switch
                      checked={showPassedTests}
                      onCheckedChange={setShowPassedTests}
                    />
                  </div>
                  <Button variant="outline" size="sm" onClick={copyAllErrors}>
                    <Copy className="w-4 h-4 mr-2" />
                    Copy Errors
                  </Button>
                  <Button variant="outline" size="sm" onClick={exportReport}>
                    <Download className="w-4 h-4 mr-2" />
                    Export
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[500px]">
                  {Object.entries(groupedResults).length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <Terminal className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>Run tests to see results</p>
                    </div>
                  ) : (
                    <Accordion type="multiple" className="space-y-2">
                      {Object.entries(groupedResults).map(([suite, suiteResults]) => {
                        const suiteStats = {
                          passed: suiteResults.filter(r => r.status === "pass").length,
                          failed: suiteResults.filter(r => r.status === "fail").length,
                          total: suiteResults.length,
                        };
                        
                        return (
                          <AccordionItem key={suite} value={suite} className="border rounded-lg px-4">
                            <AccordionTrigger className="hover:no-underline">
                              <div className="flex items-center gap-3">
                                {getCategoryIcon(suiteResults[0]?.category as TestCategory)}
                                <span className="font-medium">{suite}</span>
                                <div className="flex gap-1">
                                  <Badge variant="outline" className="bg-success/10 text-success">
                                    {suiteStats.passed}
                                  </Badge>
                                  {suiteStats.failed > 0 && (
                                    <Badge variant="outline" className="bg-destructive/10 text-destructive">
                                      {suiteStats.failed}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </AccordionTrigger>
                            <AccordionContent>
                              <div className="space-y-2 pt-2">
                                {suiteResults.map((result, idx) => (
                                  <motion.div
                                    key={`${result.name}-${idx}`}
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className={`flex items-start justify-between p-3 rounded-lg ${
                                      result.status === "fail" 
                                        ? "bg-destructive/5 border border-destructive/20" 
                                        : result.status === "warn"
                                        ? "bg-warning/5 border border-warning/20"
                                        : "bg-muted/30"
                                    }`}
                                  >
                                    <div className="flex-1">
                                      <div className="flex items-start gap-3">
                                        {getStatusIcon(result.status)}
                                        <div className="flex-1">
                                          <p className="font-medium text-sm">{result.name}</p>
                                          {result.error && (
                                            <div className="mt-2 p-2 bg-background/50 rounded text-xs text-destructive font-mono">
                                              <p className="font-semibold mb-1">Error:</p>
                                              <p>{result.error}</p>
                                            </div>
                                          )}
                                          {result.fix && (
                                            <div className="mt-2 p-2 bg-success/5 rounded text-xs text-success border border-success/20">
                                              <p className="font-semibold mb-1">💡 Suggested Fix:</p>
                                              <p>{result.fix}</p>
                                            </div>
                                          )}
                                          {result.details && (
                                            <p className="text-xs text-muted-foreground mt-2">
                                              ℹ️ {result.details}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 ml-4">
                                      {result.duration && (
                                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                                          {result.duration}ms
                                        </span>
                                      )}
                                      {result.error && (
                                        <Button
                                          variant="ghost"
                                          size="iconSm"
                                          onClick={() => copyToClipboard(
                                            `Test: ${result.name}\nSuite: ${result.suite}\nError: ${result.error}\nDetails: ${result.details || "N/A"}\nFix: ${result.fix || "N/A"}`
                                          )}
                                        >
                                          <Copy className="w-3 h-3" />
                                        </Button>
                                      )}
                                    </div>
                                  </motion.div>
                                ))}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        );
                      })}
                    </Accordion>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Console & Controls */}
          <div className="space-y-4">
            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle className="font-display text-lg flex items-center gap-2">
                  <Zap className="w-5 h-5 text-primary" />
                  Quick Actions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    // Run only API tests
                    setSelectedCategory("api");
                    runAllTests();
                  }}
                  disabled={isRunning}
                >
                  <Globe className="w-4 h-4 mr-2" />
                  Test API Endpoints
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    setSelectedCategory("auth");
                    runAllTests();
                  }}
                  disabled={isRunning}
                >
                  <Shield className="w-4 h-4 mr-2" />
                  Test Authentication
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    setSelectedCategory("database");
                    runAllTests();
                  }}
                  disabled={isRunning}
                >
                  <Database className="w-4 h-4 mr-2" />
                  Test Database
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    setSelectedCategory("security");
                    runAllTests();
                  }}
                  disabled={isRunning}
                >
                  <Lock className="w-4 h-4 mr-2" />
                  Security Scan
                </Button>
              </CardContent>
            </Card>

            {/* Console Output */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between py-3">
                <CardTitle className="font-display text-lg flex items-center gap-2">
                  <Terminal className="w-5 h-5 text-primary" />
                  Console
                </CardTitle>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => copyToClipboard(logs.join("\n"))}
                  >
                    <Copy className="w-3 h-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => setLogs([])}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[300px] bg-zinc-950 rounded-lg p-3">
                  <pre className="text-xs font-mono text-green-400 whitespace-pre-wrap">
                    {logs.length === 0 ? (
                      <span className="text-zinc-500">
                        // Console output will appear here...
                      </span>
                    ) : (
                      logs.map((log, idx) => (
                        <div key={idx} className="hover:bg-zinc-800/50">
                          {log}
                        </div>
                      ))
                    )}
                    <div ref={logsEndRef} />
                  </pre>
                </ScrollArea>
              </CardContent>
            </Card>

            {/* Test Configuration */}
            <Card>
              <CardHeader>
                <CardTitle className="font-display text-lg">Configuration</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm">Auto-run on load</span>
                  <Switch checked={false} disabled aria-label="Auto-run on load" />
                </div>
                <p className="text-xs text-muted-foreground">Automatic execution is blocked pending separate authorization.</p>
                <div className="flex items-center justify-between">
                  <span className="text-sm">Stop on first failure</span>
                  <Switch />
                </div>
                <Separator />
                <div className="text-xs text-muted-foreground">
                  <p>API Base: {API_BASE_URL}</p>
                  <p>Test Suites: {testSuites.length}</p>
                  <p>Total Tests: {testSuites.reduce((acc, s) => acc + s.tests.length, 0)}</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AutomatedTestDashboard;
