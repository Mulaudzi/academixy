import { useState } from "react";
import { motion } from "framer-motion";
import {
  Send,
  Users,
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  FileText,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

interface RecipientGroup {
  id: string;
  name: string;
  count: number;
  type: "all" | "class" | "grade" | "custom";
}

const recipientGroups: RecipientGroup[] = [
  { id: "all", name: "All Parents", count: 1247, type: "all" },
  { id: "grade8", name: "Grade 8 Parents", count: 156, type: "grade" },
  { id: "grade9", name: "Grade 9 Parents", count: 142, type: "grade" },
  { id: "grade10", name: "Grade 10 Parents", count: 138, type: "grade" },
  { id: "grade11", name: "Grade 11 Parents", count: 125, type: "grade" },
  { id: "grade12", name: "Grade 12 Parents", count: 118, type: "grade" },
  { id: "10a", name: "Class 10A Parents", count: 32, type: "class" },
  { id: "overdue", name: "Parents with Overdue Fees", count: 45, type: "custom" },
  { id: "teachers", name: "All Teachers", count: 89, type: "custom" },
];

const templates = [
  { id: "1", name: "Fee Reminder", type: "sms" },
  { id: "2", name: "Absence Notification", type: "sms" },
  { id: "3", name: "Invoice Email", type: "email" },
  { id: "4", name: "Event Announcement", type: "email" },
];

const BulkMessaging = () => {
  const [messageType, setMessageType] = useState<"sms" | "email">("sms");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const { toast } = useToast();

  const totalRecipients = selectedGroups.reduce((sum, id) => {
    const group = recipientGroups.find(g => g.id === id);
    return sum + (group?.count || 0);
  }, 0);

  const toggleGroup = (id: string) => {
    setSelectedGroups(prev =>
      prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]
    );
  };

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = templates.find(t => t.id === templateId);
    if (template) {
      if (template.name === "Fee Reminder") {
        setMessage("Dear {parent_name}, this is a reminder that fees of R{amount} for {student_name} are due on {due_date}. Ref: {invoice_number}");
      } else if (template.name === "Event Announcement") {
        setSubject("School Event - Academixy");
        setMessage("Dear Parents,\n\nWe are pleased to announce an upcoming event.\n\nPlease check the parent portal for details.\n\nBest regards,\nAcademixy");
      }
    }
  };

  const handleSend = async () => {
    if (selectedGroups.length === 0) {
      toast({ title: "No Recipients", description: "Please select at least one recipient group.", variant: "destructive" });
      return;
    }
    if (!message.trim()) {
      toast({ title: "No Message", description: "Please enter a message.", variant: "destructive" });
      return;
    }

    setIsSending(true);
    setSendProgress(0);

    // Simulate sending
    for (let i = 0; i <= 100; i += 10) {
      await new Promise(r => setTimeout(r, 200));
      setSendProgress(i);
    }

    setIsSending(false);
    toast({
      title: "Messages Sent",
      description: `Successfully queued ${totalRecipients} ${messageType === "sms" ? "SMS" : "email"} messages.`,
    });

    // Reset form
    setSelectedGroups([]);
    setMessage("");
    setSubject("");
    setSelectedTemplate("");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Bulk Messaging</h1>
            <p className="text-muted-foreground font-body mt-1">Send SMS or email to groups of parents, students, or staff</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Message Type */}
            <Card className="border-border">
              <CardHeader><CardTitle className="text-lg">Message Type</CardTitle></CardHeader>
              <CardContent>
                <div className="flex gap-4">
                  <Button
                    variant={messageType === "sms" ? "default" : "outline"}
                    className={messageType === "sms" ? "bg-primary" : ""}
                    onClick={() => setMessageType("sms")}
                  >
                    <MessageSquare className="w-4 h-4 mr-2" />SMS
                  </Button>
                  <Button
                    variant={messageType === "email" ? "default" : "outline"}
                    className={messageType === "email" ? "bg-primary" : ""}
                    onClick={() => setMessageType("email")}
                  >
                    <Mail className="w-4 h-4 mr-2" />Email
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Template Selection */}
            <Card className="border-border">
              <CardHeader><CardTitle className="text-lg">Use Template (Optional)</CardTitle></CardHeader>
              <CardContent>
                <Select value={selectedTemplate} onValueChange={handleTemplateSelect}>
                  <SelectTrigger><SelectValue placeholder="Select a template..." /></SelectTrigger>
                  <SelectContent>
                    {templates
                      .filter(t => t.type === messageType)
                      .map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            {/* Message Composer */}
            <Card className="border-border">
              <CardHeader><CardTitle className="text-lg">Compose Message</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {messageType === "email" && (
                  <div>
                    <Label>Subject</Label>
                    <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Email subject line..." />
                  </div>
                )}
                <div>
                  <Label>Message {messageType === "sms" && <span className="text-muted-foreground">({message.length}/160 characters)</span>}</Label>
                  <Textarea
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    placeholder="Type your message here..."
                    rows={messageType === "email" ? 8 : 4}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="text-sm text-muted-foreground">Insert:</span>
                  {["{student_name}", "{parent_name}", "{class}", "{date}"].map(p => (
                    <Badge
                      key={p}
                      variant="outline"
                      className="cursor-pointer hover:bg-muted"
                      onClick={() => setMessage(prev => prev + " " + p)}
                    >
                      {p}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recipients */}
          <div className="space-y-6">
            <Card className="border-border">
              <CardHeader><CardTitle className="text-lg">Select Recipients</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {recipientGroups.map(group => (
                  <div
                    key={group.id}
                    className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedGroups.includes(group.id) ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                    }`}
                    onClick={() => toggleGroup(group.id)}
                  >
                    <div className="flex items-center gap-3">
                      <Checkbox checked={selectedGroups.includes(group.id)} />
                      <div>
                        <p className="font-medium text-sm">{group.name}</p>
                        <p className="text-xs text-muted-foreground">{group.count} recipients</p>
                      </div>
                    </div>
                    <Users className="w-4 h-4 text-muted-foreground" />
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Summary */}
            <Card className="border-border">
              <CardHeader><CardTitle className="text-lg">Summary</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <Badge variant="outline" className="capitalize">{messageType}</Badge>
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
                
                {isSending && (
                  <div className="space-y-2">
                    <Progress value={sendProgress} />
                    <p className="text-sm text-center text-muted-foreground">Sending... {sendProgress}%</p>
                  </div>
                )}

                <Button
                  variant="gold"
                  className="w-full"
                  onClick={handleSend}
                  disabled={isSending || selectedGroups.length === 0}
                >
                  <Send className="w-4 h-4 mr-2" />
                  {isSending ? "Sending..." : `Send to ${totalRecipients} Recipients`}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default BulkMessaging;
