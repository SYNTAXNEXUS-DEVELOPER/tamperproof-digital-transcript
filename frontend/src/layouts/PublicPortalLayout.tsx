import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import './layouts.css';

interface PublicPortalLayoutProps {
  children: React.ReactNode;
}

export const PublicPortalLayout: React.FC<PublicPortalLayoutProps> = ({ children }) => {
  return (
    <div className="vt-public-shell">
      <header className="vt-public-header">
        <div className="vt-public-header-inner">
          <Link to="/verify" style={{ color: '#ffffff', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 'var(--radius-default)',
                backgroundColor: 'var(--color-tertiary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldCheck size={20} color="#ffffff" />
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17 }}>
                VeriTranscript
              </div>
              <div className="label-sm" style={{ color: 'var(--color-on-primary-container)' }}>
                Official Academic Credential Verification
              </div>
            </div>
          </Link>

          <div className="row-center">
            <Link to="/verify" style={{ color: '#ffffff', fontSize: 13, fontWeight: 600 }}>
              Verify Transcript
            </Link>
            <Link
              to="/login"
              style={{
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                padding: '7px 14px',
                borderRadius: 'var(--radius-default)',
                border: '1px solid rgba(255,255,255,0.28)',
              }}
            >
              Institutional Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="vt-public-main">{children}</main>
    </div>
  );
};
