import { motion, useScroll, useSpring } from "framer-motion";
import { useState, useEffect } from "react";

const sections = [
  { id: "hero", label: "Home" },
  { id: "demo-preview", label: "Demo" },
  { id: "roles", label: "Roles" },
  { id: "features", label: "Features" },
  { id: "stats", label: "Stats" },
  { id: "pricing", label: "Pricing" },
  { id: "testimonials", label: "Reviews" },
  { id: "about", label: "About" },
  { id: "contact", label: "Contact" },
];

export function SectionIndicator() {
  const [activeSection, setActiveSection] = useState("hero");
  const { scrollYProgress } = useScroll();
  const scaleY = useSpring(scrollYProgress, { stiffness: 100, damping: 30 });

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + window.innerHeight / 3;
      
      for (const section of sections) {
        const element = document.getElementById(section.id);
        if (element) {
          const { offsetTop, offsetHeight } = element;
          if (scrollPosition >= offsetTop && scrollPosition < offsetTop + offsetHeight) {
            setActiveSection(section.id);
            break;
          }
        }
      }
    };

    window.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, delay: 1 }}
      className="fixed right-6 top-1/2 -translate-y-1/2 z-40 hidden xl:flex flex-col items-center gap-1"
    >
      {/* Progress Line */}
      <div className="absolute left-1/2 -translate-x-1/2 w-0.5 h-full bg-border rounded-full overflow-hidden">
        <motion.div
          style={{ scaleY, transformOrigin: "top" }}
          className="w-full h-full bg-primary"
        />
      </div>

      {/* Section Dots */}
      <div className="relative flex flex-col gap-4">
        {sections.map((section) => (
          <motion.button
            key={section.id}
            onClick={() => scrollToSection(section.id)}
            whileHover={{ scale: 1.2 }}
            className="group relative flex items-center"
          >
            {/* Dot */}
            <motion.div
              animate={{
                scale: activeSection === section.id ? 1.3 : 1,
                backgroundColor: activeSection === section.id 
                  ? "hsl(var(--primary))" 
                  : "hsl(var(--muted-foreground) / 0.3)",
              }}
              transition={{ duration: 0.2 }}
              className="w-2.5 h-2.5 rounded-full border-2 border-background shadow-sm"
            />
            
            {/* Label */}
            <motion.span
              initial={{ opacity: 0, x: -10 }}
              whileHover={{ opacity: 1, x: -5 }}
              className="absolute right-6 px-2 py-1 text-xs font-medium text-foreground bg-card border border-border rounded shadow-lg whitespace-nowrap"
            >
              {section.label}
            </motion.span>
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}
