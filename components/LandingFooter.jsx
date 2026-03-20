import Link from 'next/link';

export default function LandingFooter() {
  return (
    <footer className="ln-footer">
      <div className="ln-footer-inner">
        <div className="ln-footer-brand">
          <Link href="/" className="ln-logo" style={{ marginBottom: 12, display: 'inline-flex' }}>
            <div className="ln-logo-mark" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="3" fill="currentColor"/>
                <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" fill="none" opacity=".5"/>
                <circle cx="12" cy="12" r="11" stroke="currentColor" strokeWidth="1" fill="none" opacity=".25"/>
              </svg>
            </div>
            <span className="ln-logo-text">Bordly</span>
          </Link>
          <p className="ln-footer-tagline">
            Built for teams who are<br/>tired of losing track.
          </p>
        </div>

        <div className="ln-footer-cols">
          <div className="ln-footer-col">
            <div className="ln-footer-col-hd">Product</div>
            <Link href="/#product">How it works</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/extension">Extension</Link>
            <Link href="/app">Launch app</Link>
          </div>
          <div className="ln-footer-col">
            <div className="ln-footer-col-hd">Company</div>
            <Link href="/contact">Contact</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
      </div>

      <div className="ln-footer-bottom">
        <span>© {new Date().getFullYear()} Bordly. All rights reserved.</span>
        <div className="ln-footer-socials">
          <a href="https://twitter.com/bordlyapp" className="ln-footer-social" aria-label="Bordly on Twitter" target="_blank" rel="noopener noreferrer">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.835L1.254 2.25H8.08l4.259 5.632 5.905-5.632zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
          </a>
          <a href="https://github.com/Abdullah0108/Boardly" className="ln-footer-social" aria-label="Bordly on GitHub" target="_blank" rel="noopener noreferrer">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/></svg>
          </a>
        </div>
      </div>
    </footer>
  );
}
