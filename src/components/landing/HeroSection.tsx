import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight, Play, CheckCircle2, Shield, Users, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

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

export function HeroSection() {
  return (
    <section className="relative min-h-screen flex items-center pt-20 overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-dark" />
      <div className="absolute inset-0 bg-hero-pattern opacity-50" />
      
      {/* Animated gradient orbs */}
      <motion.div
        animate={{ 
          scale: [1, 1.2, 1],
          opacity: [0.3, 0.5, 0.3],
        }}
        transition={{ duration: 8, repeat: Infinity }}
        className="absolute top-1/4 -left-40 w-96 h-96 bg-primary/30 rounded-full blur-3xl"
      />
      <motion.div
        animate={{ 
          scale: [1.2, 1, 1.2],
          opacity: [0.2, 0.4, 0.2],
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/20 border border-accent/30 mb-6"
            >
              <Shield className="w-4 h-4 text-accent" />
              <span className="text-sm font-medium text-accent">South Africa's Premier School Platform</span>
            </motion.div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold text-secondary-foreground leading-tight mb-6">
              Elevate Your{" "}
              <span className="text-gradient-gold">School's</span>{" "}
              Excellence
            </h1>

            <p className="text-lg sm:text-xl text-secondary-foreground/80 font-body leading-relaxed mb-8 max-w-xl mx-auto lg:mx-0">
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
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/20 border border-primary/30"
                >
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium text-secondary-foreground">{feature}</span>
                </motion.div>
              ))}
            </div>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start mb-12">
              <Link to="/demo">
                <Button variant="gold" size="xl" className="w-full sm:w-auto group">
                  Request Free Demo
                  <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
              <Button variant="heroOutline" size="xl" className="w-full sm:w-auto">
                <Play className="w-5 h-5" />
                Watch Overview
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
                  <div className="font-display text-2xl sm:text-3xl font-bold text-accent mb-1">
                    {stat.value}
                  </div>
                  <div className="text-xs sm:text-sm font-body text-secondary-foreground/60">
                    {stat.label}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Right Content - Dashboard Preview */}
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
                </div>

                {/* Mock Dashboard Content */}
                <div className="space-y-4">
                  {/* Stats Row */}
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { icon: Users, label: "Students", value: "1,247", color: "bg-primary/10 text-primary" },
                      { icon: BookOpen, label: "Classes", value: "48", color: "bg-accent/10 text-accent" },
                      { icon: Shield, label: "Attendance", value: "96.8%", color: "bg-success/10 text-success" },
                    ].map((stat) => (
                      <div key={stat.label} className="p-4 rounded-lg bg-muted/50">
                        <div className={`w-10 h-10 rounded-lg ${stat.color} flex items-center justify-center mb-2`}>
                          <stat.icon className="w-5 h-5" />
                        </div>
                        <div className="text-lg font-bold text-foreground font-display">{stat.value}</div>
                        <div className="text-xs text-muted-foreground font-body">{stat.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Chart Placeholder */}
                  <div className="h-32 bg-muted/30 rounded-lg flex items-end justify-around px-4 pb-4">
                    {[65, 85, 45, 90, 70, 80, 55].map((height, i) => (
                      <motion.div
                        key={i}
                        initial={{ height: 0 }}
                        animate={{ height: `${height}%` }}
                        transition={{ duration: 0.8, delay: 0.8 + i * 0.1 }}
                        className="w-6 bg-gradient-to-t from-primary to-primary-light rounded-t"
                      />
                    ))}
                  </div>

                  {/* Activity Row */}
                  <div className="space-y-2">
                    {[
                      "New admission: Sarah Johnson (Grade 10)",
                      "Fee payment received: R12,500",
                      "Parent meeting scheduled: 14:00",
                    ].map((activity, i) => (
                      <div key={i} className="flex items-center gap-3 p-2 rounded bg-muted/30">
                        <div className="w-2 h-2 rounded-full bg-accent" />
                        <span className="text-xs text-foreground font-body">{activity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Elements */}
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 4, repeat: Infinity }}
              className="absolute -top-6 -right-6 w-20 h-20 bg-accent rounded-xl shadow-lg flex items-center justify-center"
            >
              <span className="text-2xl font-display font-bold text-accent-foreground">A+</span>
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
          </motion.div>
        </div>
      </div>

      {/* Scroll Indicator */}
      <motion.div
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
      >
        <div className="w-6 h-10 rounded-full border-2 border-secondary-foreground/30 flex items-start justify-center pt-2">
          <div className="w-1.5 h-3 bg-accent rounded-full" />
        </div>
      </motion.div>
    </section>
  );
}
