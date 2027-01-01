import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { BookOpen, FileText, Search, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";

const docCategories = [
  {
    icon: BookOpen,
    title: "Getting Started",
    description: "Learn the basics and set up your school account",
    items: ["Account Setup", "System Overview", "User Roles & Permissions", "First Steps Guide"],
  },
  {
    icon: Users,
    title: "Student Management",
    description: "Manage student records, enrollment, and profiles",
    items: ["Adding Students", "Student Records", "Attendance Tracking", "Student Reports"],
  },
  {
    icon: FileText,
    title: "Academic Management",
    description: "Grade management, timetables, and academic records",
    items: ["Grading System", "Timetable Management", "Exam Management", "Class Reports"],
  },
  {
    icon: Zap,
    title: "Advanced Features",
    description: "Unlock the full potential of Academixy",
    items: ["Integrations", "Custom Reports", "Bulk Operations", "Data Export"],
  },
];

export default function Documentation() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-6xl mx-auto">
          <div className="mb-16">
            <h1 className="font-display text-5xl font-bold mb-4">Documentation</h1>
            <p className="text-xl text-muted-foreground">
              Comprehensive guides and documentation to help you get the most out of Academixy
            </p>
          </div>

          {/* Search Bar */}
          <div className="mb-12 relative">
            <Search className="absolute left-4 top-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search documentation..."
              className="w-full pl-12 pr-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Documentation Categories */}
          <div className="grid md:grid-cols-2 gap-8 mb-16">
            {docCategories.map((category) => (
              <div key={category.title} className="bg-card border border-border rounded-lg p-8 hover:shadow-lg transition-shadow">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <category.icon className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-display text-xl font-bold mb-2">{category.title}</h3>
                    <p className="text-muted-foreground text-sm mb-4">{category.description}</p>
                    <div className="space-y-2">
                      {category.items.map((item) => (
                        <a key={item} href="#" className="block text-sm text-accent hover:underline">
                          → {item}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Links */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-8 mb-12">
            <h2 className="font-display text-2xl font-bold mb-6">Quick Links</h2>
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
              {["Video Tutorials", "FAQs", "Troubleshooting", "Community Forum"].map((link) => (
                <a
                  key={link}
                  href="#"
                  className="p-4 bg-white border border-border rounded-lg hover:border-primary hover:shadow-md transition-all text-center text-sm font-medium"
                >
                  {link}
                </a>
              ))}
            </div>
          </div>

          {/* Support Section */}
          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-card border border-border rounded-lg p-8">
              <h3 className="font-display text-xl font-bold mb-4">Can't Find What You Need?</h3>
              <p className="text-muted-foreground mb-4">
                Check our Support for additional resources and frequently asked questions.
              </p>
              <Link to="/help-center">
                <Button variant="outline" className="w-full">
                  Visit Support
                </Button>
              </Link>
            </div>
            <div className="bg-card border border-border rounded-lg p-8">
              <h3 className="font-display text-xl font-bold mb-4">Contact Support</h3>
              <p className="text-muted-foreground mb-4">
                Need additional help? Our support team is here to assist you.
              </p>
              <a href="mailto:support@academixy.com" className="block">
                <Button variant="outline" className="w-full">
                  Email Support
                </Button>
              </a>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
