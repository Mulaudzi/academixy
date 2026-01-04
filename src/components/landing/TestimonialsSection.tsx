import { motion } from "framer-motion";
import { Star, Quote } from "lucide-react";

const testimonials = [
  {
    quote: "Academixy transformed how we manage our boarding school. The parent communication features alone have saved us countless hours and improved satisfaction.",
    author: "Dr. Sarah van der Merwe",
    role: "Principal",
    school: "Stellenbosch Academy",
    rating: 5,
  },
  {
    quote: "The SASAMS integration is flawless. What used to take our admin staff days now happens automatically. This is the system South African schools deserve.",
    author: "Michael Nkosi",
    role: "IT Director",
    school: "Johannesburg Preparatory",
    rating: 5,
  },
  {
    quote: "We run three campuses across Gauteng. Academixy's multi-campus features give us centralized oversight while maintaining campus autonomy. Exceptional.",
    author: "Elizabeth Botha",
    role: "CEO",
    school: "Pretoria Schools Group",
    rating: 5,
  },
];

export function TestimonialsSection() {
  return (
    <section id="testimonials" className="py-24 relative overflow-hidden bg-gradient-to-b from-stone-50/50 via-white to-stone-50/50">
      {/* Subtle green top border */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
      
      {/* Very subtle decorative elements */}
      <div className="absolute top-1/3 left-0 w-72 h-72 bg-primary/3 rounded-full blur-3xl" />
      <div className="absolute bottom-1/3 right-0 w-96 h-96 bg-primary/3 rounded-full blur-3xl" />
      
      <div className="container mx-auto px-4 relative z-10">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-6">
            <span className="text-sm font-medium text-primary font-body">Trusted by Leaders</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-6">
            What School Leaders{" "}
            <span className="text-gradient-primary">Say About Us</span>
          </h2>
        </motion.div>

        {/* Testimonials Grid */}
        <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {testimonials.map((testimonial, index) => (
            <motion.div
              key={testimonial.author}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="relative group"
            >
              <div className="h-full p-8 rounded-2xl bg-card/80 backdrop-blur-sm border border-border hover:border-primary/30 hover:shadow-xl transition-all duration-300">
                {/* Quote Icon */}
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6">
                  <Quote className="w-6 h-6 text-primary" />
                </div>

                {/* Rating */}
                <div className="flex gap-1 mb-4">
                  {Array.from({ length: testimonial.rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-warning text-warning" />
                  ))}
                </div>

                {/* Quote */}
                <blockquote className="text-foreground font-body leading-relaxed mb-6">
                  "{testimonial.quote}"
                </blockquote>

                {/* Author */}
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-display font-bold">
                    {testimonial.author.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <div className="font-display font-semibold text-foreground">
                      {testimonial.author}
                    </div>
                    <div className="text-sm text-muted-foreground font-body">
                      {testimonial.role}, {testimonial.school}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Logos Section */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-20 text-center"
        >
          <p className="text-sm text-muted-foreground font-body mb-8">
            Trusted by 500+ schools across South Africa
          </p>
          <div className="flex flex-wrap justify-center items-center gap-8 opacity-60">
            {["Western Cape", "Gauteng", "KwaZulu-Natal", "Eastern Cape", "Free State"].map((region) => (
              <div key={region} className="px-6 py-3 rounded-lg bg-muted/50">
                <span className="font-display font-semibold text-muted-foreground">{region}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
