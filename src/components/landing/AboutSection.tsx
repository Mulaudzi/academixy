import { motion } from "framer-motion";
import { Shield, Award, Globe, Users } from "lucide-react";

const values = [
  {
    icon: Shield,
    title: "POPIA Compliant",
    description: "Built from the ground up with South African data protection laws in mind. Your data stays secure and compliant.",
  },
  {
    icon: Award,
    title: "Built for Excellence",
    description: "Designed specifically for elite private and boarding schools who demand nothing but the best.",
  },
  {
    icon: Globe,
    title: "Local Expertise",
    description: "Developed by South Africans, for South African schools. We understand your unique requirements.",
  },
  {
    icon: Users,
    title: "Community Driven",
    description: "Our feature roadmap is shaped by input from school administrators, teachers, and parents.",
  },
];

export function AboutSection() {
  return (
    <section id="about" className="py-24 bg-gradient-dark relative overflow-hidden">
      <div className="absolute inset-0 bg-hero-pattern opacity-30" />
      
      <div className="container mx-auto px-4 relative z-10">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/20 border border-accent/30 mb-6">
              <span className="text-sm font-medium text-accent font-body">About Academixy</span>
            </div>
            
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-secondary-foreground mb-6">
              South Africa's Most{" "}
              <span className="text-gradient-gold">Advanced</span>{" "}
              School Platform
            </h2>
            
            <p className="text-lg text-secondary-foreground/80 font-body leading-relaxed mb-8">
              Academixy was born from a simple observation: South African schools deserve better. 
              While other systems force schools to adapt to generic software, we built a platform 
              that adapts to how elite institutions actually operate.
            </p>
            
            <p className="text-lg text-secondary-foreground/80 font-body leading-relaxed mb-8">
              From SASAMS compliance to CAPS curriculum alignment, from PayGate integration to 
              multi-campus management – every feature is designed with South African schools in mind.
            </p>

            <div className="flex items-center gap-6">
              <div className="text-center">
                <div className="font-display text-4xl font-bold text-accent">500+</div>
                <div className="text-sm text-secondary-foreground/60 font-body">Schools</div>
              </div>
              <div className="w-px h-12 bg-secondary-foreground/20" />
              <div className="text-center">
                <div className="font-display text-4xl font-bold text-accent">150K+</div>
                <div className="text-sm text-secondary-foreground/60 font-body">Students</div>
              </div>
              <div className="w-px h-12 bg-secondary-foreground/20" />
              <div className="text-center">
                <div className="font-display text-4xl font-bold text-accent">9</div>
                <div className="text-sm text-secondary-foreground/60 font-body">Provinces</div>
              </div>
            </div>
          </motion.div>

          {/* Right Content - Values */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="grid sm:grid-cols-2 gap-6"
          >
            {values.map((value, index) => (
              <motion.div
                key={value.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="p-6 rounded-xl bg-card/10 border border-secondary-foreground/10 backdrop-blur-sm hover:bg-card/20 transition-colors"
              >
                <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center mb-4">
                  <value.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-display text-lg font-semibold text-secondary-foreground mb-2">
                  {value.title}
                </h3>
                <p className="text-sm text-secondary-foreground/70 font-body">
                  {value.description}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
