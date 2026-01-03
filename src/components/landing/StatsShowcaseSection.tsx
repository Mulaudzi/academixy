import { motion, useScroll, useTransform } from "framer-motion";
import { useRef, useEffect, useState } from "react";
import { 
  TrendingUp, Users, School, Globe, Award, 
  Clock, Shield, Zap, Star
} from "lucide-react";

const stats = [
  { 
    icon: School, 
    value: 500, 
    suffix: "+", 
    label: "Schools", 
    description: "Trust Academixy daily",
    color: "text-primary"
  },
  { 
    icon: Users, 
    value: 150, 
    suffix: "K+", 
    label: "Students", 
    description: "Learning better",
    color: "text-accent"
  },
  { 
    icon: Globe, 
    value: 9, 
    suffix: "", 
    label: "Provinces", 
    description: "Nationwide coverage",
    color: "text-info"
  },
  { 
    icon: Clock, 
    value: 99.9, 
    suffix: "%", 
    label: "Uptime", 
    description: "Reliable always",
    color: "text-success"
  },
];

const achievements = [
  { icon: Award, text: "Best EdTech Solution 2024", org: "SA Tech Awards" },
  { icon: Shield, text: "POPIA Certified", org: "Information Regulator" },
  { icon: Star, text: "5-Star Support Rating", org: "Customer Reviews" },
];

function AnimatedCounter({ value, suffix, duration = 2 }: { value: number; suffix: string; duration?: number }) {
  const [count, setCount] = useState(0);
  const [hasAnimated, setHasAnimated] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !hasAnimated) {
          setHasAnimated(true);
          const startTime = Date.now();
          const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / (duration * 1000), 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setCount(Math.floor(eased * value));
            if (progress < 1) {
              requestAnimationFrame(animate);
            } else {
              setCount(value);
            }
          };
          animate();
        }
      },
      { threshold: 0.5 }
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => observer.disconnect();
  }, [value, duration, hasAnimated]);

  return (
    <span ref={ref}>
      {value % 1 === 0 ? count : count.toFixed(1)}{suffix}
    </span>
  );
}

export function StatsShowcaseSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const backgroundY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);

  return (
    <section ref={sectionRef} className="py-24 bg-gradient-dark relative overflow-hidden">
      {/* Animated Background */}
      <motion.div 
        style={{ y: backgroundY }}
        className="absolute inset-0"
      >
        <div className="absolute inset-0 bg-hero-pattern opacity-40" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent/10 rounded-full blur-3xl" />
      </motion.div>

      <div className="container mx-auto px-4 relative z-10">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/20 border border-primary/30 mb-6">
            <TrendingUp className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium text-primary">Impact & Growth</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-secondary-foreground mb-6">
            Numbers That{" "}
            <span className="text-gradient-gold">Speak</span>
          </h2>
          <p className="text-lg text-secondary-foreground/80">
            Join hundreds of schools that have transformed their operations with Academixy.
          </p>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 max-w-5xl mx-auto mb-16">
          {stats.map((stat, index) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="text-center group"
            >
              <div className="relative inline-block mb-4">
                <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl scale-150 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="relative w-16 h-16 mx-auto rounded-full bg-card/10 border border-secondary-foreground/20 flex items-center justify-center group-hover:border-primary/50 transition-colors duration-300">
                  <stat.icon className={`w-7 h-7 ${stat.color}`} />
                </div>
              </div>
              <div className={`font-display text-4xl sm:text-5xl font-bold ${stat.color} mb-2`}>
                <AnimatedCounter value={stat.value} suffix={stat.suffix} />
              </div>
              <div className="text-lg font-semibold text-secondary-foreground mb-1">
                {stat.label}
              </div>
              <div className="text-sm text-secondary-foreground/60">
                {stat.description}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Achievement Badges */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="flex flex-wrap justify-center gap-6"
        >
          {achievements.map((achievement, index) => (
            <motion.div
              key={achievement.text}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: 0.5 + index * 0.1 }}
              whileHover={{ scale: 1.05 }}
              className="flex items-center gap-3 px-6 py-3 bg-card/10 backdrop-blur-sm rounded-full border border-secondary-foreground/20 hover:border-primary/50 transition-all duration-300"
            >
              <achievement.icon className="w-5 h-5 text-accent" />
              <div>
                <div className="text-sm font-medium text-secondary-foreground">{achievement.text}</div>
                <div className="text-xs text-secondary-foreground/60">{achievement.org}</div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}