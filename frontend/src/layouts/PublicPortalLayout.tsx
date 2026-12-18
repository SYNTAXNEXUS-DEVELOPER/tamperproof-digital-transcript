import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Award, Globe, Lock, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/format';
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
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHomeActive = location.pathname === '/' || location.pathname === '/home';
  const isVerifyActive =
    location.pathname.startsWith('/verify') || location.pathname.startsWith('/transcript');
  const isTrustActive =
    location.pathname.startsWith('/about') || location.pathname.startsWith('/trust-registry');

  return (
    <div className="vt-public-shell">
      <div className={fullBleed ? 'vt-floating-header-wrap' : 'vt-static-header-wrap'}>
        <header className="vt-landing-header">
          <div className="vt-landing-header-inner">
            <Link to="/" className="vt-landing-brand" onClick={() => setMobileMenuOpen(false)}>
              <div className="vt-dt-monogram" aria-hidden="true">
                DT
              </div>
              <div className="vt-landing-brand-text">
                <span className="vt-landing-brand-title">DIGITAL TRANSCRIPT SYSTEM</span>
                <span className="vt-landing-brand-sub">University Verification Portal</span>
              </div>
            </Link>

            <nav className="vt-landing-nav" aria-label="Public navigation">
              <Link
                to="/"
                className={`vt-landing-nav-link ${isHomeActive ? 'vt-landing-nav-link-active' : ''}`}
              >
                Home
              </Link>
              <Link
                to="/verify"
                className={`vt-landing-nav-link ${isVerifyActive ? 'vt-landing-nav-link-active' : ''}`}
              >
                Verify Transcript
              </Link>
              <Link
                to="/about"
                className={`vt-landing-nav-link ${isTrustActive ? 'vt-landing-nav-link-active' : ''}`}
              >
                About
              </Link>
              <a href="/verify#how-verification-works" className="vt-landing-nav-link">
                Help
              </a>
            </nav>

            <div className="vt-landing-header-actions">
              {user ? (
                <Link to={getRoleHomePath(user.role)} className="vt-landing-login-btn">
                  <span>Dashboard</span>
                </Link>
              ) : location.pathname === '/login' ? (
                <Link to="/" className="vt-landing-login-btn">
                  <span>Portal Home</span>
                </Link>
              ) : (
                <Link to="/login" className="vt-landing-login-btn">
                  <Lock size={13} />
                  <span>Login</span>
                </Link>
              )}
              <button
                type="button"
                className="vt-landing-hamburger"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Toggle navigation menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="vt-landing-mobile-menu">
              <Link
                to="/"
                className="vt-landing-mobile-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                Home
              </Link>
              <Link
                to="/verify"
                className="vt-landing-mobile-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                Verify Transcript
              </Link>
              <Link
                to="/about"
                className="vt-landing-mobile-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                About
              </Link>
              <a
                href="/verify#how-verification-works"
                className="vt-landing-mobile-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                Help
              </a>
            </div>
          )}
        </header>
      </div>

      <main className={fullBleed ? 'vt-public-main-full' : 'vt-public-main'}>{children}</main>

      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <span className="vt-dt-monogram-footer" aria-hidden="true">DT</span>
            <div>
              <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: '#f8ebd8' }}>
                Digital Transcript System
              </div>
              <div style={{ fontSize: 11, color: 'rgba(248, 235, 216, 0.65)' }}>
                Official Academic Verification
              </div>
            </div>
          </div>

          <div className="vt-landing-footer-tagline">Secure. Verify. Trust.</div>

          <div className="vt-landing-footer-links">
            <a href="/verify#how-verification-works">Help</a>
            <span>•</span>
            <a href="/#why-choose-us">Privacy Policy</a>
            <span>•</span>
            <Link to="/login">Support</Link>
          </div>
        </div>

        <div className="vt-landing-footer-icons" aria-hidden="true">
          <Lock size={14} />
          <Globe size={14} />
          <Award size={14} />
        </div>
      </footer>
    </div>
  );
};
