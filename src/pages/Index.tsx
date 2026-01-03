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

const Index = () => {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main>
        <HeroSection />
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