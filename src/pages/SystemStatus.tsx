import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { CheckCircle, AlertCircle } from "lucide-react";

export default function SystemStatus() {
  const services = [
    { name: "API Servers", status: "operational", uptime: "99.99%" },
    { name: "Student Portal", status: "operational", uptime: "99.98%" },
    { name: "Parent Portal", status: "operational", uptime: "99.99%" },
    { name: "Teacher Portal", status: "operational", uptime: "99.97%" },
    { name: "Admin Dashboard", status: "operational", uptime: "99.99%" },
    { name: "Payment Processing", status: "operational", uptime: "99.95%" },
  ];

  const incidents = [
    {
      date: "Jan 10, 2026",
      title: "Scheduled Maintenance",
      description: "Database optimization and security updates",
      duration: "30 minutes",
      status: "resolved",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-4">System Status</h1>
          <p className="text-xl text-muted-foreground mb-12">
            Real-time status and incident history for Academixy services
          </p>

          {/* Overall Status */}
          <div className="bg-success/10 border border-success/20 rounded-lg p-8 mb-12">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle className="w-6 h-6 text-success" />
              <h2 className="font-display text-2xl font-bold">All Systems Operational</h2>
            </div>
            <p className="text-muted-foreground">
              All services are operating normally. Last updated: {new Date().toLocaleString()}
            </p>
          </div>

          {/* Service Status */}
          <div className="mb-12">
            <h2 className="font-display text-2xl font-bold mb-6">Service Status</h2>
            <div className="space-y-3">
              {services.map((service) => (
                <div key={service.name} className="bg-card border border-border rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 bg-success rounded-full" />
                    <div>
                      <p className="font-semibold">{service.name}</p>
                      <p className="text-xs text-muted-foreground">Uptime: {service.uptime}</p>
                    </div>
                  </div>
                  <span className="text-sm font-medium text-success">Operational</span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Incidents */}
          <div className="mb-12">
            <h2 className="font-display text-2xl font-bold mb-6">Recent Incidents</h2>
            {incidents.length > 0 ? (
              <div className="space-y-4">
                {incidents.map((incident, index) => (
                  <div key={index} className="bg-card border border-border rounded-lg p-6">
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-semibold">{incident.title}</h3>
                      <span className="text-xs bg-success/10 text-success px-2 py-1 rounded">
                        {incident.status}
                      </span>
                    </div>
                    <p className="text-muted-foreground mb-2">{incident.description}</p>
                    <div className="flex gap-6 text-xs text-muted-foreground">
                      <span>Date: {incident.date}</span>
                      <span>Duration: {incident.duration}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-card border border-border rounded-lg p-6 text-center">
                <CheckCircle className="w-8 h-8 text-success mx-auto mb-2" />
                <p className="text-muted-foreground">No recent incidents</p>
              </div>
            )}
          </div>

          {/* Statistics */}
          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-card border border-border rounded-lg p-6 text-center">
              <p className="text-muted-foreground text-sm mb-2">30-Day Uptime</p>
              <p className="font-display text-4xl font-bold">99.98%</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-6 text-center">
              <p className="text-muted-foreground text-sm mb-2">Avg Response Time</p>
              <p className="font-display text-4xl font-bold">45ms</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-6 text-center">
              <p className="text-muted-foreground text-sm mb-2">Last Incident</p>
              <p className="font-display text-4xl font-bold">10d</p>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
