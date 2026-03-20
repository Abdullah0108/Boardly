import Link from 'next/link';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';

export default function TermsPage() {
  return (
    <div className="ln-root">
      <LandingNav />

      <main id="main-content">
        {/* Hero */}
        <section className="ln-legal-hero">
          <div className="ln-legal-hero-inner">
            <div className="ln-section-label">Terms of Service</div>
            <h1 className="ln-pg-h1" style={{ fontSize: 'clamp(30px,4vw,52px)', marginBottom: 16 }}>
              Plain-English terms.
            </h1>
            <p className="ln-legal-meta">
              Effective date: <strong>March 20, 2026</strong> &nbsp;·&nbsp; Last updated: <strong>March 20, 2026</strong>
            </p>
            <p className="ln-legal-lead">
              These terms govern your use of Bordly. We have written them to be as clear and concise as possible. If something is unclear, <Link href="/contact">ask us</Link>.
            </p>
          </div>
        </section>

        {/* Body */}
        <section className="ln-legal-body">
          <div className="ln-legal-inner">

            <div className="ln-legal-toc">
              <div className="ln-legal-toc-title">On this page</div>
              {[
                ['#acceptance', 'Acceptance of terms'],
                ['#the-service', 'The service'],
                ['#your-account', 'Your account'],
                ['#acceptable-use', 'Acceptable use'],
                ['#content', 'Your content'],
                ['#payment', 'Payment & billing'],
                ['#availability', 'Availability'],
                ['#intellectual-property', 'Intellectual property'],
                ['#disclaimer', 'Disclaimer of warranties'],
                ['#liability', 'Limitation of liability'],
                ['#termination', 'Termination'],
                ['#changes', 'Changes to terms'],
                ['#contact', 'Contact us'],
              ].map(([href, label]) => (
                <a key={href} href={href} className="ln-legal-toc-link">{label}</a>
              ))}
            </div>

            <div className="ln-legal-prose">

              <section id="acceptance">
                <h2>1. Acceptance of terms</h2>
                <p>
                  By creating an account or using Bordly ("<strong>the Service</strong>"), you agree to be bound by these Terms of Service ("<strong>Terms</strong>"). If you do not agree, do not use the Service. If you are using Bordly on behalf of an organisation, you represent that you have the authority to bind that organisation to these Terms.
                </p>
              </section>

              <section id="the-service">
                <h2>2. The service</h2>
                <p>
                  Bordly provides a team workspace including kanban-style ticket boards, personal task management, team journals, and a browser extension. We reserve the right to modify, add to, or discontinue features at any time, with reasonable notice where practical.
                </p>
              </section>

              <section id="your-account">
                <h2>3. Your account</h2>
                <ul>
                  <li>You must provide a valid email address to create an account.</li>
                  <li>You are responsible for keeping your login credentials secure.</li>
                  <li>You must promptly notify us if you suspect unauthorised access to your account.</li>
                  <li>You may not share your account with others or create accounts on behalf of someone else without their consent.</li>
                  <li>You must be at least 16 years old to use Bordly.</li>
                </ul>
              </section>

              <section id="acceptable-use">
                <h2>4. Acceptable use</h2>
                <p>You agree not to use Bordly to:</p>
                <ul>
                  <li>Violate any applicable law or regulation.</li>
                  <li>Upload or share content that is illegal, harmful, abusive, defamatory, or infringes a third party's rights.</li>
                  <li>Attempt to gain unauthorised access to other users' workspaces or data.</li>
                  <li>Interfere with or disrupt the Service or its servers.</li>
                  <li>Scrape, crawl, or systematically extract data from the Service without our written permission.</li>
                  <li>Resell or sub-license access to the Service without our written permission.</li>
                  <li>Upload malware, viruses, or any other malicious code.</li>
                </ul>
                <p>
                  We reserve the right to suspend or terminate accounts that violate these rules, with or without prior notice depending on the severity.
                </p>
              </section>

              <section id="content">
                <h2>5. Your content</h2>
                <p>
                  "<strong>Your Content</strong>" means any text, files, images, or other material you upload or create within Bordly (tickets, tasks, journal entries, comments, attachments).
                </p>
                <ul>
                  <li>You retain ownership of your content. We do not claim intellectual property rights over it.</li>
                  <li>You grant Bordly a limited, non-exclusive licence to store, process, and display your content solely to operate and provide the Service to you.</li>
                  <li>You are responsible for ensuring your content does not infringe third-party rights or violate applicable laws.</li>
                  <li>We do not use your content to train AI models or for any purpose outside delivering the Service.</li>
                </ul>
                <p>
                  When you delete content or your account, we will delete your content from our systems within 30 days, except where we are required by law to retain it.
                </p>
              </section>

              <section id="payment">
                <h2>6. Payment and billing</h2>
                <p>
                  The Starter plan is free with no credit card required. Paid plans are billed monthly or annually as selected at checkout.
                </p>
                <ul>
                  <li>Prices are displayed in USD and are subject to change with 30 days' notice.</li>
                  <li>Subscriptions renew automatically unless cancelled before the renewal date.</li>
                  <li>You may cancel your subscription at any time from your account settings. You will retain access until the end of the current billing period — we do not offer pro-rata refunds for partial periods.</li>
                  <li>We reserve the right to modify pricing with 30 days' notice. Continued use of a paid plan after a price change constitutes acceptance of the new price.</li>
                </ul>
              </section>

              <section id="availability">
                <h2>7. Availability and uptime</h2>
                <p>
                  We aim to provide a reliable service but do not guarantee 100% uptime. Scheduled maintenance, third-party outages (e.g. Supabase, Vercel), and unexpected incidents may cause temporary unavailability. We will make reasonable efforts to communicate planned downtime in advance.
                </p>
                <p>
                  The Service is provided "as is". We are not liable for any loss resulting from downtime or data unavailability.
                </p>
              </section>

              <section id="intellectual-property">
                <h2>8. Intellectual property</h2>
                <p>
                  All rights to the Bordly name, logo, design, code, and features belong to Bordly. Nothing in these Terms transfers any intellectual property rights to you except the limited right to use the Service as described here.
                </p>
                <p>
                  If you provide feedback, suggestions, or ideas about the Service, you grant us a perpetual, royalty-free right to use them without restriction or compensation.
                </p>
              </section>

              <section id="disclaimer">
                <h2>9. Disclaimer of warranties</h2>
                <p>
                  To the maximum extent permitted by law, Bordly is provided "<strong>as is</strong>" and "<strong>as available</strong>" without warranties of any kind, either express or implied, including but not limited to implied warranties of merchantability, fitness for a particular purpose, and non-infringement.
                </p>
                <p>
                  We do not warrant that the Service will be uninterrupted, error-free, or free from harmful components.
                </p>
              </section>

              <section id="liability">
                <h2>10. Limitation of liability</h2>
                <p>
                  To the maximum extent permitted by applicable law, Bordly and its team shall not be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, data, goodwill, or business opportunities, arising from your use of or inability to use the Service.
                </p>
                <p>
                  Our total aggregate liability to you for any claim arising from these Terms or the Service shall not exceed the greater of (a) the amount you paid us in the 12 months preceding the claim, or (b) USD $50.
                </p>
              </section>

              <section id="termination">
                <h2>11. Termination</h2>
                <p>
                  You may stop using the Service and delete your account at any time via your workspace settings.
                </p>
                <p>
                  We may suspend or terminate your account if you breach these Terms, or if we choose to discontinue the Service, with reasonable notice where practical. Upon termination, your right to use the Service ceases immediately. We will delete your data within 30 days of account closure, unless legally required to retain it.
                </p>
              </section>

              <section id="changes">
                <h2>12. Changes to these terms</h2>
                <p>
                  We may update these Terms from time to time. We will notify you of material changes by updating the "Last updated" date on this page and, for significant changes, by email or in-app notice. Your continued use of the Service after a change means you accept the updated Terms.
                </p>
              </section>

              <section id="contact">
                <h2>13. Contact us</h2>
                <p>
                  If you have any questions about these Terms, please reach out:
                </p>
                <ul>
                  <li><strong>Via our contact form:</strong> <Link href="/contact">bordly.app/contact</Link></li>
                  <li><strong>By email:</strong> legal@bordly.app</li>
                </ul>
              </section>

            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
