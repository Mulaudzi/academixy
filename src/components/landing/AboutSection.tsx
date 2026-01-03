import { motion } from "framer-motion";
import { Shield, Award, Globe, Users } from "lucide-react";
import classroomImage from "@/assets/classroom-students.jpg";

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
    <section id="about" className="py-24 relative overflow-hidden">
      {/* Background with image */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-accent/10" />
      </div>
      
      {/* Decorative image */}
      <div className="absolute top-0 left-0 w-1/2 h-full opacity-5">
        <img src={classroomImage} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-background" />
      </div>
      
      <div className="container mx-auto px-4 relative z-10">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-6">
              <span className="text-sm font-medium text-primary font-body">About Academixy</span>
            </div>
            
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-6">
              South Africa's Most{" "}
              <span className="text-gradient-primary">Advanced</span>{" "}
              School Platform
            </h2>
            
            <p className="text-lg text-muted-foreground font-body leading-relaxed mb-8">
              Academixy was born from a simple observation: South African schools deserve better. 
              While other systems force schools to adapt to generic software, we built a platform 
              that adapts to how elite institutions actually operate.
            </p>
            
            <p className="text-lg text-muted-foreground font-body leading-relaxed mb-8">
              From SASAMS compliance to CAPS curriculum alignment, from PayGate integration to 
              multi-campus management – every feature is designed with South African schools in mind.
            </p>

            <div className="flex items-center gap-6">
              <div className="text-center">
                <div className="font-display text-4xl font-bold text-primary">500+</div>
                <div className="text-sm text-muted-foreground font-body">Schools</div>
              </div>
              <div className="w-px h-12 bg-border" />
              <div className="text-center">
                <div className="font-display text-4xl font-bold text-primary">150K+</div>
                <div className="text-sm text-muted-foreground font-body">Students</div>
              </div>
              <div className="w-px h-12 bg-border" />
              <div className="text-center">
                <div className="font-display text-4xl font-bold text-primary">9</div>
                <div className="text-sm text-muted-foreground font-body">Provinces</div>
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
                className="p-6 rounded-xl bg-card/80 backdrop-blur-sm border border-border hover:border-primary/30 hover:shadow-lg transition-all duration-300"
              >
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <value.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2">
                  {value.title}
                </h3>
                <p className="text-sm text-muted-foreground font-body">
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
