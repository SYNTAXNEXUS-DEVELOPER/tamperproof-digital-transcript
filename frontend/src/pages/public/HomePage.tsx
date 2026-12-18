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
        <div className="vp-hero-inner">
          <div className="vp-hero-content">
            <span className="vp-badge-pill">
              <ShieldCheck size={14} />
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
          </div>
        </div>
      </section>

      <div className="vp-section-wrap">
        {/* Feature Strip */}
        <div className="vp-feature-strip">
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><ShieldCheck size={18} /></div>
            <span>Cryptographic Security</span>
          </div>
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><QrCode size={18} /></div>
            <span>QR Code Verification</span>
          </div>
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><Lock size={18} /></div>
            <span>Tamper-Evident Records</span>
          </div>
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><Zap size={18} /></div>
            <span>Instant Access</span>
          </div>
        </div>

        {/* Quick Check Transcript Authenticity Card */}
        <section id="check-authenticity" className="vp-verify-card">
          <div className="vp-verify-left">
            <span className="vp-badge-pill">Verify a Transcript</span>
            <h2 className="headline-lg" style={{ color: '#2d1b10' }}>
              Check Transcript Authenticity
            </h2>
            <p style={{ color: '#4b433d', fontSize: 14, lineHeight: '21px' }}>
              Enter the verification code or scan the QR code on the transcript, or open the verification portal to upload an official PDF.
            </p>
          </div>

          <div className="vp-verify-right">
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
          </div>
        </section>

        {/* Why Choose Us Section */}
        <section id="why-choose-us" className="vp-trust-section">
          <div className="vp-trust-header">
            <span className="body-sm" style={{ fontWeight: 700, color: '#6d4120' }}>
              Why Choose Us?
            </span>
            <h2 className="headline-md" style={{ color: '#2d1b10', marginTop: 4 }}>
              Built for Trust, Designed for You
            </h2>
          </div>

          <div className="vp-trust-grid">
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><Lock size={18} /></div>
              <h3 className="title-md">Tamper-Evident Security</h3>
              <p className="body-sm">
                Powered by official digital signatures and tamper-evident document verification.
              </p>
            </div>
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><Zap size={18} /></div>
              <h3 className="title-md">Instant Verification</h3>
              <p className="body-sm">
                Validate transcript status and cryptographic authenticity in seconds.
              </p>
            </div>
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><ShieldCheck size={18} /></div>
              <h3 className="title-md">Trusted &amp; Reliable</h3>
              <p className="body-sm">
                A secure verification solution for institutions, employers, and graduates.
              </p>
            </div>
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><Globe size={18} /></div>
              <h3 className="title-md">Easy Access</h3>
              <p className="body-sm">
                Verify your transcript anywhere, anytime on desktop or mobile.
              </p>
            </div>
          </div>
        </section>
      </div>
    </PublicPortalLayout>
  );
};
