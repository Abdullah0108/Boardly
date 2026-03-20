'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const fn = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', fn);
    return () => document.removeEventListener('keydown', fn);
  }, [menuOpen]);

  const links = [
    { label: 'Extension', href: '/extension'  },
    { label: 'Pricing',   href: '/pricing'    },
    { label: 'Contact',   href: '/contact'    },
  ];

  return (
    <nav className={`ln-nav${scrolled ? ' ln-nav--scrolled' : ''}`}>
      <div className="ln-nav-inner">
        <Link href="/" className="ln-logo">
          <div className="ln-logo-mark">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="3" fill="currentColor"/>
              <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" fill="none" opacity=".5"/>
              <circle cx="12" cy="12" r="11" stroke="currentColor" strokeWidth="1" fill="none" opacity=".25"/>
            </svg>
          </div>
          <span className="ln-logo-text">Bordly</span>
        </Link>

        <div className="ln-nav-links">
          {links.map(({ label, href }) => (
            <Link
              key={label}
              href={href}
              className={`ln-nav-link${pathname === href ? ' ln-nav-link--active' : ''}`}
              aria-current={pathname === href ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </div>

        <div className="ln-nav-actions">
          <Link href="/app" className="ln-btn-ghost">Sign in</Link>
          <Link href="/pricing" className="ln-btn-cta">
            Get started free
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
          </Link>
        </div>

        <button
          className="ln-hamburger"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          aria-controls="ln-mobile-menu"
        >
          <span aria-hidden="true" className={menuOpen ? 'open' : ''} />
          <span aria-hidden="true" className={menuOpen ? 'open' : ''} />
          <span aria-hidden="true" className={menuOpen ? 'open' : ''} />
        </button>
      </div>

      {menuOpen && (
        <div id="ln-mobile-menu" className="ln-mobile-menu">
          {links.map(({ label, href }) => (
            <Link
              key={label}
              href={href}
              className="ln-mobile-link"
              aria-current={pathname === href ? 'page' : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {label}
            </Link>
          ))}
          <div className="ln-mobile-sep" />
          <Link href="/app" className="ln-mobile-link" onClick={() => setMenuOpen(false)}>Sign in</Link>
          <Link href="/pricing" className="ln-btn-cta" style={{ marginTop: 8, textAlign: 'center', justifyContent: 'center' }} onClick={() => setMenuOpen(false)}>
            Get started free
          </Link>
        </div>
      )}
    </nav>
  );
}
