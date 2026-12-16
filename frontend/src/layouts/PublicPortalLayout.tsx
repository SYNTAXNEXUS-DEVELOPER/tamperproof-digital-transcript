import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FileCheck2, Lock, Menu, ShieldCheck, X } from 'lucide-react';
import './layouts.css';

interface PublicPortalLayoutProps {
  fullBleed?: boolean;
  children: React.ReactNode;
}

export const PublicPortalLayout: React.FC<PublicPortalLayoutProps> = ({
  fullBleed = false,
  children,
}) => {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: 'Home', to: '/verify#top' },
    { label: 'Verify Transcript', to: '/verify#check-authenticity' },
    { label: 'About', to: '/verify#why-choose-us' },
    { label: 'Help', to: '/verify#help-section' },
  ];

  return (
    <div className="vt-public-shell">
      <header className="vt-landing-header">
        <div className="vt-landing-header-inner">
          <Link to="/verify" className="vt-landing-brand" onClick={() => setMobileMenuOpen(false)}>
            <div className="vt-landing-logo-badge">
              <FileCheck2 size={20} />
            </div>
            <div className="vt-landing-brand-text">
              <span className="vt-landing-brand-title">Digital Transcript System</span>
              <span className="vt-landing-brand-sub">VeriTranscript Registry</span>
            </div>
          </Link>

          <nav className="vt-landing-nav" aria-label="Public navigation">
            {navLinks.map((item) => {
              const isHome = item.label === 'Home' && location.pathname.startsWith('/verify');
              return (
                <a
                  key={item.label}
                  href={item.to}
                  className={`vt-landing-nav-link ${isHome ? 'vt-landing-nav-link-active' : ''}`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="vt-landing-header-actions">
            <Link to="/login" className="vt-landing-login-btn">
              <Lock size={14} />
              <span>Login</span>
            </Link>
            <button
              type="button"
              className="vt-landing-hamburger"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="vt-landing-mobile-menu">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.to}
                className="vt-landing-mobile-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </header>

      <main className={fullBleed ? 'vt-public-main-full' : 'vt-public-main'}>{children}</main>

      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <ShieldCheck size={18} />
            <span style={{ fontWeight: 700, fontFamily: 'var(--font-display)' }}>
              Digital Transcript System
            </span>
          </div>
          <div className="vt-landing-footer-tagline">Secure. Verify. Trust.</div>
          <div className="vt-landing-footer-links">
            <a href="/verify#help-section">Help</a>
            <span>|</span>
            <a href="/verify#why-choose-us">Privacy Policy</a>
            <span>|</span>
            <Link to="/login">Staff &amp; Student Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
