import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Send,
  Users,
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  FileText,
  Loader2,
  GraduationCap,
  School,
  UserCheck,
  AlertTriangle,
  Eye,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";

interface RecipientOption {
  entity_code?: string;
  name: string;
  count: number;
  type: "everyone" | "grade" | "class" | "specific" | "custom";
}

interface Template {
  id: number;
  entity_code?: string;
  name: string;
  type: "sms" | "email";
  subject?: string;
  content: string;
}

interface Recipient {
  id: number;
  entity_code?: string;
  name: string;
  email?: string;
  phone?: string;
  type: "student" | "parent" | "teacher" | "staff";
}

const BulkMessaging = () => {
  const { currentViewRole } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Check role access - only Admin, Master, Developer allowed
  const allowedRoles = ["admin", "master", "developer"];
  const hasAccess = allowedRoles.includes(currentViewRole);

  // Wizard state
  const [step, setStep] = useState(1);
  const [messageType, setMessageType] = useState<"sms" | "email">("sms");
  
  // Recipients state
  const [recipientType, setRecipientType] = useState<"everyone" | "grade" | "class" | "specific" | "custom">("everyone");
  const [selectedGrades, setSelectedGrades] = useState<string[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [selectedRecipients, setSelectedRecipients] = useState<Recipient[]>([]);
  const [customGroup, setCustomGroup] = useState<string>("");
  
  // Data from API
  const [grades, setGrades] = useState<{ id: string; entity_code?: string; name: string; count: number }[]>([]);
  const [classes, setClasses] = useState<{ id: string; entity_code?: string; name: string; grade: string; count: number }[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [allRecipients, setAllRecipients] = useState<Recipient[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Message state
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  
  // Sending state
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  
  // Preview state
  const [previewRecipients, setPreviewRecipients] = useState<Recipient[]>([]);

  // Load initial data
  useEffect(() => {
    if (!hasAccess) return;
    
    const loadData = async () => {
      setIsLoading(true);
      try {
        const delivery=await api.getCommunicationDeliveryStatus();
        setDeliveryEnabled(delivery.data.enabled);
        // Load classes
        const classesRes = await api.getClasses();
        if (classesRes.success && Array.isArray(classesRes.data)) {
          const classData = classesRes.data.map((c: { id: number; name: string; grade: string; student_count?: number }) => ({
            id: String(c.id),
            name: c.name,
            grade: c.grade || '',
            count: c.student_count || 0,
          }));
          setClasses(classData);
          
          // Extract unique grades
          const gradeSet = new Map<string, number>();
          classData.forEach((c) => {
            const current = gradeSet.get(c.grade) || 0;
            gradeSet.set(c.grade, current + c.count);
          });
          setGrades(Array.from(gradeSet.entries()).map(([id, count]) => ({
            id,
            name: `Grade ${id}`,
            count,
          })));
        }

        // Load templates
        const templatesRes = await api.getTemplates();
        if (templatesRes.success && Array.isArray(templatesRes.data)) {
          setTemplates(templatesRes.data.map((t: { id: number; name: string; type: "sms" | "email"; subject?: string; content: string }) => ({
            id: t.id,
            name: t.name,
            type: t.type,
            subject: t.subject,
            content: t.content,
          })));
        }

        // Load all possible recipients (students + parents)
        const [studentsRes, parentsRes] = await Promise.all([
          api.getStudents({ limit: 500 }),
          api.getParents({ limit: 500 }),
        ]);

        const recipients: Recipient[] = [];
        
        if (studentsRes.success && Array.isArray(studentsRes.data)) {
          studentsRes.data.forEach((s: { id: number; first_name: string; last_name: string; email?: string; phone?: string }) => {
            recipients.push({
              id: s.id,
              name: `${s.first_name} ${s.last_name}`,
              email: s.email,
              phone: s.phone,
              type: "student",
            });
          });
        }
        
        if (parentsRes.success && Array.isArray(parentsRes.data)) {
          parentsRes.data.forEach((p: { id: number; first_name: string; last_name: string; email?: string; phone?: string }) => {
            recipients.push({
              id: p.id,
              name: `${p.first_name} ${p.last_name}`,
              email: p.email,
              phone: p.phone,
              type: "parent",
            });
          });
        }
        
        setAllRecipients(recipients);
      } catch (error) {
        console.error("Failed to load data:", error);
        toast({
          title: "Error",
          description: "Failed to load messaging data",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };
    
    loadData();
  }, [hasAccess, toast]);

  // Calculate total recipients based on selection
  const calculateTotalRecipients = (): number => {
    switch (recipientType) {
      case "everyone":
        return allRecipients.length;
      case "grade":
        return selectedGrades.reduce((sum, g) => {
          const grade = grades.find((gr) => gr.id === g);
          return sum + (grade?.count || 0);
        }, 0);
      case "class":
        return selectedClasses.reduce((sum, c) => {
          const cls = classes.find((cl) => cl.id === c);
          return sum + (cls?.count || 0);
        }, 0);
      case "specific":
        return selectedRecipients.length;
      case "custom":
        // Custom groups like "overdue fees" - estimate
        if (customGroup === "overdue_fees") return Math.floor(allRecipients.length * 0.1);
        if (customGroup === "at_risk") return Math.floor(allRecipients.length * 0.05);
        return 0;
      default:
        return 0;
    }
  };

  const totalRecipients = calculateTotalRecipients();

  // Update preview recipients when selection changes
  useEffect(() => {
    const getPreview = () => {
      let preview: Recipient[] = [];
      
      switch (recipientType) {
        case "everyone":
          preview = allRecipients.slice(0, 5);
          break;
        case "specific":
          preview = selectedRecipients.slice(0, 5);
          break;
        default:
          preview = allRecipients.slice(0, 5);
      }
      
      setPreviewRecipients(preview);
    };
    
    getPreview();
  }, [recipientType, selectedRecipients, allRecipients]);

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = templates.find((t) => String(t.id) === templateId);
    if (template) {
      setMessage(template.content);
      if (template.subject) setSubject(template.subject);
    }
  };

  const toggleGrade = (gradeId: string) => {
    setSelectedGrades((prev) =>
      prev.includes(gradeId) ? prev.filter((g) => g !== gradeId) : [...prev, gradeId]
    );
  };

  const toggleClass = (classId: string) => {
    setSelectedClasses((prev) =>
      prev.includes(classId) ? prev.filter((c) => c !== classId) : [...prev, classId]
    );
  };

  const toggleRecipient = (recipient: Recipient) => {
    setSelectedRecipients((prev) =>
      prev.some((r) => r.id === recipient.id && r.type === recipient.type)
        ? prev.filter((r) => !(r.id === recipient.id && r.type === recipient.type))
        : [...prev, recipient]
    );
  };

  const filteredRecipients = allRecipients.filter((r) =>
    r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSend = async () => {
    if (totalRecipients === 0) {
      toast({
        title: "No Recipients",
        description: "Please select at least one recipient.",
        variant: "destructive",
      });
      return;
    }
    
    if (!message.trim()) {
      toast({
        title: "No Message",
        description: "Please enter a message.",
        variant: "destructive",
      });
      return;
    }

    if (messageType === "email" && !subject.trim()) {
      toast({
        title: "No Subject",
        description: "Please enter an email subject.",
        variant: "destructive",
      });
      return;
    }

    setIsSending(true);
    setSendProgress(0);

    try {
      // Build recipient list based on selection type
      let recipientList: { id: number; name: string; email?: string; phone?: string; type: string }[] = [];
      
      switch (recipientType) {
        case "everyone":
          recipientList = allRecipients.map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone,
            type: r.type,
          }));
          break;
        case "specific":
          recipientList = selectedRecipients.map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone,
            type: r.type,
          }));
          break;
        default:
          // For grade/class/custom, we'd need to filter recipients accordingly
          recipientList = allRecipients.slice(0, totalRecipients).map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone,
            type: r.type,
          }));
      }

      // Simulate progress while sending
      const progressInterval = setInterval(() => {
        setSendProgress((prev) => Math.min(prev + 10, 90));
      }, 500);

      const response = await api.sendBulkMessage({
        school_id: 1,
        type: messageType,
        subject: messageType === "email" ? subject : undefined,
        content: message,
        template_id: selectedTemplate ? parseInt(selectedTemplate) : undefined,
        recipients: recipientList,
        recipient_selection: {
          type: recipientType,
          grades: selectedGrades,
          classes: selectedClasses,
          custom_group: customGroup,
        },
      });

      clearInterval(progressInterval);
      setSendProgress(100);

      if (response.success) {
        const data = response.data as { sent?: number; failed?: number } | null;
        toast({
          title: "Messages Sent Successfully",
          description: `Sent ${data?.sent || totalRecipients} ${messageType === "sms" ? "SMS" : "email"} messages. ${data?.failed || 0} failed.`,
        });

        // Reset form
        setStep(1);
        setSelectedGrades([]);
        setSelectedClasses([]);
        setSelectedRecipients([]);
        setCustomGroup("");
        setMessage("");
        setSubject("");
        setSelectedTemplate("");
      } else {
        throw new Error(response.message || "Failed to send messages");
      }
    } catch (error: unknown) {
      toast({
        title: "Send Failed",
        description: (error instanceof Error ? error.message : String(error)) || "Failed to send messages. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
      setSendProgress(0);
    }
  };

  // Access denied screen
  if (!hasAccess) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
          <AlertTriangle className="w-16 h-16 text-destructive mb-4" />
          <h1 className="text-2xl font-bold text-foreground mb-2">Access Denied</h1>
          <p className="text-muted-foreground mb-4">
            Bulk messaging is only available to Administrators and Master users.
          </p>
          <Button onClick={() => navigate("/dashboard")}>Return to Dashboard</Button>
        </div>
      </DashboardLayout>
    );
  }

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Bulk Messaging Center</h1>
            <p className="text-muted-foreground font-body mt-1">
              Send SMS or email to students, parents, and staff
            </p>
          </div>
          <Badge variant="outline" className="self-start">
            Step {step} of 4
          </Badge>
        </div>
        {!deliveryEnabled&&<div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Message preparation, recipients and templates are available. External SMS/email delivery is not enabled yet, so you can review drafts but cannot send them.</div>}

        {/* Progress Steps */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {[
            { num: 1, label: "Type", icon: MessageSquare },
            { num: 2, label: "Recipients", icon: Users },
            { num: 3, label: "Compose", icon: FileText },
            { num: 4, label: "Preview & Send", icon: Send },
          ].map((s, idx) => (
            <div key={s.num} className="flex items-center">
              <button
                onClick={() => s.num < step && setStep(s.num)}
                disabled={s.num > step}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                  step === s.num
                    ? "bg-primary text-primary-foreground"
                    : step > s.num
                    ? "bg-primary/20 text-primary cursor-pointer hover:bg-primary/30"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                <s.icon className="w-4 h-4" />
                <span className="hidden sm:inline text-sm font-medium">{s.label}</span>
              </button>
              {idx < 3 && <ChevronRight className="w-4 h-4 text-muted-foreground mx-1" />}
            </div>
          ))}
        </div>

        {/* Step 1: Message Type */}
        {step === 1 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="grid lg:grid-cols-2 gap-6"
          >
            <Card
              className={`cursor-pointer transition-all hover:shadow-md ${
                messageType === "sms" ? "ring-2 ring-primary" : ""
              }`}
              onClick={() => setMessageType("sms")}
            >
              <CardHeader>
                <div className="flex items-center gap-4">
                  <div className={`p-4 rounded-xl ${messageType === "sms" ? "bg-primary" : "bg-muted"}`}>
                    <MessageSquare className={`w-8 h-8 ${messageType === "sms" ? "text-primary-foreground" : "text-muted-foreground"}`} />
                  </div>
                  <div>
                    <CardTitle>SMS Message</CardTitle>
                    <CardDescription>Send text messages to mobile phones</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> Instant delivery
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> 160 character limit
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> R0.35 per message
                  </li>
                </ul>
              </CardContent>
            </Card>

            <Card
              className={`cursor-pointer transition-all hover:shadow-md ${
                messageType === "email" ? "ring-2 ring-primary" : ""
              }`}
              onClick={() => setMessageType("email")}
            >
              <CardHeader>
                <div className="flex items-center gap-4">
                  <div className={`p-4 rounded-xl ${messageType === "email" ? "bg-primary" : "bg-muted"}`}>
                    <Mail className={`w-8 h-8 ${messageType === "email" ? "text-primary-foreground" : "text-muted-foreground"}`} />
                  </div>
                  <div>
                    <CardTitle>Email Message</CardTitle>
                    <CardDescription>Send emails with rich content</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> Rich text formatting
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> Attachments supported
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> Free to send
                  </li>
                </ul>
              </CardContent>
            </Card>

            <div className="lg:col-span-2 flex justify-end">
              <Button onClick={() => setStep(2)}>
                Continue <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </motion.div>
        )}

        {/* Step 2: Select Recipients */}
        {step === 2 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6"
          >
            <Tabs value={recipientType} onValueChange={(v) => setRecipientType(v as typeof recipientType)}>
              <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="everyone">Everyone</TabsTrigger>
                <TabsTrigger value="grade">By Grade</TabsTrigger>
                <TabsTrigger value="class">By Class</TabsTrigger>
                <TabsTrigger value="specific">Specific</TabsTrigger>
                <TabsTrigger value="custom">Custom Group</TabsTrigger>
              </TabsList>

              <TabsContent value="everyone" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="w-5 h-5" />
                      Send to Everyone
                    </CardTitle>
                    <CardDescription>
                      This will send to all {allRecipients.length} students and parents
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 p-4 bg-primary/5 rounded-lg">
                      <CheckCircle2 className="w-6 h-6 text-primary" />
                      <div>
                        <p className="font-medium">{allRecipients.length} recipients selected</p>
                        <p className="text-sm text-muted-foreground">
                          All students and parents will receive this message
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="grade" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <GraduationCap className="w-5 h-5" />
                      Select Grades
                    </CardTitle>
                    <CardDescription>Choose one or more grades</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {grades.map((grade) => (
                        <div
                          key={grade.entity_code}
                          onClick={() => toggleGrade(grade.id)}
                          className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                            selectedGrades.includes(grade.id)
                              ? "border-primary bg-primary/5"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Checkbox checked={selectedGrades.includes(grade.id)} />
                            <span className="font-medium">{grade.name}</span>
                          </div>
                          <Badge variant="secondary">{grade.count}</Badge>
                        </div>
                      ))}
                    </div>
                    {grades.length === 0 && (
                      <p className="text-muted-foreground text-center py-8">No grades found</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="class" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <School className="w-5 h-5" />
                      Select Classes
                    </CardTitle>
                    <CardDescription>Choose one or more classes</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[300px]">
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {classes.map((cls) => (
                          <div
                            key={cls.entity_code}
                            onClick={() => toggleClass(cls.id)}
                            className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                              selectedClasses.includes(cls.id)
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-primary/50"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Checkbox checked={selectedClasses.includes(cls.id)} />
                              <span className="font-medium">{cls.name}</span>
                            </div>
                            <Badge variant="secondary">{cls.count}</Badge>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                    {classes.length === 0 && (
                      <p className="text-muted-foreground text-center py-8">No classes found</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="specific" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <UserCheck className="w-5 h-5" />
                      Select Specific Recipients
                    </CardTitle>
                    <CardDescription>Search and select individual recipients</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Input
                      placeholder="Search by name or email..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      {selectedRecipients.map((r) => (
                        <Badge
                          key={`${r.type}-${r.entity_code}`}
                          variant="secondary"
                          className="cursor-pointer hover:bg-destructive/20"
                          onClick={() => toggleRecipient(r)}
                        >
                          {r.name} ×
                        </Badge>
                      ))}
                    </div>
                    <ScrollArea className="h-[250px] border rounded-lg">
                      <div className="divide-y">
                        {filteredRecipients.slice(0, 50).map((r) => (
                          <div
                            key={`${r.type}-${r.entity_code}`}
                            onClick={() => toggleRecipient(r)}
                            className={`flex items-center justify-between p-3 cursor-pointer transition-colors ${
                              selectedRecipients.some((sr) => sr.id === r.id && sr.type === r.type)
                                ? "bg-primary/5"
                                : "hover:bg-muted/50"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <Checkbox
                                checked={selectedRecipients.some((sr) => sr.id === r.id && sr.type === r.type)}
                              />
                              <div>
                                <p className="font-medium">{r.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {r.email || r.phone || "No contact"}
                                </p>
                              </div>
                            </div>
                            <Badge variant="outline" className="capitalize">
                              {r.type}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="custom" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <AlertCircle className="w-5 h-5" />
                      Custom Groups
                    </CardTitle>
                    <CardDescription>Select a predefined custom group</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-3">
                      {([
                        { id: "overdue_fees", name: "Parents with Overdue Fees", icon: AlertTriangle, count: Math.floor(allRecipients.length * 0.1) },
                        { id: "at_risk", name: "At-Risk Students (Low Attendance)", icon: AlertCircle, count: Math.floor(allRecipients.length * 0.05) },
                        { id: "new_admissions", name: "New Admissions (This Term)", icon: UserCheck, count: Math.floor(allRecipients.length * 0.08) },
                      ] as {id: string; entity_code?: string; name: string; icon: import('lucide-react').LucideIcon; count: number}[]).map((group) => (
                        <div
                          key={group.entity_code}
                          onClick={() => setCustomGroup(group.id)}
                          className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer transition-all ${
                            customGroup === group.entity_code
                              ? "border-primary bg-primary/5"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <group.icon className={`w-5 h-5 ${customGroup === group.entity_code ? "text-primary" : "text-muted-foreground"}`} />
                            <span className="font-medium">{group.name}</span>
                          </div>
                          <Badge variant="secondary">{group.count}</Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            <div className="flex items-center justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ChevronLeft className="w-4 h-4 mr-2" /> Back
              </Button>
              <div className="text-sm text-muted-foreground">
                {totalRecipients} recipients selected
              </div>
              <Button onClick={() => setStep(3)} disabled={totalRecipients === 0}>
                Continue <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </motion.div>
        )}

        {/* Step 3: Compose Message */}
        {step === 3 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="grid lg:grid-cols-3 gap-6"
          >
            <div className="lg:col-span-2 space-y-6">
              {/* Template Selection */}
              <Card>
                <CardHeader>
                  <CardTitle>Use Template (Optional)</CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={selectedTemplate} onValueChange={handleTemplateSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a template..." />
                    </SelectTrigger>
                    <SelectContent>
                      {templates
                        .filter((t) => t.type === messageType)
                        .map((t) => (
                          <SelectItem key={t.entity_code} value={String(t.id)}>
                            {t.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              {/* Message Composer */}
              <Card>
                <CardHeader>
                  <CardTitle>Compose Message</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {messageType === "email" && (
                    <div>
                      <Label>Subject</Label>
                      <Input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Email subject line..."
                      />
                    </div>
                  )}
                  <div>
                    <Label>
                      Message{" "}
                      {messageType === "sms" && (
                        <span className="text-muted-foreground">
                          ({message.length}/160 characters)
                        </span>
                      )}
                    </Label>
                    <Textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Type your message here..."
                      rows={messageType === "email" ? 10 : 4}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="text-sm text-muted-foreground">Insert placeholder:</span>
                    {["{student_name}", "{parent_name}", "{class}", "{date}", "{amount}", "{balance}"].map((p) => (
                      <Badge
                        key={p}
                        variant="outline"
                        className="cursor-pointer hover:bg-muted"
                        onClick={() => setMessage((prev) => prev + " " + p)}
                      >
                        {p}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Summary Sidebar */}
            <Card>
              <CardHeader>
                <CardTitle>Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <Badge variant="outline" className="capitalize">
                    {messageType}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Recipients</span>
                  <span className="font-bold">{totalRecipients}</span>
                </div>
                {messageType === "sms" && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Est. Cost</span>
                    <span className="font-mono">R {(totalRecipients * 0.35).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Characters</span>
                  <span className={message.length > 160 && messageType === "sms" ? "text-destructive" : ""}>
                    {message.length}
                  </span>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-3 flex items-center justify-between">
              <Button variant="outline" onClick={() => setStep(2)}>
                <ChevronLeft className="w-4 h-4 mr-2" /> Back
              </Button>
              <Button onClick={() => setStep(4)} disabled={!message.trim()}>
                Preview <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </motion.div>
        )}

        {/* Step 4: Preview & Send */}
        {step === 4 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="grid lg:grid-cols-2 gap-6"
          >
            {/* Preview */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="w-5 h-5" />
                  Message Preview
                </CardTitle>
                <CardDescription>How your message will appear</CardDescription>
              </CardHeader>
              <CardContent>
                <div className={`p-4 rounded-lg ${messageType === "email" ? "bg-card border" : "bg-muted"}`}>
                  {messageType === "email" && (
                    <div className="border-b pb-3 mb-3">
                      <p className="text-sm text-muted-foreground">Subject:</p>
                      <p className="font-medium">{subject || "(No subject)"}</p>
                    </div>
                  )}
                  <div className={messageType === "sms" ? "font-mono text-sm" : ""}>
                    {message || "(No message)"}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Sample Recipients */}
            <Card>
              <CardHeader>
                <CardTitle>Sample Recipients</CardTitle>
                <CardDescription>First 5 recipients who will receive this message</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {previewRecipients.map((r) => (
                    <div
                      key={`${r.type}-${r.entity_code}`}
                      className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                    >
                      <div>
                        <p className="font-medium">{r.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {messageType === "sms" ? r.phone || "No phone" : r.email || "No email"}
                        </p>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {r.type}
                      </Badge>
                    </div>
                  ))}
                  {totalRecipients > 5 && (
                    <p className="text-sm text-muted-foreground text-center">
                      ...and {totalRecipients - 5} more recipients
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Final Summary */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Ready to Send</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-muted/50 rounded-lg text-center">
                    <p className="text-2xl font-bold">{totalRecipients}</p>
                    <p className="text-sm text-muted-foreground">Recipients</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg text-center">
                    <p className="text-2xl font-bold capitalize">{messageType}</p>
                    <p className="text-sm text-muted-foreground">Type</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg text-center">
                    <p className="text-2xl font-bold">{message.length}</p>
                    <p className="text-sm text-muted-foreground">Characters</p>
                  </div>
                  {messageType === "sms" && (
                    <div className="p-4 bg-muted/50 rounded-lg text-center">
                      <p className="text-2xl font-bold">R {(totalRecipients * 0.35).toFixed(2)}</p>
                      <p className="text-sm text-muted-foreground">Est. Cost</p>
                    </div>
                  )}
                </div>

                {isSending && (
                  <div className="space-y-2">
                    <Progress value={sendProgress} />
                    <p className="text-sm text-center text-muted-foreground">
                      Sending... {sendProgress}%
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-4">
                  <Button variant="outline" onClick={() => setStep(3)} disabled={isSending}>
                    <ChevronLeft className="w-4 h-4 mr-2" /> Back
                  </Button>
                  <Button
                    variant="default"
                    size="lg"
                    onClick={handleSend}
                    disabled={isSending||!deliveryEnabled}
                    className="bg-primary hover:bg-primary/90"
                  >
                    {isSending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Sending...
                      </>
                    ) : deliveryEnabled ? (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        Send to {totalRecipients} Recipients
                      </>
                    ) : (
                      <>Delivery not enabled</>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default BulkMessaging;
