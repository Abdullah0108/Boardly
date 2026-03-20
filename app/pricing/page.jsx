'use client';

import Link from 'next/link';
import { useState } from 'react';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';


const PLANS = [
  {
    name: 'Starter',
    price: { monthly: 0, annual: 0 },
    tagline: 'Everything you need to get your team organised — at zero cost.',
    features: [
      '1 workspace',
      'Up to 5 members',
      'Unlimited teams & boards',
      'Unlimited tickets',
      'Personal tasks (My Tasks)',
      'Private journal',
      'Browser extension',
      'Real-time sync',
      'File attachments',
    ],
    cta: 'Get started free',
    href: '/app',
    highlight: false,
    badge: null,
  },
  {
    name: 'Pro',
    price: { monthly: 12, annual: 9 },
    tagline: 'For growing teams that need more power and fewer limitations.',
    features: [
      'Unlimited members',
      'Unlimited workspaces',
      'Custom workspace branding',
      'Custom column colours',
      'Priority & due-date analytics',
      '@mention notifications',
      'Advanced assignment controls',
      'Priority email support',
      'Everything in Starter',
    ],
    cta: 'Start 14-day free trial',
    href: '/app',
    highlight: true,
    badge: 'Most popular',
  },
  {
    name: 'Team',
    price: { monthly: 29, annual: 22 },
    tagline: 'Organisations with multiple workspaces and compliance needs.',
    features: [
      'Everything in Pro',
      'SSO / SAML login',
      'Audit log (90 days)',
      'Custom data retention policy',
      'Role-based access controls',
      'Dedicated Slack support channel',
      'Onboarding call with our team',
      'SLA guarantee',
    ],
    cta: 'Contact sales',
    href: '/contact',
    highlight: false,
    badge: null,
  },
];

const FAQS = [
  {
    q: 'Do I need a credit card for the free plan?',
    a: 'No. The Starter plan is completely free — no card, no trial expiry, no bait-and-switch. We want you to actually use the product before you decide to pay.',
  },
  {
    q: 'What happens when my trial ends?',
    a: 'Your workspace stays active. If you don\'t add a payment method, you\'ll drop to the Starter plan limits automatically. Your data is always safe.',
  },
  {
    q: 'Can I change plans later?',
    a: 'Yes, upgrade or downgrade any time. Upgrades take effect immediately. Downgrades apply at the end of your billing period.',
  },
  {
    q: 'Is annual billing really cheaper?',
    a: 'You save roughly 25% by paying annually. For a 10-person team on Pro, that\'s over $350 saved per year.',
  },
  {
    q: 'What counts as a "workspace"?',
    a: 'A workspace is one organisation — one set of teams, boards, and members. Most companies need just one. Agencies or consultancies often create one per client.',
  },
  {
    q: 'Do you offer refunds?',
    a: 'If you\'re not happy within 30 days of upgrading, we\'ll refund you. No questions asked. Email us and it happens within 24 hours.',
  },
];

export default function PricingPage() {
  const [annual, setAnnual] = useState(false);
  const [openFaq, setOpenFaq] = useState(null);

  return (
    <div className="ln-root">
      <LandingNav />

      {/* ── HERO ── */}
      <section className="ln-pg-hero">
        <div className="ln-pg-hero-inner">
          <div className="ln-section-label">Pricing</div>
          <h1 className="ln-pg-h1">
            Honest pricing.<br />No gotchas.
          </h1>
          <p className="ln-pg-sub">
            Start free. Upgrade when it makes sense for your team. Downgrade any time — no cancellation fees, no locked-in contracts.
          </p>

          {/* Toggle */}
          <div className="ln-billing-toggle">
            <span className={!annual ? 'ln-bill-active' : ''}>Monthly</span>
            <button
              className={`ln-toggle-btn${annual ? ' on' : ''}`}
              onClick={() => setAnnual(!annual)}
              aria-label="Toggle annual billing"
            >
              <span className="ln-toggle-thumb" />
            </button>
            <span className={annual ? 'ln-bill-active' : ''}>
              Annual
              <span className="ln-bill-save">Save 25%</span>
            </span>
          </div>
        </div>
      </section>

      {/* ── PLANS ── */}
      <section className="ln-plans-section">
        <div className="ln-plans-grid">
          {PLANS.map(({ name, price, tagline, features, cta, href, highlight, badge }) => (
            <div key={name} className={`ln-plan-card${highlight ? ' ln-plan-highlight' : ''}`}>
              {badge && <div className="ln-plan-badge">{badge}</div>}

              <div className="ln-plan-top">
                <div className="ln-plan-name">{name}</div>
                <div className="ln-plan-price-row">
                  <span className="ln-plan-price">
                    {price.monthly === 0 ? 'Free' : `$${annual ? price.annual : price.monthly}`}
                  </span>
                  {price.monthly > 0 && (
                    <span className="ln-plan-period">/ mo per workspace</span>
                  )}
                </div>
                {annual && price.annual > 0 && (
                  <div className="ln-plan-billed">Billed ${price.annual * 12}/yr</div>
                )}
                <p className="ln-plan-tagline">{tagline}</p>
              </div>

              <Link href={href} className={highlight ? 'ln-plan-cta-primary' : 'ln-plan-cta-ghost'}>
                {cta}
              </Link>

              <ul className="ln-plan-features">
                {features.map((f) => (
                  <li key={f} className="ln-plan-feature">
                    <svg className="ln-feature-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── COMPARE ── */}
      <section className="ln-compare">
        <div className="ln-compare-inner">
          <h2 className="ln-compare-h2">Need to compare?</h2>
          <p className="ln-compare-sub">
            Not sure which plan fits? A good rule of thumb: <strong>start free</strong>, see if Bordly solves the problem, then upgrade when your team grows past 5 people or you need unlimited workspaces.
          </p>
          <Link href="/contact" className="ln-cta-secondary" style={{ marginTop: 24, display: 'inline-flex' }}>
            Talk to us — we'll help you pick →
          </Link>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="ln-pr-faq">
        <div className="ln-pr-faq-inner">
          <h2 className="ln-section-h2" style={{ marginBottom: 40 }}>Pricing questions, answered.</h2>
          <div className="ln-faq-cols">
            {FAQS.map(({ q, a }, i) => (
              <div key={q} className={`ln-faq-item${openFaq === i ? ' open' : ''}`}>
                <button
                  className="ln-faq-q"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  aria-expanded={openFaq === i}
                  aria-controls={`faq-answer-${i}`}
                >
                  <span>{q}</span>
                  <span className="ln-faq-icon" aria-hidden="true">{openFaq === i ? '−' : '+'}</span>
                </button>
                {openFaq === i && <div id={`faq-answer-${i}`} className="ln-faq-a">{a}</div>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── BOTTOM CTA ── */}
      <section className="ln-final-cta">
        <div className="ln-final-cta-inner">
          <div className="ln-fcta-label">Still deciding?</div>
          <h2 className="ln-fcta-h2">The free plan is genuinely free.<br />Start there.</h2>
          <p className="ln-fcta-p">
            No credit card. No expiry date. No "your trial ends in 3 days" emails. If Bordly works for your team, you'll know within a week.
          </p>
          <div className="ln-fcta-actions">
            <Link href="/app" className="ln-cta-primary ln-cta-large">
              Create your workspace
            </Link>
            <Link href="/contact" className="ln-cta-secondary">
              Questions? Talk to us →
            </Link>
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
