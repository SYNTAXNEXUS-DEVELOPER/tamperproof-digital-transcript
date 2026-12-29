import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Award, Globe, Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { PORTAL_CONFIG } from '../config/portal';
import { useAuth } from '../context/AuthContext';
import { HamburgerButton, LiquidScrollProgress, NavOverlay, spring, type NavOverlayItem } from '../motion';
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

  const overlayItems: NavOverlayItem[] = [
    { id: 'home', label: 'Home', to: '/', active: isHomeActive },
    { id: 'verify', label: 'Verify Transcript', to: '/verify', active: isVerifyActive },
    { id: 'about', label: 'About', to: '/about', active: isTrustActive },
    { id: 'help', label: 'Help & Verification Guide', href: '/verify#how-verification-works' },
  ];

  return (
    <div className="vt-public-shell">
      <LiquidScrollProgress />
      <div className={fullBleed ? 'vt-floating-header-wrap' : 'vt-static-header-wrap'}>
        <header className="vt-landing-header">
          <div className="vt-landing-header-inner">
            <Link to="/" className="vt-landing-brand" onClick={() => setMobileMenuOpen(false)}>
              <div className="vt-landing-brand-text">
                <span className="vt-landing-brand-title">DIGITAL TRANSCRIPT SYSTEM</span>
                <span className="vt-landing-brand-sub-row">
                  <span className="vt-landing-brand-sub">University Verification Portal</span>
                  <span className="vt-student-project-tag">STUDENT PROJECT</span>
                </span>
              </div>
            </Link>

            <nav className="vt-landing-nav" aria-label="Public navigation">
              <Link
                to="/"
                className={`vt-landing-nav-link ${isHomeActive ? 'vt-landing-nav-link-active' : ''}`}
              >
                Home
                {isHomeActive && (
                  <motion.span
                    layoutId="public-nav-ink"
                    className="mx-nav-indicator"
                    transition={spring.liquid}
                  />
                )}
              </Link>
              <Link
                to="/verify"
                className={`vt-landing-nav-link ${isVerifyActive ? 'vt-landing-nav-link-active' : ''}`}
              >
                Verify Transcript
                {isVerifyActive && (
                  <motion.span
                    layoutId="public-nav-ink"
                    className="mx-nav-indicator"
                    transition={spring.liquid}
                  />
                )}
              </Link>
              <Link
                to="/about"
                className={`vt-landing-nav-link ${isTrustActive ? 'vt-landing-nav-link-active' : ''}`}
              >
                About
                {isTrustActive && (
                  <motion.span
                    layoutId="public-nav-ink"
                    className="mx-nav-indicator"
                    transition={spring.liquid}
                  />
                )}
              </Link>
              <Link to="/verify#how-verification-works" className="vt-landing-nav-link">
                Help
              </Link>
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
              <HamburgerButton
                open={mobileMenuOpen}
                onToggle={() => setMobileMenuOpen((prev) => !prev)}
                className="vt-landing-hamburger"
                controlsId="public-nav-overlay"
                ariaLabel="Toggle navigation menu"
              />
            </div>
          </div>
        </header>
      </div>

      <NavOverlay
        id="public-nav-overlay"
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="University Verification Portal"
        items={overlayItems}
        footer={
          <>
            <span>Secure • Verify • Trust</span>
            {user ? (
              <Link
                to={getRoleHomePath(user.role)}
                className="mx-nav-footer-btn"
                onClick={() => setMobileMenuOpen(false)}
              >
                Open Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="mx-nav-footer-btn"
                onClick={() => setMobileMenuOpen(false)}
              >
                <Lock size={13} />
                <span>Institutional Login</span>
              </Link>
            )}
          </>
        }
      />

      <main className={fullBleed ? 'vt-public-main-full' : 'vt-public-main'}>{children}</main>

      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: '#f8ebd8' }}>
                Digital Transcript System
              </div>
              <div style={{ fontSize: 11, color: 'rgba(248, 235, 216, 0.65)', display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span>Official Academic Verification</span>
                <span className="vt-student-project-tag vt-student-project-tag-dark">STUDENT PROJECT</span>
              </div>
            </div>
          </div>

          <div className="vt-landing-footer-tagline">Secure. Verify. Trust.</div>

          <div className="vt-landing-footer-links">
            <Link to="/verify#how-verification-works">Help</Link>
            <span>•</span>
            <Link to="/about#privacy">Privacy</Link>
            <span>•</span>
            <a href={`mailto:${PORTAL_CONFIG.registryEmail}`}>Support</a>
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
