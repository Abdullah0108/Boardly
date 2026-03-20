import Link from 'next/link';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';

export default function PrivacyPage() {
  return (
    <div className="ln-root">
      <LandingNav />

      <main id="main-content">
        {/* Hero */}
        <section className="ln-legal-hero">
          <div className="ln-legal-hero-inner">
            <div className="ln-section-label">Privacy Policy</div>
            <h1 className="ln-pg-h1" style={{ fontSize: 'clamp(30px,4vw,52px)', marginBottom: 16 }}>
              Your data, handled with care.
            </h1>
            <p className="ln-legal-meta">
              Effective date: <strong>March 20, 2026</strong> &nbsp;·&nbsp; Last updated: <strong>March 20, 2026</strong>
            </p>
            <p className="ln-legal-lead">
              Bordly is a team workspace tool. We collect only what we need to run the product, never sell your data, and give you straightforward control over what you share with us.
            </p>
          </div>
        </section>

        {/* Body */}
        <section className="ln-legal-body">
          <div className="ln-legal-inner">

            <div className="ln-legal-toc">
              <div className="ln-legal-toc-title">On this page</div>
              {[
                ['#who-we-are', 'Who we are'],
                ['#what-we-collect', 'What we collect'],
                ['#how-we-use-it', 'How we use it'],
                ['#how-we-store-it', 'How we store it'],
                ['#third-parties', 'Third-party services'],
                ['#your-rights', 'Your rights'],
                ['#cookies', 'Cookies'],
                ['#children', "Children's privacy"],
                ['#changes', 'Changes to this policy'],
                ['#contact', 'Contact us'],
              ].map(([href, label]) => (
                <a key={href} href={href} className="ln-legal-toc-link">{label}</a>
              ))}
            </div>

            <div className="ln-legal-prose">

              <section id="who-we-are">
                <h2>1. Who we are</h2>
                <p>
                  Bordly ("<strong>we</strong>", "<strong>us</strong>", "<strong>our</strong>") operates the website at <strong>bordly.app</strong> and the Bordly web application. We provide team workspace software including kanban boards, personal task management, and team journaling.
                </p>
                <p>
                  If you have any questions about this policy, contact us at <Link href="/contact">our contact page</Link> or email <strong>privacy@bordly.app</strong>.
                </p>
              </section>

              <section id="what-we-collect">
                <h2>2. What we collect</h2>

                <h3>Information you provide directly</h3>
                <ul>
                  <li><strong>Account information:</strong> your email address and display name when you sign up.</li>
                  <li><strong>Profile data:</strong> an optional profile photo and avatar colour you set in your account settings.</li>
                  <li><strong>Workspace content:</strong> tickets, tasks, journal entries, comments, and file attachments you create inside Bordly.</li>
                  <li><strong>Communications:</strong> messages you send us via the contact form.</li>
                </ul>

                <h3>Information collected automatically</h3>
                <ul>
                  <li><strong>Authentication tokens:</strong> session tokens managed by our authentication provider (Supabase) to keep you signed in.</li>
                  <li><strong>Usage data:</strong> basic interaction data such as which workspace you last visited (stored locally in your browser, never sent to our servers).</li>
                </ul>

                <h3>What we do not collect</h3>
                <ul>
                  <li>We do not collect payment information directly — payments are handled entirely by our payment processor.</li>
                  <li>We do not collect precise location data.</li>
                  <li>We do not track your activity across other websites.</li>
                  <li>We do not build advertising profiles.</li>
                </ul>
              </section>

              <section id="how-we-use-it">
                <h2>3. How we use your information</h2>
                <p>We use the information we collect to:</p>
                <ul>
                  <li>Create and manage your account and workspace.</li>
                  <li>Deliver the core functionality of Bordly (boards, tasks, journal, notifications).</li>
                  <li>Send transactional emails (sign-in confirmation, password reset, team invite notifications).</li>
                  <li>Respond to support requests and contact form submissions.</li>
                  <li>Detect and prevent abuse, fraud, and security incidents.</li>
                  <li>Improve the product based on aggregate, anonymised usage patterns.</li>
                </ul>
                <p>We do not use your content (tickets, tasks, notes) to train AI models or for any purpose other than delivering the service to you.</p>
              </section>

              <section id="how-we-store-it">
                <h2>4. How we store and protect your data</h2>
                <p>
                  All Bordly data is stored in <strong>Supabase</strong>, which runs on AWS infrastructure. Data is encrypted in transit (TLS) and at rest. Supabase enforces Row Level Security (RLS) on all tables, meaning each user can only access data they are authorised to see.
                </p>
                <p>
                  File attachments (profile photos, ticket attachments, workspace logos) are stored in Supabase Storage, which uses S3-compatible object storage with private bucket policies where applicable.
                </p>
                <p>
                  We retain your data for as long as your account is active. If you delete your workspace, all associated data (teams, tickets, tasks, journal entries) is permanently deleted from our database. If you would like your account fully removed, contact us and we will process it within 30 days.
                </p>
              </section>

              <section id="third-parties">
                <h2>5. Third-party services</h2>
                <p>We use a small number of third-party services to operate Bordly:</p>
                <div className="ln-legal-table-wrap">
                  <table className="ln-legal-table">
                    <thead>
                      <tr>
                        <th>Service</th>
                        <th>Purpose</th>
                        <th>Data shared</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Supabase</td>
                        <td>Database, authentication, file storage</td>
                        <td>All user and workspace data</td>
                      </tr>
                      <tr>
                        <td>Vercel</td>
                        <td>Hosting and CDN</td>
                        <td>Request metadata (IP, headers) — standard web serving</td>
                      </tr>
                      <tr>
                        <td>Google Fonts</td>
                        <td>Typography (Geist font)</td>
                        <td>IP address on font request</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p>We do not sell your data to any third party. We do not use advertising networks or data brokers.</p>
              </section>

              <section id="your-rights">
                <h2>6. Your rights</h2>
                <p>Depending on where you are located, you may have the following rights regarding your personal data:</p>
                <ul>
                  <li><strong>Access:</strong> request a copy of the personal data we hold about you.</li>
                  <li><strong>Correction:</strong> ask us to correct inaccurate data.</li>
                  <li><strong>Deletion:</strong> ask us to delete your account and associated data.</li>
                  <li><strong>Portability:</strong> request your data in a machine-readable format.</li>
                  <li><strong>Objection:</strong> object to certain uses of your data.</li>
                </ul>
                <p>
                  To exercise any of these rights, contact us via <Link href="/contact">our contact page</Link>. We will respond within 30 days. We may ask you to verify your identity before processing a request.
                </p>
                <p>
                  If you are in the European Economic Area (EEA) or United Kingdom, you also have the right to lodge a complaint with your local data protection authority.
                </p>
              </section>

              <section id="cookies">
                <h2>7. Cookies and local storage</h2>
                <p>Bordly uses the following browser storage:</p>
                <ul>
                  <li><strong>Authentication cookies:</strong> set by Supabase to maintain your signed-in session. These are essential and cannot be disabled.</li>
                  <li><strong>localStorage:</strong> we store your last-active workspace ID locally so the app reopens to the right workspace. This never leaves your device.</li>
                  <li><strong>sessionStorage:</strong> used temporarily to pass invite tokens through the authentication flow. Cleared immediately after use.</li>
                </ul>
                <p>We do not use advertising cookies, analytics cookies, or any third-party tracking cookies.</p>
              </section>

              <section id="children">
                <h2>8. Children's privacy</h2>
                <p>
                  Bordly is not directed at children under the age of 16. We do not knowingly collect personal data from anyone under 16. If you believe a child has provided us with personal data, please contact us and we will delete it promptly.
                </p>
              </section>

              <section id="changes">
                <h2>9. Changes to this policy</h2>
                <p>
                  We may update this Privacy Policy from time to time. When we do, we will update the "Last updated" date at the top of this page. For significant changes, we will notify users via email or an in-app notice. Your continued use of Bordly after a change constitutes acceptance of the updated policy.
                </p>
              </section>

              <section id="contact">
                <h2>10. Contact us</h2>
                <p>
                  If you have any questions, concerns, or requests regarding this Privacy Policy or how we handle your data, please contact us:
                </p>
                <ul>
                  <li><strong>Via our contact form:</strong> <Link href="/contact">bordly.app/contact</Link></li>
                  <li><strong>By email:</strong> privacy@bordly.app</li>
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
