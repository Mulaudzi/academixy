import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";

export default function POPIACompliance() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      <Navbar />
      <div className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="font-display text-5xl font-bold mb-8">POPIA Compliance</h1>
          <p className="text-muted-foreground mb-8">Protection of Personal Information Act (POPIA) - South Africa</p>
          <p className="text-muted-foreground mb-8">Last updated: January 18, 2026</p>

          <div className="prose prose-lg dark:prose-invert max-w-none space-y-6">
            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">1. POPIA Overview</h2>
              <p>
                Academixy is fully committed to compliance with the Protection of Personal Information Act, 2013 (Act No. 4 of 2013) ("POPIA"). POPIA is South Africa's primary privacy legislation that sets out the principles for responsible information handling by public and private bodies.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">2. Information Officer</h2>
              <p>
                Academixy has designated an Information Officer responsible for POPIA compliance:
              </p>
              <div className="bg-muted p-4 rounded-lg mt-4">
                <p><strong>Information Officer:</strong> Data Protection Officer</p>
                <p><strong>Email:</strong> info.officer@academixy.com</p>
                <p><strong>Telephone:</strong> +27 (0)11 XXX XXXX</p>
              </div>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">3. POPIA Principles</h2>
              <p>Academixy adheres to the following information processing principles:</p>
              
              <h3 className="font-semibold mt-4">Accountability Principle</h3>
              <p>We are responsible for complying with POPIA and demonstrating compliance with all processing activities.</p>

              <h3 className="font-semibold mt-4">Processing Limitation Principle</h3>
              <p>Personal information is collected for lawful and legitimate purposes and must be processed fairly and lawfully.</p>

              <h3 className="font-semibold mt-4">Purpose Limitation Principle</h3>
              <p>Personal information is collected for specific, explicitly defined, and legitimate purposes and not processed further in ways incompatible with those purposes.</p>

              <h3 className="font-semibold mt-4">Further Processing Limitation Principle</h3>
              <p>We do not further process personal information in a manner that is incompatible with the purpose for which it was collected.</p>

              <h3 className="font-semibold mt-4">Information Quality Principle</h3>
              <p>Personal information must be accurate, complete, not misleading, and updated where necessary.</p>

              <h3 className="font-semibold mt-4">Openness Principle</h3>
              <p>We are open about our personal information processing activities and will provide this information to data subjects upon request.</p>

              <h3 className="font-semibold mt-4">Security Principle</h3>
              <p>We implement appropriate, reasonable technical and organizational measures to protect personal information against loss, damage, and unauthorized processing.</p>

              <h3 className="font-semibold mt-4">Data Subject Participation Principle</h3>
              <p>Data subjects have the right to request access to their personal information and to request correction of inaccurate personal information.</p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">4. Rights of Data Subjects</h2>
              <p>Under POPIA, data subjects have the following rights:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Right of Access:</strong> The right to confirm whether Academixy holds personal information about you and to request access to it</li>
                <li><strong>Right to Correct:</strong> The right to request correction of your personal information if it is inaccurate or incomplete</li>
                <li><strong>Right to Delete:</strong> The right to request deletion of your personal information (subject to legal obligations)</li>
                <li><strong>Right to Object:</strong> The right to object to the processing of your personal information for certain purposes</li>
                <li><strong>Right to Restrict Processing:</strong> The right to request restriction of processing of your personal information</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">5. Data Processing Activities</h2>
              <p>
                Academixy processes personal information primarily for the purposes of operating the school management system, including:
              </p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Student enrollment and record management</li>
                <li>Attendance and grade tracking</li>
                <li>Communication between schools, parents, teachers, and students</li>
                <li>Financial management and fee collection</li>
                <li>System administration and security</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">6. Data Security</h2>
              <p>
                Academixy implements appropriate security measures including:
              </p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Encryption of data in transit and at rest</li>
                <li>Regular security audits and penetration testing</li>
                <li>Access controls and user authentication</li>
                <li>Employee training on data protection</li>
                <li>Incident response procedures</li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">7. Data Retention</h2>
              <p>
                Academixy retains personal information for the duration of the service agreement and as long as necessary to fulfill the purposes for which it was collected, subject to legal and regulatory retention requirements.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">8. Data Requests</h2>
              <p>
                To exercise your rights under POPIA, please submit your request to our Information Officer with the following information:
              </p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Your full name and contact details</li>
                <li>Description of the personal information you are requesting</li>
                <li>The specific right you are exercising</li>
                <li>Any supporting documentation</li>
              </ul>
              <p className="mt-4">We will respond to your request within 20 working days.</p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">9. Complaint Procedures</h2>
              <p>
                If you believe Academixy is not complying with POPIA, you may lodge a complaint with:
              </p>
              <div className="bg-muted p-4 rounded-lg mt-4">
                <p><strong>Information Regulator (South Africa)</strong></p>
                <p><strong>Email:</strong> complaints.IR@justice.gov.za</p>
                <p><strong>Postal Address:</strong> 33 Henges Road, Brooklyn, Pretoria 0181</p>
                <p><strong>Website:</strong> www.justice.gov.za/inforeg/</p>
              </div>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">10. Updates to Compliance</h2>
              <p>
                Academixy regularly reviews and updates its POPIA compliance procedures to ensure adherence to the latest requirements and best practices.
              </p>
            </section>

            <section>
              <h2 className="font-display text-2xl font-bold mt-8 mb-4">11. Contact Information</h2>
              <p>
                For questions about POPIA compliance, please contact:
              </p>
              <div className="bg-muted p-4 rounded-lg mt-4">
                <p><strong>Email:</strong> popia@academixy.com</p>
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
