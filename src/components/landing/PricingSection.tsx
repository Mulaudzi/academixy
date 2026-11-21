import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Check, Star, Sparkles, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const tiers = [
  {
    name: "Essential",
    icon: Sparkles,
    price: "R499",
    period: "/month",
    annualPrice: "R4,491",
    annualPeriod: "/year (10% off)",
    description: "Perfect for smaller schools starting their digital transformation journey.",
    trial: "1 month free trial",
    features: [
      "Up to 300 students",
      "Student & parent management",
      "Basic attendance tracking",
      "Simple gradebook",
      "Student and staff records",
      "School co-branding",
      "Permission-aware writing suggestions",
      "Basic reports",
      "Mobile app access",
    ],
    notIncluded: [
      "Advanced timetabling",
      "Library management",
      "Transport tracking",
      "Custom reports",
      "Finance, payroll, and messaging modules (in development)",
      "Predictive analytics (planned)",
    ],
    cta: "Start Trial",
    popular: false,
    highlight: false,
  },
  {
    name: "Prestige",
    icon: Star,
    price: "R999",
    period: "/month",
    annualPrice: "R10,791",
    annualPeriod: "/year (10% off)",
    description: "Comprehensive solution for growing private schools seeking excellence.",
    trial: "1 month free trial",
    features: [
      "Up to 1,000 students",
      "Everything in Essential",
      "Advanced timetabling",
      "Library management",
      "Transport tracking",
      "Custom report builder",
      "Analytics dashboard",
      "Multi-user roles",
      "Priority support",
    ],
    notIncluded: [
      "Predictive analytics (planned)",
      "Multi-campus support",
    ],
    cta: "Start Trial",
    popular: true,
    highlight: true,
  },
  {
    name: "Legacy",
    icon: Crown,
    price: "R799",
    period: "/month per school",
    annualPrice: "R7,191",
    annualPeriod: "/year per school (10% off)",
    description: "Enterprise solution for elite boarding schools and multi-campus institutions. Price scales with number of schools.",
    features: [
      "Unlimited students",
      "Everything in Prestige",
      "Multi-school analytics",
      "Multi-campus support",
      "Health & clinic module",
      "Alumni management",
      "Dedicated account manager",
      "24/7 phone support",
      "Custom integrations",
      "On-site training",
    ],
    notIncluded: ["Finance, payroll, and messaging modules (in development)", "Predictive analytics (planned)"],
    cta: "Start Trial",
    popular: false,
    highlight: false,
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className="py-24 relative overflow-hidden bg-gradient-to-b from-stone-50/50 via-white to-stone-50/50">
      {/* Subtle green accent border */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
      
      {/* Very subtle decorative elements */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/3 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-primary/3 rounded-full blur-3xl" />

      <div className="container mx-auto px-4 relative z-10">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/10 border border-accent/20 mb-6">
            <span className="text-sm font-medium text-accent font-body">Flexible Pricing</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-6">
            Choose Your Path to{" "}
            <span className="text-gradient-primary">Excellence</span>
          </h2>
          <p className="text-lg text-muted-foreground font-body">
            Tailored plans for every institution. Start small, scale infinitely. 
            All plans include free setup and data migration.
          </p>
        </motion.div>

        {/* Pricing Cards */}
        <div className="grid lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {tiers.map((tier, index) => (
            <motion.div
              key={tier.name}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className={cn(
                "relative rounded-2xl overflow-hidden",
                tier.highlight && "lg:-mt-4 lg:mb-4"
              )}
            >
              {/* Popular Badge */}
              {tier.popular && (
                <div className="absolute top-0 left-0 right-0 bg-primary text-primary-foreground text-center py-2 text-sm font-semibold font-body">
                  Most Popular
                </div>
              )}

              <div className={cn(
                "h-full p-8 flex flex-col",
                tier.highlight 
                  ? "bg-card border-2 border-primary shadow-2xl" 
                  : "bg-card/80 backdrop-blur-sm border border-border",
                tier.popular && "pt-14"
              )}>
                {/* Header */}
                <div className="flex items-center gap-3 mb-4">
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center",
                    tier.highlight ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"
                  )}>
                    <tier.icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-foreground">
                    {tier.name}
                  </h3>
                </div>

                {/* Price */}
                <div className="mb-2">
                  <div className="mb-3">
                    <span className="font-display text-4xl font-bold text-foreground">{tier.price}</span>
                    <span className="text-muted-foreground font-body">{tier.period}</span>
                  </div>
                  <div className="text-sm text-muted-foreground border-t pt-3">
                    <span className="font-semibold text-foreground">{tier.annualPrice}</span>
                    <span className="text-muted-foreground">{tier.annualPeriod}</span>
                  </div>
                </div>

                {tier.trial && (
                  <p className="text-xs text-success font-semibold font-body mb-4">
                    ✓ {tier.trial}
                  </p>
                )}

                <p className="text-sm text-muted-foreground font-body mb-6">
                  {tier.description}
                </p>

                {/* Features */}
                <div className="flex-1 space-y-3 mb-8">
                  {tier.features.map((feature) => (
                    <div key={feature} className="flex items-start gap-3">
                      <div className="w-5 h-5 rounded-full bg-success/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Check className="w-3 h-3 text-success" />
                      </div>
                      <span className="text-sm text-foreground font-body">{feature}</span>
                    </div>
                  ))}
                  {tier.notIncluded.map((feature) => (
                    <div key={feature} className="flex items-start gap-3 opacity-50">
                      <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-xs text-muted-foreground">—</span>
                      </div>
                      <span className="text-sm text-muted-foreground font-body">{feature}</span>
                    </div>
                  ))}
                </div>

                {/* CTA */}
                <Link to="/demo">
                  <Button 
                    variant={tier.highlight ? "gold" : "outline"} 
                    size="lg" 
                    className="w-full"
                  >
                    {tier.cta}
                  </Button>
                </Link>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Bottom Note */}
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="text-center text-sm text-muted-foreground font-body mt-12"
        >
          All prices exclude VAT. Enterprise pricing scales with student count. 
          Contact us for custom requirements.
        </motion.p>
      </div>
    </section>
  );
}
