import { useState } from "react";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { DemoPreviewSection } from "@/components/landing/DemoPreviewSection";
import { RoleDemoSection } from "@/components/landing/RoleDemoSection";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { StatsShowcaseSection } from "@/components/landing/StatsShowcaseSection";
import { PricingSection } from "@/components/landing/PricingSection";
import { TestimonialsSection } from "@/components/landing/TestimonialsSection";
import { AboutSection } from "@/components/landing/AboutSection";
import { ContactSection } from "@/components/landing/ContactSection";
import { Footer } from "@/components/landing/Footer";
import { SectionIndicator } from "@/components/landing/SectionIndicator";
import { LiveDemoModal } from "@/components/landing/LiveDemoModal";

const Index = () => {
  const [isDemoOpen, setIsDemoOpen] = useState(false);

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/80 via-slate-50 to-emerald-50/50">
      <Navbar />
      <SectionIndicator />
      <LiveDemoModal isOpen={isDemoOpen} onClose={() => setIsDemoOpen(false)} />
      <main>
        <HeroSection onOpenDemo={() => setIsDemoOpen(true)} />
        <DemoPreviewSection />
        <RoleDemoSection />
        <FeaturesSection />
        <StatsShowcaseSection />
        <PricingSection />
        <TestimonialsSection />
        <AboutSection />
        <ContactSection />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
