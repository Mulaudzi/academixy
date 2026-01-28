import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { Zap, Database, Lock, BarChart3 } from "lucide-react";

export default function Integrations() {
  const integrations = [
    {
      name: "Xero",
      category: "Accounting",
      icon: BarChart3,
      description: "Seamless accounting integration for automatic invoice sync",
      status: "Available",
    },
    {
      name: "QuickBooks",
      category: "Accounting",
      icon: BarChart3,
      description: "Connect your financial records with QuickBooks Online",
      status: "Available",
    },
    {
      name: "Google Workspace",
      category: "Productivity",
      icon: Database,
      description: "Integrate with Google for email and collaboration",
      status: "Available",
    },
    {
      name: "Microsoft 365",
      category: "Productivity",
      icon: Database,
      description: "Full integration with Microsoft Teams and OneDrive",
      status: "Available",
    },
    {
      name: "PayFast",
      category: "Payments",
      icon: Zap,
      description: "Local payment processing in South Africa",
      status: "Available",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-6xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-4">Integrations</h1>
          <p className="text-xl text-muted-foreground mb-12">
            Connect Academixy with your favorite tools and services
          </p>

          {/* Integration Grid */}
          <div className="grid md:grid-cols-2 gap-6 mb-12">
            {integrations.map((integration) => (
              <div key={integration.name} className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                      <integration.icon className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold">{integration.name}</h3>
                      <p className="text-xs text-accent">{integration.category}</p>
                    </div>
                  </div>
                  <span className="text-xs bg-success/10 text-success px-2 py-1 rounded">
                    {integration.status}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mb-4">{integration.description}</p>
                <Button variant="outline" size="sm" className="w-full">
                  Learn More
                </Button>
              </div>
            ))}
          </div>

          {/* Upcoming Integrations */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-8 mb-12">
            <h2 className="font-display text-2xl font-bold mb-4">Coming Soon</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {["Zapier", "Make (Integromat)", "HubSpot"].map((name) => (
                <div key={name} className="p-4 bg-white border border-border rounded-lg text-center">
                  <p className="text-sm font-medium">{name}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Integration Benefits */}
          <div className="bg-card border border-border rounded-lg p-8">
            <h2 className="font-display text-2xl font-bold mb-6">Why Integrate?</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Zap className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Save Time</h3>
                  <p className="text-sm text-muted-foreground">Automate workflows and reduce manual data entry</p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Lock className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Stay Secure</h3>
                  <p className="text-sm text-muted-foreground">Enterprise-grade security for all integrations</p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Database className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Centralize Data</h3>
                  <p className="text-sm text-muted-foreground">Keep all your information in one place</p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <BarChart3 className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Better Insights</h3>
                  <p className="text-sm text-muted-foreground">Get comprehensive analytics across all tools</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
