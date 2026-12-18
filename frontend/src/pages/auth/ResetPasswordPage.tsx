import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { KeyAnchorIcon } from '../../motion';
import { authService } from '../../api/services';
import { Alert } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import '../public/verification-portal.css';

export const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get('uid') || '';
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.confirmPasswordReset(uid, token, password);
      setMessage(res.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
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
              <KeyAnchorIcon size={13} />
              <span>Credential Security</span>
            </span>
            <h1 className="vpp-title">Choose a New Password</h1>
            <p className="vpp-subtitle">
              Set a strong new password for your institutional VeriTranscript account.
            </p>
          </header>

          <section className="vpp-card" style={{ maxWidth: 480 }}>
            {message && <Alert tone="success">{message}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}

            <form onSubmit={handleSubmit} className="stack-md">
              <div className="vt-field">
                <label className="vt-label" htmlFor="new-pwd">New Password</label>
                <div className="vp-code-input-wrap">
                  <Lock size={16} className="vp-code-input-icon" />
                  <input
                    id="new-pwd"
                    type="password"
                    required
                    className="vp-code-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>
              <div className="vt-field">
                <label className="vt-label" htmlFor="confirm-pwd">Confirm New Password</label>
                <div className="vp-code-input-wrap">
                  <Lock size={16} className="vp-code-input-icon" />
                  <input
                    id="confirm-pwd"
                    type="password"
                    required
                    className="vp-code-input"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
              </div>
              <div className="row-between">
                <Link to="/login" className="row-center" style={{ gap: 6, fontSize: 13, fontWeight: 700, color: '#6d4120' }}>
                  <ArrowLeft size={14} />
                  <span>Back to Sign In</span>
                </Link>
                <button type="submit" className="vp-bronze-btn" disabled={loading}>
                  <span>{loading ? 'Updating…' : 'Reset Password'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
