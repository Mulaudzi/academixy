import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { Users, Heart, TrendingUp, Zap } from "lucide-react";

export default function Features() {
  const features = [
    {
      icon: Users,
      title: "Student Management",
      description: "Complete student lifecycle management from enrollment to alumni",
      benefits: ["Enrollment automation", "Profile management", "Document storage", "Family relations"],
    },
    {
      icon: TrendingUp,
      title: "Academic Excellence",
      description: "Comprehensive tools for managing academic performance",
      benefits: ["Grade management", "Timetable scheduling", "Exam management", "Progress tracking"],
    },
    {
      icon: Heart,
      title: "Parent Engagement",
      description: "Keep parents informed with real-time communication tools",
      benefits: ["SMS notifications", "Email updates", "Parent portal", "Progress reports"],
    },
    {
      icon: Zap,
      title: "Financial Management",
      description: "Streamline school finances with integrated billing",
      benefits: ["Invoice generation", "Payment tracking", "Accounting export", "Fee management"],
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-6xl mx-auto">
          <div className="mb-16">
            <h1 className="font-display text-5xl font-bold mb-4">Features</h1>
            <p className="text-xl text-muted-foreground">
              Everything you need to manage your school effectively
            </p>
          </div>

          {/* Feature Showcase */}
          <div className="grid md:grid-cols-2 gap-8 mb-16">
            {features.map((feature) => (
              <div key={feature.title} className="bg-card border border-border rounded-lg p-8 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <feature.icon className="w-6 h-6 text-primary" />
                </div>
                <h2 className="font-display text-2xl font-bold mb-3">{feature.title}</h2>
                <p className="text-muted-foreground mb-6">{feature.description}</p>
                <ul className="space-y-2">
                  {feature.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-center gap-2">
                      <span className="w-2 h-2 bg-primary rounded-full" />
                      <span className="text-sm">{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Additional Features */}
          <div className="mb-16">
            <h2 className="font-display text-3xl font-bold mb-8">Additional Capabilities</h2>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                "Attendance Tracking",
                "Library Management",
                "Transport Management",
                "Health Records",
                "Discipline Management",
                "Event Management",
                "Assignment Management",
                "Advanced Reporting",
                "Mobile App",
                "API Access",
                "Multi-school Support",
                "Custom Branding",
              ].map((feature) => (
                <div key={feature} className="flex items-center gap-3 p-4 bg-card border border-border rounded-lg">
                  <span className="w-2 h-2 bg-primary rounded-full" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CTA */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-8 text-center">
            <h2 className="font-display text-2xl font-bold mb-4">Ready to Transform Your School?</h2>
            <p className="text-muted-foreground mb-6 max-w-2xl mx-auto">
              Start with a 1-month free trial on Essential or Prestige plans. No credit card required.
            </p>
            <Button size="lg">Get Started Free</Button>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
