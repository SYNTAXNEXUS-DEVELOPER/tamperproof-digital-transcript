import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailCheck, XCircle } from 'lucide-react';
import { authService } from '../../api/services';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import '../public/verification-portal.css';

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your institutional email address…' : 'Missing email verification token.'
  );

  useEffect(() => {
    if (!token) return;
    authService
      .confirmEmailVerification(token)
      .then((res) => {
        setStatus('success');
        setMessage(res.detail || 'Your institutional email has been verified.');
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Verification link is invalid or has expired.');
      });
  }, [token]);

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />
        <div className="vpp-container" style={{ maxWidth: 620 }}>
          <section className="vpp-card" style={{ padding: 32, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
              {status === 'success' ? (
                <CheckCircle2 size={40} color="#16a34a" />
              ) : status === 'error' ? (
                <XCircle size={40} color="#dc2626" />
              ) : (
                <MailCheck size={40} color="#7c4a24" />
              )}
            </div>
            <h1 className="vpp-title" style={{ fontSize: 26 }}>
              Institutional Email Verification
            </h1>
            <p className="vpp-subtitle" style={{ marginTop: 8, marginBottom: 20 }}>
              {message}
            </p>
            <Link to="/login" className="vp-bronze-btn" style={{ display: 'inline-flex' }}>
              Continue to Sign In
            </Link>
          </section>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
