import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";

export default function CookiePolicy() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-8">Cookie Policy</h1>
          <p className="text-muted-foreground mb-8">Last updated: January 18, 2026</p>

          <div className="prose prose-lg dark:prose-invert max-w-none space-y-6">
            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">1. What Are Cookies?</h2>
              <p>
                Cookies are small data files that are placed on your device (computer, tablet, or mobile phone) when you visit a website. They help websites remember your preferences and enhance your browsing experience.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">2. How We Use Cookies</h2>
              <p>Academixy uses cookies for the following purposes:</p>
              
              <h3 className="font-semibold mt-4">Essential Cookies</h3>
              <p>These cookies are necessary for the operation of our platform and allow you to log in securely, maintain your session, and navigate the application.</p>

              <h3 className="font-semibold mt-4">Performance Cookies</h3>
              <p>We use these cookies to collect information about how you use our platform, such as which features you access most frequently. This helps us improve our services.</p>

              <h3 className="font-semibold mt-4">Preference Cookies</h3>
              <p>These cookies remember your preferences and settings, such as language preferences and display preferences.</p>

              <h3 className="font-semibold mt-4">Analytics Cookies</h3>
              <p>We use analytics cookies to understand user behavior and trends. This information helps us optimize the platform.</p>

              <h3 className="font-semibold mt-4">Marketing Cookies</h3>
              <p>With your consent, we may use cookies to deliver personalized content and advertisements relevant to your interests.</p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">3. Types of Cookies Used</h2>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Session Cookies:</strong> These cookies are temporary and are deleted when you close your browser</li>
                <li><strong>Persistent Cookies:</strong> These cookies remain on your device for a longer period or until you delete them</li>
                <li><strong>First-Party Cookies:</strong> These are set directly by Academixy</li>
                <li><strong>Third-Party Cookies:</strong> These are set by third-party services we use, such as analytics providers</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">4. Third-Party Cookies</h2>
              <p>
                We use services from third parties that may set their own cookies, including:
              </p>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Google Analytics:</strong> For website traffic analysis</li>
                <li><strong>Stripe/PayFast:</strong> For secure payment processing</li>
                <li><strong>Social Media Platforms:</strong> For social sharing features</li>
              </ul>
              <p className="mt-4">
                These third parties have their own privacy and cookie policies. We recommend reviewing them.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">5. Your Cookie Preferences</h2>
              <p>
                You have control over cookies through your browser settings. Most browsers allow you to:
              </p>
              <ul className="list-disc pl-6 space-y-2">
                <li>View what cookies are set</li>
                <li>Delete cookies</li>
                <li>Block cookies from specific websites</li>
                <li>Block all cookies (not recommended as it may affect functionality)</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">6. Managing Cookies</h2>
              <p>
                To manage cookies in popular browsers:
              </p>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Google Chrome:</strong> Settings → Privacy and security → Cookies and other site data</li>
                <li><strong>Mozilla Firefox:</strong> Preferences → Privacy & Security → Cookies and Site Data</li>
                <li><strong>Apple Safari:</strong> Preferences → Privacy → Manage Website Data</li>
                <li><strong>Microsoft Edge:</strong> Settings → Privacy, search, and services → Cookies and site permissions</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">7. Do Not Track Signals</h2>
              <p>
                If your browser has a "Do Not Track" feature enabled, we respect this preference. However, some features of our platform may not function properly.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">8. Consent</h2>
              <p>
                When you first visit Academixy, we request your consent to use non-essential cookies. You can manage your consent preferences at any time through our cookie management tool or by contacting us.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">9. Legal Basis</h2>
              <p>
                We use cookies based on your consent and our legitimate interests in improving our services and providing a personalized experience. Essential cookies are used to fulfill our contractual obligations.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">10. Updates to This Policy</h2>
              <p>
                Academixy may update this Cookie Policy from time to time. We encourage you to review this policy regularly for any changes.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">11. Contact Us</h2>
              <p>
                If you have questions about our use of cookies, please contact us at:
              </p>
              <div className="bg-muted p-4 rounded-lg mt-4">
                <p><strong>Email:</strong> cookies@academixy.com</p>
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
