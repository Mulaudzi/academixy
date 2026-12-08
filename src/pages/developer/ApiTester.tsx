import api from "@/lib/api";
import { API_BASE_URL } from "@/config/constants";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  Send,
  Play,
  Copy,
  Download,
  Clock,
  CheckCircle,
  XCircle,
  ChevronDown,
  Code,
  FileJson,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const endpoints = [
  { method: "GET", path: "/auth/me", description: "Get current user" },
  { method: "POST", path: "/auth/login", description: "User login" },
  { method: "GET", path: "/students", description: "List all students" },
  { method: "POST", path: "/students", description: "Create student" },
  { method: "GET", path: "/teachers", description: "List all teachers" },
  { method: "GET", path: "/parents", description: "List all parents" },
  { method: "GET", path: "/classes", description: "List all classes" },
  { method: "GET", path: "/invoices", description: "List invoices" },
  { method: "POST", path: "/invoices", description: "Create invoice" },
  { method: "GET", path: "/dashboard/stats/:school_id", description: "Dashboard stats" },
];

interface RequestHistory {
  id: number;
  method: string;
  path: string;
  status: number;
  duration: number;
  timestamp: Date;
}

const ApiTester = () => {
  const [method, setMethod] = useState("GET");
  const [endpoint, setEndpoint] = useState("/students");
  const [requestBody, setRequestBody] = useState("{}");
  const [response, setResponse] = useState<unknown>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [history, setHistory] = useState<RequestHistory[]>([]);
  const { toast } = useToast();

  const baseUrl = API_BASE_URL;

  const handleSendRequest = async () => {
    setIsLoading(true);
    const startTime = Date.now();

    try {
      const url = `${baseUrl}${endpoint}`;
      const options: RequestInit = {
        method,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${api.getToken() || ""}`,
        },
      };

      if (method !== "GET" && method !== "DELETE") {
        try {
          options.body = JSON.stringify(JSON.parse(requestBody));
        } catch {
          toast({
            title: "Invalid JSON",
            description: "Please enter valid JSON in the request body",
            variant: "destructive",
          });
          setIsLoading(false);
          return;
        }
      }

      const res = await fetch(url, options);
      const duration = Date.now() - startTime;
      setResponseTime(duration);

      const data = await res.json();
      setResponse(data);

      // Add to history
      setHistory((prev) => [
        {
          id: Date.now(),
          method,
          path: endpoint,
          status: res.status,
          duration,
          timestamp: new Date(),
        },
        ...prev.slice(0, 9),
      ]);

      toast({
        title: res.ok ? "Request Successful" : "Request Failed",
        description: `Status: ${res.status} | Time: ${duration}ms`,
        variant: res.ok ? "default" : "destructive",
      });
    } catch (error: unknown) {
      setResponseTime(Date.now() - startTime);
      setResponse({ error: (error instanceof Error ? error.message : String(error)) || "Network error" });
      toast({
        title: "Request Failed",
        description: (error instanceof Error ? error.message : String(error)) || "Unable to connect to API",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyResponse = () => {
    navigator.clipboard.writeText(JSON.stringify(response, null, 2));
    toast({ title: "Copied to clipboard" });
  };

  const getMethodColor = (m: string) => {
    switch (m) {
      case "GET": return "bg-success/10 text-success";
      case "POST": return "bg-primary/10 text-primary";
      case "PUT": return "bg-warning/10 text-warning";
      case "DELETE": return "bg-destructive/10 text-destructive";
      default: return "bg-muted text-muted-foreground";
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">API Tester</h1>
          <p className="text-muted-foreground font-body mt-1">
            Test and debug Academixy API endpoints
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Request Builder */}
          <div className="lg:col-span-2 space-y-4">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display text-lg flex items-center gap-2">
                  <Send className="w-5 h-5 text-primary" />
                  Request Builder
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* URL Bar */}
                <div className="flex gap-2">
                  <Select value={method} onValueChange={setMethod}>
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["GET", "POST", "PUT", "DELETE"].map((m) => (
                        <SelectItem key={m} value={m}>
                          <span className={getMethodColor(m)}>{m}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex-1 flex items-center gap-0 border rounded-lg overflow-hidden">
                    <span className="px-3 py-2 bg-muted text-sm text-muted-foreground border-r">
                      {baseUrl}
                    </span>
                    <Input
                      value={endpoint}
                      onChange={(e) => setEndpoint(e.target.value)}
                      placeholder="/endpoint"
                      className="border-0 rounded-none"
                    />
                  </div>
                  <Button onClick={handleSendRequest} disabled={isLoading} variant="gold">
                    <Play className="w-4 h-4 mr-2" />
                    {isLoading ? "Sending..." : "Send"}
                  </Button>
                </div>

                {/* Quick Endpoints */}
                <div className="flex flex-wrap gap-2">
                  {endpoints.slice(0, 6).map((ep) => (
                    <Button
                      key={ep.path}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setMethod(ep.method);
                        setEndpoint(ep.path);
                      }}
                      className="text-xs"
                    >
                      <span className={`mr-1 ${getMethodColor(ep.method)}`}>{ep.method}</span>
                      {ep.path}
                    </Button>
                  ))}
                </div>

                {/* Request Body */}
                {(method === "POST" || method === "PUT") && (
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Request Body (JSON)
                    </label>
                    <Textarea
                      value={requestBody}
                      onChange={(e) => setRequestBody(e.target.value)}
                      placeholder='{"key": "value"}'
                      className="font-mono text-sm min-h-[120px]"
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Response */}
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="font-display text-lg flex items-center gap-2">
                  <FileJson className="w-5 h-5 text-primary" />
                  Response
                  {responseTime !== null && (
                    <Badge variant="outline" className="ml-2">
                      <Clock className="w-3 h-3 mr-1" />
                      {responseTime}ms
                    </Badge>
                  )}
                </CardTitle>
                {response && (
                  <div className="flex gap-2">
                    <Button variant="ghost" size="iconSm" onClick={handleCopyResponse}>
                      <Copy className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="iconSm">
                      <Download className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {response ? (
                  <pre className="bg-muted/50 p-4 rounded-lg overflow-auto max-h-[400px] text-sm font-mono">
                    {JSON.stringify(response, null, 2)}
                  </pre>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <Code className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>Send a request to see the response</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* History Sidebar */}
          <div className="space-y-4">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display text-lg flex items-center gap-2">
                  <Clock className="w-5 h-5 text-primary" />
                  Recent Requests
                </CardTitle>
              </CardHeader>
              <CardContent>
                {history.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No requests yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {history.map((req) => (
                      <motion.div
                        key={req.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-muted/50 cursor-pointer"
                        onClick={() => {
                          setMethod(req.method);
                          setEndpoint(req.path);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-mono px-1.5 py-0.5 rounded ${getMethodColor(req.method)}`}>
                            {req.method}
                          </span>
                          <span className="text-sm truncate max-w-[120px]">{req.path}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {req.status < 400 ? (
                            <CheckCircle className="w-4 h-4 text-success" />
                          ) : (
                            <XCircle className="w-4 h-4 text-destructive" />
                          )}
                          <span className="text-xs text-muted-foreground">{req.duration}ms</span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Available Endpoints */}
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display text-lg">Available Endpoints</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-[300px] overflow-auto">
                  {endpoints.map((ep) => (
                    <div
                      key={ep.path}
                      className="flex items-center gap-2 p-2 rounded hover:bg-muted/50 cursor-pointer text-sm"
                      onClick={() => {
                        setMethod(ep.method);
                        setEndpoint(ep.path);
                      }}
                    >
                      <Badge className={getMethodColor(ep.method)}>{ep.method}</Badge>
                      <span className="font-mono">{ep.path}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default ApiTester;
