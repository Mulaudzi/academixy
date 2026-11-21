import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { Check, X } from "lucide-react";
import { Link } from "react-router-dom";

export default function Pricing() {
  const tiers = [
    {
      name: "Essential",
      price: "R499",
      period: "/month",
      annualPrice: "R4,491",
      annualPeriod: "/year (10% off)",
      trial: "1 month free trial",
      description: "Perfect for smaller schools starting their digital transformation journey.",
      features: {
        included: [
          "Up to 300 students",
          "Student & parent management",
          "Basic attendance tracking",
          "Simple gradebook",
          "Student and staff records",
          "Basic reports",
          "Mobile app access",
          "Email support",
        ],
        excluded: [
          "Advanced timetabling",
          "Library management",
          "Transport tracking",
          "Custom reports",
          "Finance, payroll, and messaging modules (in development)",
          "Predictive analytics (planned)",
        ],
      },
      cta: "Start Trial",
      highlighted: false,
    },
    {
      name: "Prestige",
      price: "R999",
      period: "/month",
      annualPrice: "R10,791",
      annualPeriod: "/year (10% off)",
      trial: "1 month free trial",
      description: "Comprehensive solution for growing private schools seeking excellence.",
      features: {
        included: [
          "Up to 1,000 students",
          "Everything in Essential",
          "Advanced timetabling",
          "Library management",
          "Transport tracking",
          "Custom report builder",
          "Analytics dashboard",
          "Multi-user roles",
          "Priority support",
          "Advanced integrations",
          "Bulk operations",
        ],
        excluded: [
          "Multi-school analytics",
          "Multi-campus support",
          "White-label branding",
        ],
      },
      cta: "Start Trial",
      highlighted: true,
    },
    {
      name: "Legacy",
      price: "R799",
      period: "/month per school",
      annualPrice: "R7,191",
      annualPeriod: "/year per school (10% off)",
      description: "Enterprise solution for elite boarding schools and multi-campus institutions. Price scales with number of schools.",
      features: {
        included: [
          "Unlimited students",
          "Everything in Prestige",
          "AI-powered predictions",
          "Multi-campus support",
          "Health & clinic module",
          "Alumni management",
          "White-label branding",
          "Dedicated account manager",
          "24/7 phone support",
          "Custom integrations",
          "On-site training",
          "SLA guarantee",
        ],
        excluded: ["Finance, payroll, and messaging modules (in development)", "Predictive analytics (planned)"],
      },
      cta: "Start Trial",
      highlighted: false,
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="font-display text-5xl font-bold mb-4">Transparent Pricing</h1>
            <p className="text-xl text-muted-foreground">
              Choose the plan that fits your school. All plans include free setup and data migration.
            </p>
          </div>

          {/* Pricing Table */}
          <div className="grid lg:grid-cols-3 gap-8 mb-16">
            {tiers.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-lg overflow-hidden flex flex-col ${
                  tier.highlighted
                    ? "border-2 border-primary shadow-2xl scale-105"
                    : "border border-border"
                } ${tier.highlighted ? "bg-primary/5" : "bg-card"}`}
              >
                {/* Header */}
                <div className={`p-8 ${tier.highlighted ? "bg-primary text-primary-foreground" : ""}`}>
                  <h2 className="font-display text-2xl font-bold">{tier.name}</h2>
                  {tier.highlighted && (
                    <p className="text-sm mt-2 opacity-90">Most Popular</p>
                  )}
                  <div className="mt-4">
                    <div className="mb-3">
                      <span className="font-display text-4xl font-bold">{tier.price}</span>
                      <span className="text-lg opacity-75">{tier.period}</span>
                    </div>
                    <div className="text-sm opacity-75 border-t pt-3">
                      <span className="font-semibold">{tier.annualPrice}</span>
                      <span> {tier.annualPeriod}</span>
                    </div>
                  </div>
                  {tier.trial && (
                    <p className="text-sm mt-2 opacity-90">✓ {tier.trial}</p>
                  )}
                  <p className="text-sm mt-4 opacity-75">{tier.description}</p>
                </div>

                {/* Features */}
                <div className={`p-8 flex-1 ${tier.highlighted ? "" : ""}`}>
                  <div className="space-y-4">
                    {tier.features.included.map((feature) => (
                      <div key={feature} className="flex items-start gap-3">
                        <Check className={`w-5 h-5 flex-shrink-0 ${tier.highlighted ? "text-primary" : "text-success"}`} />
                        <span className="text-sm">{feature}</span>
                      </div>
                    ))}
                    {tier.features.excluded.map((feature) => (
                      <div key={feature} className="flex items-start gap-3 opacity-50">
                        <X className="w-5 h-5 flex-shrink-0 text-muted-foreground" />
                        <span className="text-sm">{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* CTA */}
                <div className="p-8 pt-0">
                  <Link to="/demo" className="block">
                    <Button
                      className="w-full"
                      variant={tier.highlighted ? "gold" : "outline"}
                      size="lg"
                    >
                      {tier.cta}
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* FAQ */}
          <div className="bg-card border border-border rounded-lg p-8">
            <h2 className="font-display text-2xl font-bold mb-8">Frequently Asked Questions</h2>
            <div className="space-y-6">
              <div>
                <h3 className="font-semibold mb-2">Can I upgrade or downgrade my plan?</h3>
                <p className="text-muted-foreground">
                  Yes, you can change your plan at any time. Changes take effect immediately, and we'll adjust your billing accordingly.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">What's included in the free trial?</h3>
                <p className="text-muted-foreground">
                  The free trial includes full access to all features in your chosen plan. No credit card required to start.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Are there any setup fees?</h3>
                <p className="text-muted-foreground">
                  No, there are no setup fees. We provide free setup and data migration from your previous system.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Do you offer discounts for annual billing?</h3>
                <p className="text-muted-foreground">
                  Yes, we offer a 10% discount when you pay annually. Choose annual billing during signup or upgrade anytime.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">What payment methods do you accept?</h3>
                <p className="text-muted-foreground">
                  We accept credit cards, debit cards, and EFT transfers. All payments are processed securely.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
