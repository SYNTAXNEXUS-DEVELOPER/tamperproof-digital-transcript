import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { LockSecurityIcon } from '../../motion';
import { authService } from '../../api/services';
import { Alert } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import '../public/verification-portal.css';

export const ForgotPasswordPage: React.FC = () => {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await authService.requestPasswordReset(email);
      setMessage(res.detail);
      toast.success(res.detail, 'Reset Link Sent');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process password reset request.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />
        <div className="vpp-container">
          <header className="vpp-header">
            <span className="vpp-portal-pill">
              <LockSecurityIcon size={13} />
              <span>Account Recovery</span>
            </span>
            <h1 className="vpp-title">Reset Your Password</h1>
            <p className="vpp-subtitle">
              Enter your personal or school email address to receive a secure password reset link.
            </p>
          </header>

          <section className="vpp-card" style={{ maxWidth: 480 }}>
            {message && <Alert tone="success">{message}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}

            <form onSubmit={handleSubmit} className="stack-md">
              <div className="vt-field">
                <label className="vt-label" htmlFor="reset-email">Personal or School Email</label>
                <div className="vp-code-input-wrap">
                  <Mail size={16} className="vp-code-input-icon" />
                  <input
                    id="reset-email"
                    type="email"
                    required
                    className="vp-code-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="row-between">
                <Link to="/login" className="row-center" style={{ gap: 6, fontSize: 13, fontWeight: 700, color: '#6d4120' }}>
                  <ArrowLeft size={14} />
                  <span>Back to Sign In</span>
                </Link>
                <button type="submit" className="vp-bronze-btn" disabled={loading}>
                  <span>{loading ? 'Sending…' : 'Send Reset Link'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
