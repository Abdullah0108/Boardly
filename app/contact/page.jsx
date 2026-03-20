'use client';

import { useState } from 'react';
import Link from 'next/link';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';
import { IconChat, IconDollar, IconBug } from '@/components/icons';


const REASONS = [
  { value: 'sales',    label: 'I want to upgrade / ask about pricing' },
  { value: 'support',  label: 'I need help with something in the app' },
  { value: 'feature',  label: 'I have a feature request or feedback' },
  { value: 'partner',  label: "I\u2019m interested in a partnership" },
  { value: 'other',    label: 'Something else' },
];

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', reason: '', message: '' });
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState({});

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: '' }));
  };

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim())    errs.name    = 'Required';
    if (!form.email.trim())   errs.email   = 'Required';
    if (!form.reason)         errs.reason  = 'Pick one';
    if (!form.message.trim()) errs.message = 'Required';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    // Non-functional — just show success state
    setSubmitted(true);
  };

  return (
    <div className="ln-root">
      <LandingNav />

      <section className="ln-contact-section">
        <div className="ln-contact-inner">

          {/* Left col */}
          <div className="ln-contact-left">
            <div className="ln-section-label">Contact</div>
            <h1 className="ln-pg-h1" style={{ fontSize: 'clamp(32px,4vw,52px)', marginBottom: 20 }}>
              We actually<br />read these.
            </h1>
            <p className="ln-contact-sub">
              Not a support bot, not a ticket queue. A real person from the Bordly team replies within one business day — usually sooner.
            </p>

            <div className="ln-contact-cards">
              <div className="ln-contact-card">
                <div className="ln-contact-card-icon"><IconChat size={20} /></div>
                <div>
                  <div className="ln-contact-card-title">General enquiries</div>
                  <div className="ln-contact-card-desc">Questions about the product, the team, or anything else.</div>
                </div>
              </div>
              <div className="ln-contact-card">
                <div className="ln-contact-card-icon"><IconDollar size={20} /></div>
                <div>
                  <div className="ln-contact-card-title">Sales & pricing</div>
                  <div className="ln-contact-card-desc">Custom plans, volume pricing, enterprise features — let's talk.</div>
                </div>
              </div>
              <div className="ln-contact-card">
                <div className="ln-contact-card-icon"><IconBug size={20} /></div>
                <div>
                  <div className="ln-contact-card-title">Bug reports</div>
                  <div className="ln-contact-card-desc">Found something broken? Tell us and we'll fix it fast.</div>
                </div>
              </div>
            </div>

            <div className="ln-contact-note">
              <span>Average response time:</span>
              <strong>&lt; 4 hours</strong>
            </div>
          </div>

          {/* Right col — form */}
          <div className="ln-contact-right">
            {submitted ? (
              <div className="ln-contact-success">
                <div className="ln-success-icon">✓</div>
                <h3 className="ln-success-title">Got it — we'll be in touch.</h3>
                <p className="ln-success-sub">
                  Expect a reply within one business day. If it's urgent, mention that in your message and we'll prioritise.
                </p>
                <Link href="/" className="ln-cta-secondary" style={{ marginTop: 24, display: 'inline-flex' }}>
                  ← Back to Bordly
                </Link>
              </div>
            ) : (
              <form className="ln-contact-form" onSubmit={submit} noValidate>
                <h2 className="ln-form-title">Send us a message</h2>

                <div className="ln-form-row">
                  <div className={`ln-form-field${errors.name ? ' err' : ''}`}>
                    <label htmlFor="contact-name" className="ln-form-label">Your name</label>
                    <input
                      id="contact-name"
                      className="ln-form-input"
                      placeholder="Alex Johnson"
                      value={form.name}
                      onChange={(e) => set('name', e.target.value)}
                      aria-required="true"
                      aria-describedby={errors.name ? 'contact-name-err' : undefined}
                      aria-invalid={!!errors.name}
                    />
                    {errors.name && <span id="contact-name-err" className="ln-form-err" role="alert">{errors.name}</span>}
                  </div>
                  <div className={`ln-form-field${errors.email ? ' err' : ''}`}>
                    <label htmlFor="contact-email" className="ln-form-label">Work email</label>
                    <input
                      id="contact-email"
                      className="ln-form-input"
                      type="email"
                      placeholder="alex@company.com"
                      value={form.email}
                      onChange={(e) => set('email', e.target.value)}
                      aria-required="true"
                      aria-describedby={errors.email ? 'contact-email-err' : undefined}
                      aria-invalid={!!errors.email}
                    />
                    {errors.email && <span id="contact-email-err" className="ln-form-err" role="alert">{errors.email}</span>}
                  </div>
                </div>

                <div className={`ln-form-field${errors.reason ? ' err' : ''}`}>
                  <label htmlFor="contact-reason" className="ln-form-label">What's this about?</label>
                  <select
                    id="contact-reason"
                    className="ln-form-select"
                    value={form.reason}
                    onChange={(e) => set('reason', e.target.value)}
                    aria-required="true"
                    aria-describedby={errors.reason ? 'contact-reason-err' : undefined}
                    aria-invalid={!!errors.reason}
                  >
                    <option value="">Pick one…</option>
                    {REASONS.map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  {errors.reason && <span id="contact-reason-err" className="ln-form-err" role="alert">{errors.reason}</span>}
                </div>

                <div className={`ln-form-field${errors.message ? ' err' : ''}`}>
                  <label htmlFor="contact-message" className="ln-form-label">Your message</label>
                  <textarea
                    id="contact-message"
                    className="ln-form-textarea"
                    placeholder="Give us as much context as you like. The more we know, the more useful our reply will be."
                    value={form.message}
                    onChange={(e) => set('message', e.target.value)}
                    rows={5}
                    aria-required="true"
                    aria-describedby={errors.message ? 'contact-message-err' : undefined}
                    aria-invalid={!!errors.message}
                  />
                  {errors.message && <span id="contact-message-err" className="ln-form-err" role="alert">{errors.message}</span>}
                </div>

                <button type="submit" className="ln-form-submit">
                  Send message
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                </button>

                <p className="ln-form-disclaimer">
                  We don't share your info with anyone. Ever.
                </p>
              </form>
            )}
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
