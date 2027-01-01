import { CampusPhoto } from "./CampusPhoto";
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { motion } from "framer-motion";
import { useState } from "react";
import { 
  User, GraduationCap, Users, Briefcase, 
  Shield, CheckCircle2
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const roles = [
  {
    id: "admin",
    label: "Administrator",
    icon: Shield,
    color: "bg-primary",
    description: "Full school oversight and management",
    features: ["Student & Staff Management", "Financial Reports", "System Configuration", "Multi-Campus Control"],
    stats: [
      { label: "Students", value: "1,247" },
      { label: "Staff", value: "89" },
      { label: "Revenue", value: "R2.4M" },
    ],
    activities: [
      "Approved 12 new admissions",
      "Generated quarterly report",
      "Updated fee structures",
    ]
  },
  {
    id: "teacher",
    label: "Teacher",
    icon: GraduationCap,
    color: "bg-accent",
    description: "Classroom management and academics",
    features: ["Gradebook & Marks", "Attendance Tracking", "Assignment Management", "Parent Communication"],
    stats: [
      { label: "Classes", value: "4" },
      { label: "Students", value: "156" },
      { label: "Avg Score", value: "78%" },
    ],
    activities: [
      "Captured Grade 10 marks",
      "Scheduled parent meeting",
      "Created new assignment",
    ]
  },
  {
    id: "parent",
    label: "Parent",
    icon: Users,
    color: "bg-info",
    description: "Child's progress and communication",
    features: ["Academic Progress", "Fee Payments", "School Communications", "Event Calendar"],
    stats: [
      { label: "Children", value: "2" },
      { label: "Avg Score", value: "82%" },
      { label: "Attendance", value: "96%" },
    ],
    activities: [
      "Viewed term report",
      "Paid school fees",
      "RSVP'd to sports day",
    ]
  },
  {
    id: "student",
    label: "Student",
    icon: User,
    color: "bg-warning",
    description: "Learning portal and resources",
    features: ["My Grades & Results", "Timetable & Classes", "Library Resources", "Assignment Submissions"],
    stats: [
      { label: "Grade", value: "10" },
      { label: "Avg Score", value: "84%" },
      { label: "Rank", value: "#12" },
    ],
    activities: [
      "Submitted Science project",
      "Viewed exam timetable",
      "Borrowed library book",
    ]
  },
];

export function RoleDemoSection() {
  const [activeRole, setActiveRole] = useState("admin");
  const currentRole = roles.find(r => r.id === activeRole) || roles[0];

  return (
    <section id="roles" className="py-24 bg-white relative overflow-hidden">
      {/* Subtle green top border */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
      
      {/* Very subtle decorative elements */}
      <div className="absolute top-20 right-20 w-72 h-72 bg-primary/3 rounded-full blur-3xl" />
      <div className="absolute bottom-20 left-20 w-96 h-96 bg-primary/3 rounded-full blur-3xl" />
      
      <div className="container mx-auto px-4 relative z-10">
        {/* Section Header */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-12"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/10 border border-accent/20 mb-6">
            <Users className="w-4 h-4 text-accent" />
            <span className="text-sm font-medium text-accent">Role-Based Access</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-6">
            One Platform,{" "}
            <span className="text-gradient-primary">Every Stakeholder</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            From administrators to students, everyone gets a tailored experience 
            designed for their specific needs.
          </p>
        </motion.div>

        {/* Role Tabs */}
        <div className="flex flex-wrap justify-center gap-3 mb-12">
          {roles.map((role) => (
            <motion.button
              key={role.id}
              aria-pressed={activeRole === role.id}
              onClick={() => setActiveRole(role.id)}
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={`flex items-center gap-2 px-5 py-3 rounded-full border-2 transition-all duration-300 ${
                activeRole === role.id
                  ? `${role.color} text-primary-foreground border-transparent shadow-lg`
                  : "bg-card border-muted-foreground/30 text-foreground hover:border-primary/50 hover:bg-muted/50"
              }`}
            >
              <role.icon className="w-4 h-4" />
              <span className="font-medium">{role.label}</span>
            </motion.button>
          ))}
        </div>

        {/* Role Demo Content */}
        <motion.div
          key={activeRole}
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="max-w-6xl mx-auto"
        >
          <div className="grid lg:grid-cols-2 gap-8">
            {/* Left - Dashboard Preview */}
            <Card className="border-border/50 overflow-hidden bg-card/80 backdrop-blur-sm">
              <CampusPhoto role={currentRole.id as "admin" | "teacher" | "parent" | "student"} />
              <div className="bg-muted/50 px-4 py-3 border-b border-border flex items-center gap-2">
                <div className="flex gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-destructive/60" />
                  <div className="w-2.5 h-2.5 rounded-full bg-warning/60" />
                  <div className="w-2.5 h-2.5 rounded-full bg-success/60" />
                </div>
                <div className="flex-1 mx-4">
                  <div className="bg-card rounded px-3 py-1 text-xs text-muted-foreground max-w-xs">
                    Example school · {currentRole.label}
                  </div>
                </div>
              </div>

              <CardContent className="p-6">
                {/* Dashboard Header */}
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">
                      Welcome back, {currentRole.label}
                    </h3>
                    <p className="text-sm text-muted-foreground">{currentRole.description}</p>
                  </div>
                  <div className={`w-10 h-10 rounded-full ${currentRole.color} flex items-center justify-center`}>
                    <currentRole.icon className="w-5 h-5 text-primary-foreground" />
                  </div>
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  {currentRole.stats.map((stat, index) => (
                    <motion.div
                      key={stat.label}
                      initial={false}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: index * 0.1 }}
                      className="p-4 bg-muted/50 rounded-lg text-center"
                    >
                      <div className="text-xl font-bold text-foreground">{stat.value}</div>
                      <div className="text-xs text-muted-foreground">{stat.label}</div>
                    </motion.div>
                  ))}
                </div>

                {/* Recent Activities */}
                <div className="space-y-2">
                  <h4 className="text-sm font-medium text-foreground mb-3">Recent Activity</h4>
                  {currentRole.activities.map((activity, index) => (
                    <motion.div
                      key={index}
                      initial={false}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, delay: 0.3 + index * 0.1 }}
                      className="flex items-center gap-3 p-2 bg-card rounded border border-border/50"
                    >
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                      <span className="text-sm text-foreground">{activity}</span>
                    </motion.div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Right - Features List */}
            <div className="space-y-6">
              <div>
                <h3 className="text-xl font-semibold text-foreground mb-2">
                  {currentRole.label} Features
                </h3>
                <p className="text-muted-foreground">
                  {currentRole.description}. Here's what {currentRole.id === "admin" ? "you" : "they"} can do:
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {currentRole.features.map((feature, index) => (
                  <motion.div
                    key={feature}
                    initial={false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.1 }}
                    className="p-4 bg-card rounded-xl border border-border hover:border-primary/30 hover:shadow-md transition-all duration-300"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg ${currentRole.color}/10 flex items-center justify-center`}>
                        <CheckCircle2 className={`w-4 h-4 text-primary`} />
                      </div>
                      <span className="font-medium text-foreground">{feature}</span>
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* CTA */}
              <div className="pt-4">
                <Dialog>
                <DialogTrigger asChild><Button variant="gold" size="lg" className="w-full sm:w-auto">
                  Try {currentRole.label} Dashboard
                </Button></DialogTrigger>
                <DialogContent className="max-h-[85dvh] overflow-auto w-[94vw] sm:max-w-2xl">
                  <DialogTitle>{currentRole.label} Dashboard</DialogTitle>
                  <DialogDescription>Example school · {currentRole.description}</DialogDescription>
                  <dl className="grid grid-cols-3 gap-2">
                    {currentRole.stats.map(stat => <div className="rounded-lg bg-muted p-2" key={stat.label}>
                      <dt className="text-xs">{stat.label}</dt><dd className="font-bold">{stat.value}</dd>
                    </div>)}
                  </dl>
                  {currentRole.activities.map(activity => <p className="border-t pt-3" key={activity}>{activity}</p>)}
                </DialogContent>
                </Dialog>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
