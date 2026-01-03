import { motion } from "framer-motion";
import { 
  Users, BookOpen, Calendar, CreditCard, Bus, 
  Shield, BarChart3, MessageSquare, FileText, 
  GraduationCap, Building2, Heart
} from "lucide-react";

const features = [
  {
    icon: Users,
    title: "Student Management",
    description: "Complete student lifecycle from admission to graduation. Track academics, attendance, and achievements.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: GraduationCap,
    title: "Academic Excellence",
    description: "Comprehensive gradebook, report cards, CAPS curriculum alignment, and performance analytics.",
    color: "bg-accent/10 text-accent",
  },
  {
    icon: Calendar,
    title: "Smart Timetabling",
    description: "AI-powered scheduling for classes, exams, and events. Conflict detection and resource optimization.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: CreditCard,
    title: "Financial Hub",
    description: "Complete fee management, invoicing, payments, and accounting with PayGate integration.",
    color: "bg-accent/10 text-accent",
  },
  {
    icon: MessageSquare,
    title: "Communication Suite",
    description: "SMS, email, and in-app messaging. Parent portal with real-time updates and notifications.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: BarChart3,
    title: "Analytics & Reports",
    description: "Powerful insights with custom reports, dashboards, and predictive analytics.",
    color: "bg-accent/10 text-accent",
  },
  {
    icon: BookOpen,
    title: "Library System",
    description: "Digital catalog, borrowing management, and integration with e-learning resources.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: Bus,
    title: "Transport Tracking",
    description: "Route management, live GPS tracking, and parent notifications for student safety.",
    color: "bg-accent/10 text-accent",
  },
  {
    icon: Shield,
    title: "Discipline & Conduct",
    description: "Behavior tracking, incident management, and merit/demerit systems.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: Heart,
    title: "Health Records",
    description: "Medical history, vaccination tracking, and clinic management for boarding schools.",
    color: "bg-accent/10 text-accent",
  },
  {
    icon: Building2,
    title: "Multi-Campus",
    description: "Centralized management for school groups with campus-specific configurations.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: FileText,
    title: "SASAMS Integration",
    description: "Seamless sync with South African School Administration and Management System.",
    color: "bg-accent/10 text-accent",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="py-24 relative overflow-hidden">
      {/* Gradient background */}
      <div className="absolute inset-0 bg-gradient-to-b from-background via-muted/30 to-background" />
      
      {/* Background decoration */}
      <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-border to-transparent" />
      <div className="absolute bottom-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-border to-transparent" />
      
      {/* Decorative orbs */}
      <div className="absolute top-1/4 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 left-0 w-96 h-96 bg-accent/5 rounded-full blur-3xl" />
      
      <div className="container mx-auto px-4 relative z-10">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-6">
            <span className="text-sm font-medium text-primary font-body">Powerful Features</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-6">
            Everything You Need to{" "}
            <span className="text-gradient-primary">Run Your School</span>
          </h2>
          <p className="text-lg text-muted-foreground font-body">
            A comprehensive suite of modules designed specifically for South African private and boarding schools. 
            All integrated, all connected, all in one platform.
          </p>
        </motion.div>

        {/* Features Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.05 }}
              className="group"
            >
              <div className="h-full p-6 rounded-xl bg-card/80 backdrop-blur-sm border border-border hover:border-primary/30 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <div className={`w-12 h-12 rounded-lg ${feature.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
                  <feature.icon className="w-6 h-6" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2">
                  {feature.title}
                </h3>
                <p className="text-sm text-muted-foreground font-body leading-relaxed">
                  {feature.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
