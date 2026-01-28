import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { ArrowRight } from "lucide-react";

export default function Changelog() {
  const releases = [
    {
      version: "2.5.0",
      date: "January 18, 2026",
      changes: [
        "New SMS notification system for real-time alerts",
        "Enhanced grading interface with bulk operations",
        "Improved performance for large student datasets",
        "Fixed attendance tracking synchronization issue",
      ],
    },
    {
      version: "2.4.0",
      date: "December 15, 2025",
      changes: [
        "Multi-language support added (Afrikaans, isiZulu)",
        "New advanced reporting dashboard",
        "Mobile app improvements and bug fixes",
        "API rate limiting for better stability",
      ],
    },
    {
      version: "2.3.0",
      date: "November 10, 2025",
      changes: [
        "Transport module completely redesigned",
        "New parent communication features",
        "Enhanced data export capabilities",
        "Security improvements and patches",
      ],
    },
    {
      version: "2.2.0",
      date: "October 5, 2025",
      changes: [
        "Timetable management system launched",
        "Event scheduling and management",
        "Improved user interface across all modules",
        "Database optimization for faster queries",
      ],
    },
    {
      version: "2.1.0",
      date: "September 1, 2025",
      changes: [
        "Payment processing integration",
        "Invoice generation automation",
        "Email notification templates",
        "Role-based access control improvements",
      ],
    },
    {
      version: "2.0.0",
      date: "August 15, 2025",
      changes: [
        "Complete platform redesign",
        "New modern user interface",
        "Multi-school support (Enterprise)",
        "Advanced analytics dashboard",
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-4">Changelog</h1>
          <p className="text-xl text-muted-foreground mb-12">
            Track all updates and improvements to Academixy
          </p>

          {/* Releases */}
          <div className="space-y-8">
            {releases.map((release, index) => (
              <div
                key={release.version}
                className={`border-l-2 pl-6 pb-8 ${
                  index === releases.length - 1
                    ? "border-border"
                    : "border-primary"
                }`}
              >
                <div className="flex items-center gap-3 mb-2">
                  <h2 className="font-display text-2xl font-bold">v{release.version}</h2>
                  <span className="text-sm text-muted-foreground">{release.date}</span>
                </div>

                <div className="space-y-2">
                  {release.changes.map((change) => (
                    <div key={change} className="flex gap-2 text-muted-foreground">
                      <ArrowRight className="w-4 h-4 text-primary flex-shrink-0 mt-1" />
                      <span>{change}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Subscribe Section */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-8 mt-16">
            <h2 className="font-display text-2xl font-bold mb-4">Stay Updated</h2>
            <p className="text-muted-foreground mb-6">
              Subscribe to our changelog to get notifications about new features and improvements.
            </p>
            <form className="flex gap-2">
              <input
                type="email"
                placeholder="Enter your email"
                className="flex-1 px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="submit"
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                Subscribe
              </button>
            </form>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
