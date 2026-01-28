import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-8">Privacy Policy</h1>
          <p className="text-muted-foreground mb-8">Last updated: January 18, 2026</p>

          <div className="prose prose-lg dark:prose-invert max-w-none space-y-6">
            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">1. Introduction</h2>
              <p>
                Academixy ("we", "us", "our", or "Company") respects the privacy of our users ("user" or "you"). This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our website and use our school management system.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">2. Information We Collect</h2>
              <p>We may collect information about you in a variety of ways. The information we may collect on the site includes:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Personal Data:</strong> Name, email address, phone number, school name, and position</li>
                <li><strong>Student Data:</strong> Student names, ID numbers, grades, attendance records, and contact information</li>
                <li><strong>Parent/Guardian Data:</strong> Contact information and relationship to students</li>
                <li><strong>Device Information:</strong> IP address, browser type, operating system, and usage patterns</li>
                <li><strong>Financial Data:</strong> Payment information processed securely through our payment providers</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">3. Use of Your Information</h2>
              <p>Having accurate information about you permits us to provide you with a smooth, efficient, and customized experience. Specifically, we may use information collected about you via the Site to:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Provide, operate, and maintain the Academixy platform</li>
                <li>Process transactions and send related information</li>
                <li>Send promotional communications (with your consent)</li>
                <li>Respond to your comments and questions</li>
                <li>Generate internal analytics and reports</li>
                <li>Improve and optimize our platform</li>
                <li>Monitor system performance and security</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">4. Disclosure of Your Information</h2>
              <p>We may share your information in the following situations:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>With school administrators and authorized personnel for educational purposes</li>
                <li>With parents and guardians of students, with appropriate permissions</li>
                <li>With service providers who assist us in operating our website and conducting our business</li>
                <li>As required by law, such as to comply with a subpoena or legal process</li>
                <li>To protect the security or integrity of our services</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">5. Security of Your Information</h2>
              <p>
                We use administrative, technical, and physical security measures to protect your personal information. Your information is encrypted during transmission using SSL technology and stored securely on our servers. However, no method of transmission over the Internet is 100% secure.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">6. POPIA Compliance</h2>
              <p>
                We comply with the Protection of Personal Information Act (POPIA) of South Africa. We process personal information lawfully, fairly, and transparently, and only use it for specified purposes.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">7. Data Retention</h2>
              <p>
                We retain your personal information for as long as necessary to provide our services and fulfill the purposes outlined in this policy. You may request deletion of your data, subject to legal and operational obligations.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">8. Your Rights</h2>
              <p>Depending on your location, you may have rights including:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>The right to access your personal information</li>
                <li>The right to correct inaccurate data</li>
                <li>The right to request deletion of your data</li>
                <li>The right to restrict processing</li>
                <li>The right to data portability</li>
                <li>The right to lodge a complaint with a supervisory authority</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">9. Contact Us</h2>
              <p>
                If you have questions about this Privacy Policy or our privacy practices, please contact us at:
              </p>
              <div className="bg-muted p-4 rounded-lg mt-4">
                <p><strong>Email:</strong> privacy@academixy.com</p>
                <p><strong>Address:</strong> Johannesburg, South Africa</p>
              </div>
            </section>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
