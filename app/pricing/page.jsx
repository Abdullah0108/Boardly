'use client';

import Link from 'next/link';
import { useState } from 'react';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';
import { FEATURES, PAID_FEATURE_IDS, CORE_FEATURE_IDS } from '@/lib/features';

// ── FAQ ───────────────────────────────────────────────────────────────────────
const FAQS = [
  {
    q: 'Do I need a credit card for the free plan?',
    a: 'No. The Starter plan is completely free — no card, no trial expiry, no bait-and-switch. We want you to actually use the product before you decide to pay.',
  },
  {
    q: 'What happens when my trial ends?',
    a: "Your workspace stays active. If you don't add a payment method, you'll drop to the Starter plan limits automatically. Your data is always safe.",
  },
  {
    q: 'Can I change plans later?',
    a: 'Yes, upgrade or downgrade any time. Upgrades take effect immediately. Downgrades apply at the end of your billing period.',
  },
  {
    q: 'Is annual billing really cheaper?',
    a: "You save roughly 25% by paying annually. For a 10-person team on Pro, that's over $350 saved per year.",
  },
  {
    q: 'What counts as a "workspace"?',
    a: 'A workspace is one organisation — one set of teams, boards, and members. Most companies need just one. Agencies often create one per client.',
  },
  {
    q: 'Do you offer refunds?',
    a: "If you're not happy within 30 days of upgrading, we'll refund you. No questions asked. Email us and it happens within 24 hours.",
  },
];

// ── Custom plan builder ───────────────────────────────────────────────────────
function CustomPlanBuilder() {
  const [enabled, setEnabled] = useState(new Set());

  const toggle = (id) =>
    setEnabled((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const total = [...enabled].reduce((sum, id) => sum + (FEATURES[id]?.price ?? 0), 0);

  const customHref =
    enabled.size === 0
      ? '/app?plan=basic'
      : `/app?plan=custom&features=${[...enabled].join(',')}`;

  return (
    <div className="ln-plan-card ln-custom-card">
      <div className="ln-plan-top">
        <div className="ln-plan-name">Custom</div>
        <div className="ln-plan-price-row">
          <span className="ln-plan-price">${total}</span>
          <span className="ln-plan-period">/ mo per workspace</span>
        </div>
        <p className="ln-plan-tagline">
          Pick only the modules your team actually uses. Start with the core and add on.
        </p>
      </div>

      <div className="ln-feat-section-label">Always included</div>
      <ul className="ln-feat-list">
        {CORE_FEATURE_IDS.map((id) => (
          <li key={id} className="ln-feat-row ln-feat-row-core">
            <span className="ln-feat-toggle ln-feat-toggle-locked" aria-disabled="true">
              <span className="ln-feat-toggle-thumb" />
            </span>
            <span className="ln-feat-name">{FEATURES[id].label}</span>
            <span className="ln-feat-price">Free</span>
          </li>
        ))}
      </ul>

      <div className="ln-feat-section-label" style={{ marginTop: 16 }}>Add-ons</div>
      <ul className="ln-feat-list">
        {PAID_FEATURE_IDS.map((id) => {
          const on = enabled.has(id);
          return (
            <li key={id} className="ln-feat-row">
              <button
                className={`ln-feat-toggle${on ? ' on' : ''}`}
                onClick={() => toggle(id)}
                aria-pressed={on}
                aria-label={`Toggle ${FEATURES[id].label}`}
              >
                <span className="ln-feat-toggle-thumb" />
              </button>
              <span className="ln-feat-name">{FEATURES[id].label}</span>
              <span className="ln-feat-price">+${FEATURES[id].price}/mo</span>
            </li>
          );
        })}
      </ul>

      <div className="ln-custom-total">
        <span>Total</span>
        <span className="ln-custom-total-price">${total}/mo</span>
      </div>

      <Link href={customHref} className="ln-plan-cta-ghost" style={{ marginTop: 20 }}>
        {enabled.size === 0 ? 'Start with core features' : `Start with ${enabled.size} add-on${enabled.size > 1 ? 's' : ''}`}
      </Link>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function PricingPage() {
  const [annual, setAnnual]   = useState(false);
  const [openFaq, setOpenFaq] = useState(null);

  const PLAN_CARDS = [
    {
      id:        'basic',
      name:      'Starter',
      price:     { monthly: 0, annual: 0 },
      tagline:   'Everything you need to get your team organised — at zero cost.',
      features:  CORE_FEATURE_IDS.map((id) => FEATURES[id].label),
      cta:       'Get started free',
      href:      '/app?plan=basic',
      highlight: false,
      badge:     null,
    },
    {
      id:        'pro',
      name:      'Pro',
      price:     { monthly: 12, annual: 9 },
      tagline:   'Every feature, unlimited. For teams that mean business.',
      features:  Object.values(FEATURES).map((f) => f.label),
      cta:       'Start 14-day free trial',
      href:      '/app?plan=pro',
      highlight: true,
      badge:     'Most popular',
    },
  ];

  return (
    <div className="ln-root">
      <LandingNav />

      {/* ── Hero ── */}
      <section className="ln-pg-hero">
        <div className="ln-pg-hero-inner">
          <div className="ln-section-label">Pricing</div>
          <h1 className="ln-pg-h1">Honest pricing.<br />No gotchas.</h1>
          <p className="ln-pg-sub">
            Start free. Upgrade when it makes sense for your team. Build a custom plan and pay only for what you use.
          </p>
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

      {/* ── Plans: 2 fixed + 1 custom builder ── */}
      <section className="ln-plans-section">
        <div className="ln-plans-grid ln-plans-grid-3">
          {PLAN_CARDS.map(({ id, name, price, tagline, features, cta, href, highlight, badge }) => (
            <div key={id} className={`ln-plan-card${highlight ? ' ln-plan-highlight' : ''}`}>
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
                    <svg className="ln-feature-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <CustomPlanBuilder />
        </div>
      </section>

      {/* ── Compare ── */}
      <section className="ln-compare">
        <div className="ln-compare-inner">
          <h2 className="ln-compare-h2">Not sure which plan?</h2>
          <p className="ln-compare-sub">
            Start free with the core features. Upgrade to Pro when you need everything, or build a custom plan and pay only for what your team uses — no bloat, no waste.
          </p>
          <Link href="/contact" className="ln-cta-secondary" style={{ marginTop: 24, display: 'inline-flex' }}>
            Talk to us — we will help you pick →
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

      {/* ── Bottom CTA ── */}
      <section className="ln-final-cta">
        <div className="ln-final-cta-inner">
          <div className="ln-fcta-label">Still deciding?</div>
          <h2 className="ln-fcta-h2">The free plan is genuinely free.<br />Start there.</h2>
          <p className="ln-fcta-p">
            No credit card. No expiry date. No countdown emails. If Boardly works for your team, you will know within a week.
          </p>
          <div className="ln-fcta-actions">
            <Link href="/app" className="ln-cta-primary ln-cta-large">Create your workspace</Link>
            <Link href="/contact" className="ln-cta-secondary">Questions? Talk to us →</Link>
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
