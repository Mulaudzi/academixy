import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { BookOpen } from "lucide-react";

export default function Pages() {
  const pages = [
    {
      title: "Home",
      description: "Landing page with product overview and key features",
      path: "/",
    },
    {
      title: "Features",
      description: "Detailed overview of all Academixy capabilities",
      path: "/features",
    },
    {
      title: "Pricing",
      description: "Transparent pricing for all subscription tiers",
      path: "/pricing",
    },
    {
      title: "Documentation",
      description: "Comprehensive guides and API documentation",
      path: "/documentation",
    },
    {
      title: "Support",
      description: "FAQs, support resources, and contact options",
      path: "/help-center",
    },
    {
      title: "System Status",
      description: "Real-time system status and incident history",
      path: "/status",
    },
    {
      title: "Integrations",
      description: "Available integrations with third-party services",
      path: "/integrations",
    },
    {
      title: "Changelog",
      description: "Release notes and feature updates",
      path: "/changelog",
    },
    {
      title: "Careers",
      description: "Join our team and make an impact",
      path: "/careers",
    },
    {
      title: "Privacy Policy",
      description: "Our commitment to protecting your data",
      path: "/privacy",
    },
    {
      title: "Terms of Service",
      description: "Legal terms and conditions",
      path: "/terms",
    },
    {
      title: "POPIA Compliance",
      description: "South African data protection compliance",
      path: "/popia",
    },
    {
      title: "Cookie Policy",
      description: "How we use cookies on our website",
      path: "/cookies",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-6xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-4">Site Pages</h1>
          <p className="text-xl text-muted-foreground mb-12">
            Complete directory of all pages on the Academixy website
          </p>

          {/* Pages Grid */}
          <div className="grid md:grid-cols-2 gap-6">
            {pages.map((page) => (
              <a
                key={page.path}
                href={page.path}
                className="bg-card border border-border rounded-lg p-6 hover:shadow-lg hover:border-primary transition-all"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <BookOpen className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-display font-bold text-lg">{page.title}</h3>
                    <p className="text-sm text-muted-foreground">{page.description}</p>
                    <p className="text-xs text-accent mt-2">→ {page.path}</p>
                  </div>
                </div>
              </a>
            ))}
          </div>

          {/* Info */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-8 mt-16">
            <h2 className="font-display text-xl font-bold mb-4">Page Organization</h2>
            <p className="text-muted-foreground">
              All pages on the Academixy website are organized by category for easy navigation. Use the links above to explore different sections of our site or use the main navigation menu.
            </p>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
