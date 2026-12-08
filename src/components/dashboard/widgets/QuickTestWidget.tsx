import api from "@/lib/api";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  ExternalLink,
  Activity,
  Zap,
  Copy,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";

import { API_BASE_URL } from "@/config/constants";

interface QuickTestResult {
  name: string;
  status: "pass" | "fail" | "warn" | "pending";
  duration?: number;
  error?: string;
}

interface LastRunData {
  timestamp: string;
  results: QuickTestResult[];
  stats: {
    passed: number;
    failed: number;
    warned: number;
    total: number;
  };
}

const STORAGE_KEY = "academixy_last_quick_test";

export const QuickTestWidget = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTest, setCurrentTest] = useState("");
  const [results, setResults] = useState<QuickTestResult[]>([]);
  const [lastRun, setLastRun] = useState<LastRunData | null>(null);

  // Load last run from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setLastRun(JSON.parse(stored));
      } catch {
        // Invalid data, ignore
      }
    }
  }, []);

  const quickTests = [
    {
      name: "API Ping",
      run: async () => {
        const res = await fetch(`${API_BASE_URL}/ping`, { method: "GET" });
        const data = await res.json();
        if (data.pong) return { status: "pass" as const };
        return { status: "fail" as const, error: "Invalid response" };
      },
    },
    {
      name: "Health Check",
      run: async () => {
        const res = await fetch(`${API_BASE_URL}/health`);
        const data = await res.json();
        if (data.status === "healthy") return { status: "pass" as const };
        if (data.status === "unhealthy") return { status: "fail" as const, error: "Unhealthy" };
        return { status: "warn" as const, error: "Unknown status" };
      },
    },
    {
      name: "Database",
      run: async () => {
        const res = await fetch(`${API_BASE_URL}/health`);
        const data = await res.json();
        if (data.checks?.database?.status === "pass") return { status: "pass" as const };
        return { status: "fail" as const, error: data.checks?.database?.message || "DB error" };
      },
    },
    {
      name: "Auth Endpoint",
      run: async () => {
        const res = await fetch(`${API_BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "", password: "" }),
        });
        // 400/401 is expected, 500 is bad
        if (res.status === 500) {
          const data = await res.json().catch(() => ({}));
          return { status: "fail" as const, error: data.error || "Server error" };
        }
        return { status: "pass" as const };
      },
    },
    {
      name: "Students API",
      run: async () => {
        const token = api.getToken();
        const res = await fetch(`${API_BASE_URL}/students?limit=1`, {
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (res.status === 401) return { status: "warn" as const, error: "Not authenticated" };
        if (res.status === 500) return { status: "fail" as const, error: "Server error" };
        if (res.ok) return { status: "pass" as const };
        return { status: "warn" as const, error: `Status: ${res.status}` };
      },
    },
  ];

  const runQuickTests = async () => {
    if (isRunning) return;
    
    setIsRunning(true);
    setProgress(0);
    setResults([]);

    const testResults: QuickTestResult[] = [];

    for (let i = 0; i < quickTests.length; i++) {
      const test = quickTests[i];
      setCurrentTest(test.name);
      
      const startTime = Date.now();
      try {
        const result = await Promise.race([
          test.run(),
          new Promise<{ status: "fail"; error: string }>((_, reject) =>
            setTimeout(() => reject({ status: "fail", error: "Timeout" }), 5000)
          ),
        ]);
        const duration = Date.now() - startTime;
        testResults.push({ name: test.name, ...result, duration });
      } catch (error: unknown) {
        testResults.push({
          name: test.name,
          status: "fail",
          error: (typeof error === 'object' && error !== null && 'error' in error ? String(error.error) : '') || (error instanceof Error ? error.message : String(error)) || "Failed",
          duration: Date.now() - startTime,
        });
      }

      setResults([...testResults]);
      setProgress(((i + 1) / quickTests.length) * 100);
    }

    // Calculate stats
    const stats = {
      passed: testResults.filter(r => r.status === "pass").length,
      failed: testResults.filter(r => r.status === "fail").length,
      warned: testResults.filter(r => r.status === "warn").length,
      total: testResults.length,
    };

    // Save to localStorage
    const runData: LastRunData = {
      timestamp: new Date().toISOString(),
      results: testResults,
      stats,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(runData));
    setLastRun(runData);

    setIsRunning(false);
    setCurrentTest("");

    toast({
      title: stats.failed > 0 ? "Tests Completed with Failures" : "All Tests Passed",
      description: `${stats.passed}/${stats.total} passed`,
      variant: stats.failed > 0 ? "destructive" : "default",
    });
  };

  const copyErrors = () => {
    const displayResults = results.length > 0 ? results : lastRun?.results || [];
    const errors = displayResults
      .filter(r => r.status === "fail" || r.status === "warn")
      .map(r => `${r.name}: ${r.error}`)
      .join("\n");
    navigator.clipboard.writeText(errors || "No errors");
    toast({ title: "Copied to clipboard" });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pass":
        return <CheckCircle className="w-4 h-4 text-success" />;
      case "fail":
        return <XCircle className="w-4 h-4 text-destructive" />;
      case "warn":
        return <AlertTriangle className="w-4 h-4 text-warning" />;
      default:
        return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const displayResults = results.length > 0 ? results : lastRun?.results || [];
  const displayStats = results.length > 0 
    ? {
        passed: results.filter(r => r.status === "pass").length,
        failed: results.filter(r => r.status === "fail").length,
        warned: results.filter(r => r.status === "warn").length,
        total: results.length,
      }
    : lastRun?.stats || { passed: 0, failed: 0, warned: 0, total: 0 };

  const successRate = displayStats.total > 0 
    ? Math.round((displayStats.passed / displayStats.total) * 100) 
    : 0;

  const getOverallStatus = () => {
    if (displayStats.failed > 0) return { color: "text-destructive", label: "Issues Detected" };
    if (displayStats.warned > 0) return { color: "text-warning", label: "Warnings" };
    if (displayStats.passed > 0) return { color: "text-success", label: "All Systems Go" };
    return { color: "text-muted-foreground", label: "Not Run Yet" };
  };

  const overallStatus = getOverallStatus();

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="font-display text-lg flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            Quick System Test
          </CardTitle>
          <div className="flex items-center gap-2">
            {displayStats.failed > 0 && (
              <Button variant="ghost" size="iconSm" onClick={copyErrors}>
                <Copy className="w-4 h-4" />
              </Button>
            )}
            <Button
              variant="gold"
              size="sm"
              onClick={runQuickTests}
              disabled={isRunning}
            >
              {isRunning ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              {isRunning ? "Running..." : "Run Tests"}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Bar (when running) */}
        {isRunning && (
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{currentTest}</span>
              <span className="text-muted-foreground">{Math.round(progress)}%</span>
            </div>
            <Progress value={progress} className="h-1.5" />
          </div>
        )}

        {/* Status Summary */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`flex items-center gap-1.5 ${overallStatus.color}`}>
              <Activity className="w-4 h-4" />
              <span className="font-medium text-sm">{overallStatus.label}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-success/10 text-success">
              {displayStats.passed} Pass
            </Badge>
            {displayStats.failed > 0 && (
              <Badge variant="outline" className="bg-destructive/10 text-destructive">
                {displayStats.failed} Fail
              </Badge>
            )}
            {displayStats.warned > 0 && (
              <Badge variant="outline" className="bg-warning/10 text-warning">
                {displayStats.warned} Warn
              </Badge>
            )}
          </div>
        </div>

        {/* Test Results */}
        <div className="space-y-1.5">
          <AnimatePresence mode="popLayout">
            {displayResults.map((result, idx) => (
              <motion.div
                key={`${result.name}-${idx}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ delay: idx * 0.05 }}
                className={`flex items-center justify-between py-2 px-3 rounded-lg ${
                  result.status === "fail"
                    ? "bg-destructive/5"
                    : result.status === "warn"
                    ? "bg-warning/5"
                    : "bg-muted/30"
                }`}
              >
                <div className="flex items-center gap-2">
                  {getStatusIcon(result.status)}
                  <span className="text-sm font-medium">{result.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  {result.error && (
                    <span className="text-xs text-muted-foreground max-w-[120px] truncate">
                      {result.error}
                    </span>
                  )}
                  {result.duration && (
                    <span className="text-xs text-muted-foreground">{result.duration}ms</span>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Last Run Info & View Full */}
        {lastRun && !isRunning && (
          <>
            <Separator />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Last run: {new Date(lastRun.timestamp).toLocaleString("en-ZA", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={() => navigate("/dashboard/developer/automated-tests")}
              >
                Full Test Suite
                <ExternalLink className="w-3 h-3 ml-1" />
              </Button>
            </div>
          </>
        )}

        {/* Empty State */}
        {displayResults.length === 0 && !isRunning && (
          <div className="text-center py-4 text-muted-foreground">
            <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Click "Run Tests" to check system health</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
