import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  HelpCircle,
  BookOpen,
  MessageCircle,
  Phone,
  Mail,
  FileText,
  Users,
  GraduationCap,
  CreditCard,
  Calendar,
  Settings,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Video,
  ArrowRight,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {useNavigate} from 'react-router-dom';

interface FAQ {
  question: string;
  answer: string;
  category: string;
}

interface Guide {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  category: string;
  duration: string;
  steps: string[];
}

const faqs: FAQ[] = [
  {
    question: "How do I enroll a new student?",
    answer: "Navigate to Dashboard → Students → Click 'Add Student'. Fill in the required information in the enrollment wizard including personal details, parent information, and academic preferences. Once submitted, the student will be added to the system.",
    category: "Students"
  },
  {
    question: "How can I view attendance reports?",
    answer: "Go to Dashboard → Reports → Select 'Attendance Report'. You can filter by date range, class, or individual students. Export options are available in CSV and PDF formats.",
    category: "Attendance"
  },
  {
    question: "How do I generate student invoices?",
    answer: "Navigate to Dashboard → Finance → Invoices → Click 'Create Invoice'. Select the student, add fee items, and set the due date. Invoices can be sent automatically via email or printed.",
    category: "Finance"
  },
  {
    question: "How do I reset my password?",
    answer: "Click 'Forgot Password' on the login page and enter your email address. If an active account exists, you'll receive a password reset link. The link expires after one hour for security.",
    category: "Account"
  },
  {
    question: "How can I communicate with parents?",
    answer: "Use Dashboard → Communication → Bulk Messaging to send announcements. You can also use Templates for consistent messaging. Individual messages can be sent from the parent's profile page.",
    category: "Communication"
  },
  {
    question: "How do I schedule exams?",
    answer: "Go to Dashboard → Academics → Exams → Click 'Schedule Exam'. Select the class, subject, date, and time. You can also set exam weightage for grade calculations.",
    category: "Academics"
  },
  {
    question: "How do I add a new teacher?",
    answer: "Navigate to Dashboard → Teachers → Click 'Add Teacher'. Complete the form with personal details, qualifications, and assigned subjects. The teacher will receive login credentials via email.",
    category: "Staff"
  },
  {
    question: "How can I view payment history?",
    answer: "Go to Dashboard → Finance → Payments. Use filters to search by date, student, or payment status. You can export the payment history for accounting purposes.",
    category: "Finance"
  },
  {
    question: "How do I create a class timetable?",
    answer: "Navigate to Dashboard → Academics → Timetable. Select the class, then drag and drop subjects into time slots. Assign teachers to each period and save the timetable.",
    category: "Academics"
  },
  {
    question: "How do I track library book loans?",
    answer: "Go to Dashboard → Campus → Library. Use 'Issue Book' to loan books to students. The system tracks due dates and sends automatic reminders for overdue books.",
    category: "Campus"
  },
];

const guides: Guide[] = [
  {
    id: "getting-started",
    title: "Getting Started with Academixy",
    description: "Learn the basics of navigating and using the Academixy system",
    icon: BookOpen,
    category: "Basics",
    duration: "10 min",
    steps: [
      "Log in with your credentials",
      "Explore the dashboard overview",
      "Navigate through the sidebar menu",
      "Customize your profile settings",
      "Review notification preferences"
    ]
  },
  {
    id: "student-management",
    title: "Student Management Guide",
    description: "Complete guide to managing student records and enrollments",
    icon: Users,
    category: "Students",
    duration: "15 min",
    steps: [
      "Navigate to Students module",
      "Use the Add Student wizard",
      "Fill in personal information",
      "Link parent/guardian details",
      "Assign to class and grade",
      "Review and confirm enrollment"
    ]
  },
  {
    id: "fee-management",
    title: "Fee & Invoice Management",
    description: "How to create, manage, and track student fees and payments",
    icon: CreditCard,
    category: "Finance",
    duration: "12 min",
    steps: [
      "Set up fee structures",
      "Create student invoices",
      "Record payments received",
      "Generate payment receipts",
      "Track outstanding balances",
      "Send payment reminders"
    ]
  },
  {
    id: "exam-grading",
    title: "Exams & Grading System",
    description: "Schedule exams and manage student grades effectively",
    icon: GraduationCap,
    category: "Academics",
    duration: "20 min",
    steps: [
      "Create exam schedules",
      "Enter exam results",
      "Calculate grade averages",
      "Generate report cards",
      "Publish results to parents"
    ]
  },
  {
    id: "attendance-tracking",
    title: "Attendance Tracking",
    description: "Record and monitor student attendance efficiently",
    icon: Calendar,
    category: "Attendance",
    duration: "8 min",
    steps: [
      "Navigate to Attendance module",
      "Select date and class",
      "Mark student attendance",
      "Handle late arrivals",
      "Generate attendance reports"
    ]
  },
  {
    id: "system-settings",
    title: "System Configuration",
    description: "Configure school settings and preferences",
    icon: Settings,
    category: "Admin",
    duration: "25 min",
    steps: [
      "Access Settings panel",
      "Configure school profile",
      "Set academic year dates",
      "Customize grading scales",
      "Manage user permissions",
      "Configure notifications"
    ]
  },
];

const categories = ["All", "Students", "Finance", "Academics", "Attendance", "Communication", "Campus", "Account", "Staff"];

const HelpCenter = () => {
  const navigate=useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [expandedGuide, setExpandedGuide] = useState<string | null>(null);
  const [activeTab,setActiveTab]=useState('faqs');

  const filteredFaqs = faqs.filter((faq) => {
    const matchesSearch =
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === "All" || faq.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const filteredGuides = guides.filter((guide) =>
    guide.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    guide.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
              <HelpCircle className="w-8 h-8 text-primary" />
            </div>
            <h1 className="font-display text-3xl font-bold text-foreground">Help Center</h1>
            <p className="text-muted-foreground font-body">
              Find answers to common questions, explore user guides, or contact our support team
            </p>
          </motion.div>
        </div>

        {/* Search */}
        <Card className="border-border max-w-2xl mx-auto">
          <CardContent className="p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                placeholder="Search for help articles, guides, or FAQs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-12 text-lg"
              />
            </div>
          </CardContent>
        </Card>

        {/* Quick Links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card role="button" tabIndex={0} onClick={()=>setActiveTab('guides')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setActiveTab('guides');}}} className="border-border hover:border-primary/50 transition-colors cursor-pointer group h-full">
              <CardContent className="p-6 flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3 group-hover:bg-primary/20 transition-colors">
                  <BookOpen className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-display font-semibold text-foreground">User Guides</h3>
                <p className="text-sm text-muted-foreground mt-1">Step-by-step tutorials</p>
              </CardContent>
            </Card>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card role="button" tabIndex={0} onClick={()=>setActiveTab('faqs')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setActiveTab('faqs');}}} className="border-border hover:border-primary/50 transition-colors cursor-pointer group h-full">
              <CardContent className="p-6 flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-success/10 flex items-center justify-center mb-3 group-hover:bg-success/20 transition-colors">
                  <MessageCircle className="w-6 h-6 text-success" />
                </div>
                <h3 className="font-display font-semibold text-foreground">FAQs</h3>
                <p className="text-sm text-muted-foreground mt-1">Common questions answered</p>
              </CardContent>
            </Card>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card role="button" tabIndex={0} onClick={()=>navigate('/communications/onboarding')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();navigate('/communications/onboarding');}}} className="border-border hover:border-primary/50 transition-colors cursor-pointer group h-full">
              <CardContent className="p-6 flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center mb-3 group-hover:bg-accent/20 transition-colors">
                  <Video className="w-6 h-6 text-accent" />
                </div>
                <h3 className="font-display font-semibold text-foreground">Video Tutorials</h3>
                <p className="text-sm text-muted-foreground mt-1">Visual learning resources</p>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Main Content */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="max-w-5xl mx-auto">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="faqs">FAQs</TabsTrigger>
            <TabsTrigger value="guides">User Guides</TabsTrigger>
            <TabsTrigger value="contact">Contact Support</TabsTrigger>
          </TabsList>

          {/* FAQs Tab */}
          <TabsContent value="faqs" className="mt-6">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display">Frequently Asked Questions</CardTitle>
                <CardDescription>Find quick answers to common questions</CardDescription>
                <div className="flex flex-wrap gap-2 mt-4">
                  {categories.map((category) => (
                    <Badge
                      key={category}
                      variant={selectedCategory === category ? "default" : "outline"}
                      className="cursor-pointer"
                      onClick={() => setSelectedCategory(category)}
                    >
                      {category}
                    </Badge>
                  ))}
                </div>
              </CardHeader>
              <CardContent>
                <Accordion type="single" collapsible className="w-full">
                  {filteredFaqs.map((faq, index) => (
                    <AccordionItem key={index} value={`faq-${index}`}>
                      <AccordionTrigger className="text-left">
                        <div className="flex items-start gap-3">
                          <HelpCircle className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                          <span>{faq.question}</span>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="pl-8 text-muted-foreground">
                        {faq.answer}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
                {filteredFaqs.length === 0 && (
                  <p className="text-center text-muted-foreground py-8">
                    No FAQs found matching your search.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Guides Tab */}
          <TabsContent value="guides" className="mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredGuides.map((guide) => {
                const Icon = guide.icon;
                const isExpanded = expandedGuide === guide.id;
                return (
                  <motion.div
                    key={guide.id}
                    layout
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Card className="border-border h-full">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                              <Icon className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <CardTitle className="font-display text-base">{guide.title}</CardTitle>
                              <div className="flex items-center gap-2 mt-1">
                                <Badge variant="outline" className="text-xs">{guide.category}</Badge>
                                <span className="text-xs text-muted-foreground">{guide.duration}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <CardDescription className="mt-2">{guide.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-between"
                          onClick={() => setExpandedGuide(isExpanded ? null : guide.id)}
                        >
                          {isExpanded ? "Hide Steps" : "View Steps"}
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </Button>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-4 space-y-2"
                          >
                            {guide.steps.map((step, idx) => (
                              <div key={idx} className="flex items-start gap-3 text-sm">
                                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                  <span className="text-xs font-medium text-primary">{idx + 1}</span>
                                </div>
                                <span className="text-muted-foreground">{step}</span>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
            {filteredGuides.length === 0 && (
              <Card className="border-border">
                <CardContent className="py-8 text-center text-muted-foreground">
                  No guides found matching your search.
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Contact Tab */}
          <TabsContent value="contact" className="mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="font-display flex items-center gap-2">
                    <Mail className="w-5 h-5 text-primary" />
                    Email Support
                  </CardTitle>
                  <CardDescription>Get help via email within 24 hours</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-4 bg-muted/50 rounded-lg">
                    <p className="font-mono text-sm">support@academixy.com</p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    For general inquiries, technical issues, and account-related questions.
                  </p>
                  <Button className="w-full" variant="outline">
                    <Mail className="w-4 h-4 mr-2" />
                    Send Email
                    <ExternalLink className="w-4 h-4 ml-2" />
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="font-display flex items-center gap-2">
                    <Phone className="w-5 h-5 text-success" />
                    Phone Support
                  </CardTitle>
                  <CardDescription>Talk to our support team directly</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-4 bg-muted/50 rounded-lg">
                    <p className="font-mono text-sm">+27 (0) 11 123 4567</p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Available Monday - Friday, 8:00 AM - 5:00 PM (SAST)
                  </p>
                  <Button className="w-full" variant="outline">
                    <Phone className="w-4 h-4 mr-2" />
                    Call Now
                    <ExternalLink className="w-4 h-4 ml-2" />
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-border md:col-span-2">
                <CardHeader>
                  <CardTitle className="font-display flex items-center gap-2">
                    <MessageCircle className="w-5 h-5 text-accent" />
                    Live Chat
                  </CardTitle>
                  <CardDescription>Chat with our support team in real-time</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6 bg-gradient-to-r from-primary/10 to-accent/10 rounded-lg">
                    <div>
                      <h4 className="font-display font-semibold text-foreground">Need immediate assistance?</h4>
                      <p className="text-sm text-muted-foreground mt-1">Our support agents are online and ready to help.</p>
                    </div>
                    <Button variant="gold">
                      Start Chat
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border md:col-span-2">
                <CardHeader>
                  <CardTitle className="font-display flex items-center gap-2">
                    <FileText className="w-5 h-5 text-warning" />
                    Documentation
                  </CardTitle>
                  <CardDescription>Comprehensive system documentation</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Button variant="outline" className="h-auto py-4 flex-col">
                      <FileText className="w-6 h-6 mb-2" />
                      <span>API Documentation</span>
                    </Button>
                    <Button variant="outline" className="h-auto py-4 flex-col">
                      <BookOpen className="w-6 h-6 mb-2" />
                      <span>User Manual</span>
                    </Button>
                    <Button variant="outline" className="h-auto py-4 flex-col">
                      <Settings className="w-6 h-6 mb-2" />
                      <span>Admin Guide</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default HelpCenter;
