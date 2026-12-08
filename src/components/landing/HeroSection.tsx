import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight, Play, CheckCircle2, Shield, Users, BookOpen, TrendingUp, CreditCard, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import schoolCampusImage from "@/assets/school-campus.jpg";

const stats = [
  { value: "500+", label: "Schools" },
  { value: "150K+", label: "Students" },
  { value: "99.9%", label: "Uptime" },
  { value: "24/7", label: "Support" },
];

const features = [
  "SASAMS Compliant",
  "Multi-Campus Ready",
  "Real-time Analytics",
];

const liveMetrics = [
  { label: "Active Users", value: "12,847", icon: Users },
  { label: "Transactions Today", value: "R847K", icon: CreditCard },
  { label: "Classes In Session", value: "2,156", icon: Calendar },
];

interface HeroSectionProps {
  onOpenDemo?: () => void;
}

export function HeroSection({ onOpenDemo }: HeroSectionProps) {
  return (
    <section id="hero" className="relative min-h-screen flex items-center pt-20 overflow-hidden">
      {/* Background Image with Overlay */}
      <div className="absolute inset-0">
        <img 
          src={schoolCampusImage} 
          alt="School campus" 
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/85 to-background/70" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/50" />
      </div>
      
      {/* Animated gradient orbs */}
      <motion.div
        animate={{ 
          scale: [1, 1.2, 1],
          opacity: [0.2, 0.4, 0.2],
        }}
        transition={{ duration: 8, repeat: Infinity }}
        className="absolute top-1/4 -left-40 w-96 h-96 bg-primary/30 rounded-full blur-3xl"
      />
      <motion.div
        animate={{ 
          scale: [1.2, 1, 1.2],
          opacity: [0.15, 0.3, 0.15],
        }}
        transition={{ duration: 10, repeat: Infinity }}
        className="absolute bottom-1/4 -right-40 w-[500px] h-[500px] bg-accent/20 rounded-full blur-3xl"
      />

      <div className="container mx-auto px-4 relative z-10">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="text-center lg:text-left"
          >
            {/* Badge */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/20 border border-primary/30 mb-6"
            >
              <Shield className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium text-primary">South Africa's Premier School Platform</span>
            </motion.div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold text-foreground leading-tight mb-6">
              Elevate Your{" "}
              <span className="text-gradient-primary">School's</span>{" "}
              Excellence
            </h1>

            <p className="text-lg sm:text-xl text-muted-foreground font-body leading-relaxed mb-8 max-w-xl mx-auto lg:mx-0">
              The complete school management system trusted by elite private and boarding schools. 
              Streamline administration, enhance learning, and empower every stakeholder.
            </p>

            {/* Feature Pills */}
            <div className="flex flex-wrap justify-center lg:justify-start gap-3 mb-8">
              {features.map((feature, index) => (
                <motion.div
                  key={feature}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.4 + index * 0.1 }}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-card/80 backdrop-blur-sm border border-border"
                >
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium text-foreground">{feature}</span>
                </motion.div>
              ))}
            </div>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start mb-12">
              <Button asChild variant="gold" size="xl" className="w-full sm:w-auto group">
                <a href="/api/auth/ieosuia/start?screen_hint=signup">
                  Start Free Trial
                  <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                </a>
              </Button>
              <Button 
                variant="outline" 
                size="xl" 
                className="w-full sm:w-auto"
                onClick={onOpenDemo}
              >
                <Play className="w-5 h-5" />
                Try Free Demo
              </Button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-4 gap-4 lg:gap-8">
              {stats.map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.6 + index * 0.1 }}
                  className="text-center"
                >
                  <div className="font-display text-2xl sm:text-3xl font-bold text-primary mb-1">
                    {stat.value}
                  </div>
                  <div className="text-xs sm:text-sm font-body text-muted-foreground">
                    {stat.label}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Right Content - Enhanced Dashboard Preview */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="relative hidden lg:block"
          >
            {/* Main Dashboard Card */}
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-accent/20 rounded-2xl blur-2xl" />
              <div className="relative bg-card/95 backdrop-blur-xl rounded-2xl border border-border shadow-2xl p-6 overflow-hidden">
                {/* Window Controls */}
                <div className="flex items-center gap-2 mb-6">
                  <div className="w-3 h-3 rounded-full bg-destructive/60" />
                  <div className="w-3 h-3 rounded-full bg-warning/60" />
                  <div className="w-3 h-3 rounded-full bg-success/60" />
                  <span className="ml-4 text-xs text-muted-foreground font-body">Academixy Dashboard</span>
                  <Badge variant="secondary" className="ml-auto text-[10px]">Live</Badge>
                </div>

                {/* Mock Dashboard Content */}
                <div className="space-y-4">
                  {/* Stats Row */}
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { icon: Users, label: "Students", value: "1,247", color: "bg-primary/10 text-primary", change: "+12" },
                      { icon: BookOpen, label: "Classes", value: "48", color: "bg-accent/10 text-accent", change: "+3" },
                      { icon: TrendingUp, label: "Attendance", value: "96.8%", color: "bg-success/10 text-success", change: "+2.3%" },
                    ].map((stat) => (
                      <motion.div 
                        key={stat.label} 
                        className="p-4 rounded-lg bg-muted/50 relative overflow-hidden group hover:bg-muted/70 transition-colors"
                        whileHover={{ scale: 1.02 }}
                      >
                        <div className={`w-10 h-10 rounded-lg ${stat.color} flex items-center justify-center mb-2`}>
                          <stat.icon className="w-5 h-5" />
                        </div>
                        <div className="text-lg font-bold text-foreground font-display">{stat.value}</div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground font-body">{stat.label}</span>
                          <span className="text-[10px] text-success">{stat.change}</span>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Chart Placeholder - More Realistic */}
                  <div className="p-4 bg-muted/30 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-foreground">Weekly Enrollment</span>
                      <span className="text-xs text-muted-foreground">This Week</span>
                    </div>
                    <div className="h-24 flex items-end justify-around gap-2">
                      {[65, 85, 45, 90, 70, 80, 92].map((height, i) => (
                        <motion.div
                          key={i}
                          initial={{ height: 0 }}
                          animate={{ height: `${height}%` }}
                          transition={{ duration: 0.8, delay: 0.8 + i * 0.1 }}
                          className="flex-1 bg-gradient-to-t from-primary to-primary/60 rounded-t group relative"
                        >
                          <div className="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 text-[10px] text-foreground bg-card px-1 rounded">
                            {height}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                    <div className="flex justify-around mt-2">
                      {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
                        <span key={i} className="text-[10px] text-muted-foreground">{day}</span>
                      ))}
                    </div>
                  </div>

                  {/* Activity Row */}
                  <div className="space-y-2">
                    {[
                      { text: "New admission: Sarah Johnson (Grade 10)", time: "2m ago", type: "success" },
                      { text: "Fee payment received: R12,500", time: "15m ago", type: "info" },
                      { text: "Parent meeting scheduled: 14:00", time: "1h ago", type: "warning" },
                    ].map((activity, i) => (
                      <motion.div 
                        key={i} 
                        className="flex items-center gap-3 p-2 rounded bg-muted/30 hover:bg-muted/50 transition-colors"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.2 + i * 0.1 }}
                      >
                        <div className={`w-2 h-2 rounded-full ${
                          activity.type === "success" ? "bg-success" :
                          activity.type === "info" ? "bg-info" : "bg-warning"
                        }`} />
                        <span className="text-xs text-foreground font-body flex-1">{activity.text}</span>
                        <span className="text-[10px] text-muted-foreground">{activity.time}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Elements */}
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 4, repeat: Infinity }}
              className="absolute -top-6 -right-6 w-20 h-20 bg-primary rounded-xl shadow-lg flex items-center justify-center"
            >
              <span className="text-2xl font-display font-bold text-primary-foreground">A+</span>
            </motion.div>

            <motion.div
              animate={{ y: [0, 10, 0] }}
              transition={{ duration: 5, repeat: Infinity }}
              className="absolute -bottom-4 -left-4 px-4 py-3 bg-card rounded-lg shadow-lg border border-border"
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4 text-success" />
                </div>
                <div>
                  <div className="text-xs font-medium text-foreground font-body">SASAMS Sync</div>
                  <div className="text-[10px] text-muted-foreground">Completed</div>
                </div>
              </div>
            </motion.div>

            {/* Live Metrics Floating Card */}
            <motion.div
              animate={{ x: [0, 5, 0] }}
              transition={{ duration: 6, repeat: Infinity }}
              className="absolute top-1/2 -right-8 px-4 py-3 bg-card rounded-lg shadow-lg border border-border"
            >
              <div className="text-xs font-medium text-foreground mb-2">Live Now</div>
              <div className="space-y-1">
                {liveMetrics.map((metric, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <metric.icon className="w-3 h-3 text-primary" />
                    <span className="text-[10px] text-muted-foreground">{metric.label}:</span>
                    <span className="text-[10px] font-bold text-foreground">{metric.value}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* Scroll Indicator */}
      <motion.div
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
      >
        <div className="w-6 h-10 rounded-full border-2 border-muted-foreground/30 flex items-start justify-center pt-2">
          <div className="w-1.5 h-3 bg-primary rounded-full" />
        </div>
      </motion.div>
    </section>
  );
}
