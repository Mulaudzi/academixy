import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { Briefcase, MapPin, Clock } from "lucide-react";

export default function Careers() {
  const positions = [
    {
      title: "Senior Full Stack Developer",
      department: "Engineering",
      location: "Johannesburg, South Africa",
      type: "Full-time",
      experience: "5+ years",
      description: "Lead the development of new features and improvements to our platform. We're looking for experienced developers passionate about education technology.",
    },
    {
      title: "Product Manager",
      department: "Product",
      location: "Johannesburg, South Africa",
      type: "Full-time",
      experience: "3+ years",
      description: "Shape the future of Academixy by defining product strategy and roadmap. Work with customers and our team to drive innovation.",
    },
    {
      title: "Customer Success Manager",
      department: "Sales & Support",
      location: "Johannesburg, South Africa",
      type: "Full-time",
      experience: "2+ years",
      description: "Be the voice of our customers. Ensure successful implementation and adoption of Academixy at educational institutions.",
    },
    {
      title: "UI/UX Designer",
      department: "Design",
      location: "Johannesburg, South Africa",
      type: "Full-time",
      experience: "3+ years",
      description: "Design beautiful and intuitive interfaces that educators and students love. Create experiences that make a difference in education.",
    },
    {
      title: "Marketing Specialist",
      department: "Marketing",
      location: "Johannesburg, South Africa",
      type: "Full-time",
      experience: "2+ years",
      description: "Drive growth through creative marketing campaigns. Help schools discover how Academixy can transform their operations.",
    },
    {
      title: "Data Analyst",
      department: "Analytics",
      location: "Johannesburg, South Africa",
      type: "Full-time",
      experience: "2+ years",
      description: "Turn data into insights. Help us understand how schools use Academixy and guide product improvements.",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-6xl mx-auto">
          <div className="mb-16">
            <h1 className="font-display text-5xl font-bold mb-4">Join Our Team</h1>
            <p className="text-xl text-muted-foreground">
              We're hiring talented people who are passionate about transforming education
            </p>
          </div>

          {/* Hiring Soon Notice */}
          <div className="bg-accent/10 border border-accent/20 rounded-lg p-6 mb-12">
            <p className="text-sm font-semibold text-accent">
              ⭐ We will be hiring soon! Review the positions below to learn about opportunities coming your way.
            </p>
          </div>

          {/* Open Positions */}
          <div className="mb-16">
            <h2 className="font-display text-3xl font-bold mb-8">Positions Opening Soon</h2>
            <div className="grid gap-6">
              {positions.map((position, index) => (
                <div
                  key={index}
                  className="bg-card border border-border rounded-lg p-8 hover:shadow-lg transition-shadow hover:border-primary/50"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="font-display text-xl font-bold">{position.title}</h3>
                      <p className="text-sm text-accent">{position.department}</p>
                    </div>
                    <span className="text-xs bg-primary/10 text-primary px-3 py-1 rounded-full">
                      Coming Soon
                    </span>
                  </div>

                  <p className="text-muted-foreground mb-4">{position.description}</p>

                  <div className="grid sm:grid-cols-3 gap-4 mb-6">
                    <div className="flex items-center gap-2 text-sm">
                      <MapPin className="w-4 h-4 text-muted-foreground" />
                      <span>{position.location}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Briefcase className="w-4 h-4 text-muted-foreground" />
                      <span>{position.type}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Clock className="w-4 h-4 text-muted-foreground" />
                      <span>{position.experience}</span>
                    </div>
                  </div>

                  <Button variant="outline" disabled>
                    Opening Soon - Check Back Later
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Why Join */}
          <div className="mb-16">
            <h2 className="font-display text-3xl font-bold mb-8">Why Join Academixy?</h2>
            <div className="grid md:grid-cols-3 gap-8">
              <div className="bg-card border border-border rounded-lg p-6">
                <h3 className="font-display font-bold mb-2">Impact</h3>
                <p className="text-muted-foreground text-sm">
                  Help transform education in South Africa. Your work directly impacts students, teachers, and parents.
                </p>
              </div>
              <div className="bg-card border border-border rounded-lg p-6">
                <h3 className="font-display font-bold mb-2">Growth</h3>
                <p className="text-muted-foreground text-sm">
                  Work with talented people and invest in your professional development in a fast-growing company.
                </p>
              </div>
              <div className="bg-card border border-border rounded-lg p-6">
                <h3 className="font-display font-bold mb-2">Culture</h3>
                <p className="text-muted-foreground text-sm">
                  Be part of a supportive, collaborative team that values innovation and work-life balance.
                </p>
              </div>
            </div>
          </div>

          {/* Newsletter */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-8 text-center">
            <h2 className="font-display text-2xl font-bold mb-4">Stay in the Loop</h2>
            <p className="text-muted-foreground mb-6">
              Subscribe to get notified when these positions become available
            </p>
            <form className="flex gap-2 max-w-md mx-auto">
              <input
                type="email"
                placeholder="Enter your email"
                className="flex-1 px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="submit"
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                Notify Me
              </button>
            </form>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
