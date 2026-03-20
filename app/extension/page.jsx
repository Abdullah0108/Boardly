'use client';

import Link from 'next/link';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';
import { IconDownload, IconWrench, IconFolder, IconPin, IconTicket, IconCheckSquare, IconJournal } from '@/components/icons';


const STEPS = [
  { n: '01', Icon: IconDownload, title: 'Download the extension',    body: 'Click the button above to download the Bordly extension zip file to your computer.',                                                                                          note: 'File: bordly-extension.zip · ~42 KB' },
  { n: '02', Icon: IconWrench,   title: 'Open Chrome Extensions',    body: 'In Chrome, go to the address bar and type chrome://extensions — then press Enter. Toggle on "Developer mode" in the top-right corner.',                                          note: 'Also works in Edge, Brave, and Arc' },
  { n: '03', Icon: IconFolder,   title: 'Load the extension',        body: 'Unzip the downloaded file. Then click "Load unpacked" and select the unzipped bordly-extension folder. The Bordly icon will appear in your toolbar.',                             note: 'One-time setup · Takes under 30 seconds' },
  { n: '04', Icon: IconPin,      title: 'Pin it and sign in',        body: "Click the puzzle piece icon in Chrome's toolbar, find Bordly, and click the pin icon. Then click the Bordly icon and sign in with your account.",                               note: 'Same account as your Bordly workspace' },
];

const FEATURES = [
  { Icon: IconTicket,       title: 'File tickets with screenshots', body: 'Capture the screen, add a title, pick the team — ticket created in under 10 seconds without switching tabs.' },
  { Icon: IconCheckSquare,  title: 'Add personal tasks',            body: 'See something you need to follow up on? File it as a personal task with a screenshot or PDF directly from the page.' },
  { Icon: IconJournal,      title: 'Log journal entries',           body: 'Capture a decision or meeting note right from any page. Attach files from the popup without ever leaving your browser.' },
];

export default function ExtensionPage() {
  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = '/extension-download/bordly-extension.zip';
    a.download = 'bordly-extension.zip';
    a.click();
  };

  return (
    <div className="ln-root">
      <LandingNav />

      {/* ── HERO ── */}
      <section className="ln-pg-hero">
        <div className="ln-pg-hero-inner">
          <div className="ln-section-label">Browser Extension</div>
          <h1 className="ln-pg-h1">
            File a ticket from<br />any page in 8 seconds.
          </h1>
          <p className="ln-pg-sub">
            The Bordly extension lives in your browser bar. See a bug, catch a decision, add a task
            — all without switching tabs or losing your train of thought.
          </p>

          <div className="lnx-download-row">
            <button className="ln-cta-primary lnx-download-btn" onClick={handleDownload}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Download Extension
            </button>
            <span className="lnx-download-note">Free with all plans · Chrome, Edge, Brave, Arc</span>
          </div>

          <div className="lnx-compat">
            {['Chrome', 'Edge', 'Brave', 'Arc'].map((b) => (
              <span key={b} className="lnx-browser-badge">{b}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ── INSTALL STEPS ── */}
      <section className="lnx-steps-section">
        <div className="lnx-steps-inner">
          <div className="ln-section-label" style={{ textAlign: 'center', marginBottom: 12 }}>Installation guide</div>
          <h2 className="ln-section-h2" style={{ textAlign: 'center', marginBottom: 16 }}>Up in under 2 minutes.</h2>
          <p className="ln-section-p" style={{ textAlign: 'center', maxWidth: 500, margin: '0 auto 56px' }}>
            No Chrome Web Store required. Install directly from the downloaded file — works on any Chromium browser.
          </p>

          <div className="lnx-steps-grid">
            {STEPS.map(({ n, Icon, title, body, note }, i) => (
              <div key={n} className="lnx-step-card">
                <div className="lnx-step-top">
                  <div className="lnx-step-num">{n}</div>
                  <div className="lnx-step-icon"><Icon size={20} /></div>
                </div>
                <h3 className="lnx-step-title">{title}</h3>
                <p className="lnx-step-body">{body}</p>
                <div className="lnx-step-note">{note}</div>
                {i < STEPS.length - 1 && <div className="lnx-step-connector" />}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── WHAT IT DOES ── */}
      <section className="lnx-features-section">
        <div className="lnx-features-inner">
          <h2 className="ln-section-h2" style={{ marginBottom: 40 }}>What you can do from the extension</h2>
          <div className="lnx-features-grid">
            {FEATURES.map(({ Icon, title, body }) => (
              <div key={title} className="lnx-feature-card">
                <div className="lnx-feature-icon"><Icon size={24} /></div>
                <h3 className="lnx-feature-title">{title}</h3>
                <p className="lnx-feature-body">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── TROUBLESHOOTING ── */}
      <section className="lnx-faq-section">
        <div className="lnx-faq-inner">
          <h2 className="ln-section-h2" style={{ marginBottom: 32 }}>Common questions</h2>
          <div className="lnx-faq-grid">
            {[
              { q: "I don't see a Developer mode toggle", a: 'Make sure you\'re on the chrome://extensions page (not the Chrome Web Store). The toggle is in the top-right corner of that page.' },
              { q: "The extension icon doesn't appear after loading", a: 'Click the puzzle piece (Extensions) icon in the Chrome toolbar. Find Bordly in the list and click the pin icon to pin it to the bar.' },
              { q: 'I get an "invalid extension" error', a: 'Make sure you selected the unzipped folder (not the .zip file itself) when clicking "Load unpacked". The folder should contain manifest.json.' },
              { q: 'Can I use it without a Bordly account?', a: 'You need a Bordly account to create tickets and tasks. Sign up free at bordly.app — takes 60 seconds, no card required.' },
              { q: "The extension doesn't auto-fill my workspace", a: 'Sign in to the extension by clicking the Bordly icon and entering your Bordly email and password. Your workspaces will load automatically.' },
              { q: 'Does it work on Firefox?', a: 'Not yet. The extension currently supports Chromium-based browsers: Chrome, Edge, Brave, and Arc. Firefox support is on our roadmap.' },
            ].map(({ q, a }) => (
              <div key={q} className="lnx-faq-item">
                <div className="lnx-faq-q">{q}</div>
                <div className="lnx-faq-a">{a}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="ln-final-cta">
        <div className="ln-final-cta-inner">
          <div className="ln-fcta-label">Ready to install?</div>
          <h2 className="ln-fcta-h2">
            Takes 2 minutes.<br />Saves hours every week.
          </h2>
          <p className="ln-fcta-p">
            Download the extension, follow the 4 steps above, and start filing tickets without switching tabs.
          </p>
          <div className="ln-fcta-actions">
            <button className="ln-cta-primary ln-cta-large" onClick={handleDownload}>
              Download Bordly Extension
            </button>
            <Link href="/contact" className="ln-cta-secondary">
              Need help? Contact us →
            </Link>
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
