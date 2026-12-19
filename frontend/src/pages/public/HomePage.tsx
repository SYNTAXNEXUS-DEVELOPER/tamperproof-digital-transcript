import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Globe,
  Info,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { MotionItem, MotionReveal, MotionStagger, ShieldSealIcon } from '../../motion';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import './verification-portal.css';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [quickCode, setQuickCode] = useState('');

  const handleQuickVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickCode.trim();
    if (trimmed) {
      navigate(`/verify/${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/verify');
    }
  };

  return (
    <PublicPortalLayout fullBleed>
      {/* Hero Section */}
      <section id="top" className="vp-hero">
        <svg className="mx-hero-rings" viewBox="0 0 560 560" fill="none" aria-hidden="true">
          <circle
            className="mx-hero-ring-outer"
            cx="280"
            cy="280"
            r="260"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="12 10"
          />
          <circle
            className="mx-hero-ring-inner"
            cx="280"
            cy="280"
            r="204"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="4 14"
          />
        </svg>

        <div className="vp-hero-inner">
          <MotionReveal direction="liquid" className="vp-hero-content">
            <span className="vp-badge-pill">
              <ShieldSealIcon size={14} />
              Secure • Reliable • Authentic
            </span>
            <h1 className="vp-hero-title">Digital Transcript System</h1>
            <p className="vp-hero-subtitle">Your Academic Records. Secured for Life.</p>
            <p className="vp-hero-desc">
              A modern, tamper-evident solution for issuing, verifying, and managing official digital transcripts with cryptographic signatures and QR verification.
            </p>
            <div className="vp-hero-actions">
              <Link to="/verify" className="vp-cta-primary">
                <Search size={15} />
                <span>Verify Transcript</span>
                <ArrowRight size={15} />
              </Link>
              <a href="#why-choose-us" className="vp-cta-outline">
                <Info size={15} />
                <span>Learn More</span>
              </a>
            </div>
          </MotionReveal>
        </div>

        <div className="mx-scroll-cue" aria-hidden="true">
          <span>Scroll</span>
          <i />
        </div>
      </section>

      <div className="vp-section-wrap">
        {/* Feature Strip */}
        <MotionStagger className="vp-feature-strip" gap={0.08}>
          <MotionItem className="vp-feature-item">
            <div className="vp-feature-icon"><ShieldCheck size={18} /></div>
            <span>Cryptographic Security</span>
          </MotionItem>
          <MotionItem className="vp-feature-item">
            <div className="vp-feature-icon"><QrCode size={18} /></div>
            <span>QR Code Verification</span>
          </MotionItem>
          <MotionItem className="vp-feature-item">
            <div className="vp-feature-icon"><Lock size={18} /></div>
            <span>Tamper-Evident Records</span>
          </MotionItem>
          <MotionItem className="vp-feature-item">
            <div className="vp-feature-icon"><Zap size={18} /></div>
            <span>Instant Access</span>
          </MotionItem>
        </MotionStagger>

        <div className="mx-marquee" style={{ borderRadius: 12, marginTop: 22 }} aria-hidden="true">
          <div className="mx-marquee-track">
            {[...Array(2)].flatMap((_, loop) =>
              [
                'PAdES-LTA Cryptographic Signatures',
                'SHA-256 Document Integrity',
                'Instant QR Verification',
                'Tamper-Evident Audit Ledger',
                'Global Employer & Institutional Trust',
                'Zero-Tamper Academic Credentials',
              ].map((item, idx) => (
                <span key={`${loop}-${idx}`} className="mx-marquee-item">
                  <span className="mx-marquee-dot" />
                  <span>{item}</span>
                </span>
              ))
            )}
          </div>
        </div>

        {/* Quick Check Transcript Authenticity Card */}
        <MotionReveal direction="depth">
          <section id="check-authenticity" className="vp-verify-card">
            <MotionReveal direction="left" delay={0.08} className="vp-verify-left">
              <span className="vp-badge-pill">Verify a Transcript</span>
              <h2 className="headline-lg" style={{ color: '#2d1b10' }}>
                Check Transcript Authenticity
              </h2>
              <p style={{ color: '#4b433d', fontSize: 14, lineHeight: '21px' }}>
                Enter the verification code or scan the QR code on the transcript, or open the verification portal to upload an official PDF.
              </p>
            </MotionReveal>

            <MotionReveal direction="right" delay={0.12} className="vp-verify-right">
              <form onSubmit={handleQuickVerify} className="vp-home-code-row">
                <div className="vp-code-input-wrap">
                  <QrCode size={17} className="vp-code-input-icon" />
                  <input
                    type="text"
                    className="vp-code-input mono"
                    placeholder="Enter Verification Code..."
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value)}
                    aria-label="Enter Verification Code"
                  />
                </div>
                <button type="submit" className="vp-bronze-btn">
                  <Search size={15} />
                  <span>Verify</span>
                </button>
              </form>

              <div className="vp-or-divider">OR</div>

              <Link to="/verify?tab=qr" className="vp-scan-qr-outline-btn">
                <QrCode size={16} />
                <span>Scan QR Code or Upload PDF</span>
              </Link>
            </MotionReveal>
          </section>
        </MotionReveal>

        {/* Why Choose Us Section */}
        <section id="why-choose-us" className="vp-trust-section">
          <MotionReveal direction="up" className="vp-trust-header">
            <span className="body-sm" style={{ fontWeight: 700, color: '#6d4120' }}>
              Why Choose Us?
            </span>
            <h2 className="headline-md" style={{ color: '#2d1b10', marginTop: 4 }}>
              Built for Trust, Designed for You
            </h2>
          </MotionReveal>

          <MotionStagger className="vp-trust-grid" gap={0.07}>
            <MotionItem className="vp-trust-card">
              <div className="vp-feature-icon"><Lock size={18} /></div>
              <h3 className="title-md">Tamper-Evident Security</h3>
              <p className="body-sm">
                Powered by official digital signatures and tamper-evident document verification.
              </p>
            </MotionItem>
            <MotionItem className="vp-trust-card">
              <div className="vp-feature-icon"><Zap size={18} /></div>
              <h3 className="title-md">Instant Verification</h3>
              <p className="body-sm">
                Validate transcript status and cryptographic authenticity in seconds.
              </p>
            </MotionItem>
            <MotionItem className="vp-trust-card">
              <div className="vp-feature-icon"><ShieldCheck size={18} /></div>
              <h3 className="title-md">Trusted &amp; Reliable</h3>
              <p className="body-sm">
                A secure verification solution for institutions, employers, and graduates.
              </p>
            </MotionItem>
            <MotionItem className="vp-trust-card">
              <div className="vp-feature-icon"><Globe size={18} /></div>
              <h3 className="title-md">Easy Access</h3>
              <p className="body-sm">
                Verify your transcript anywhere, anytime on desktop or mobile.
              </p>
            </MotionItem>
          </MotionStagger>
        </section>
      </div>
    </PublicPortalLayout>
  );
};
