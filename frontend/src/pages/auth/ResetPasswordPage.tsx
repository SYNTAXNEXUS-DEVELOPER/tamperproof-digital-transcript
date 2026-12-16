import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authService } from '../../api/services';
import { Alert, Button, Card, InputField } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';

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
    <PublicPortalLayout>
      <div style={{ maxWidth: 'var(--max-auth-width)', margin: '24px auto' }}>
        <Card
          title="Reset Password"
          subtitle="Choose a strong new password for your VeriTranscript account."
        >
          <div className="stack-md">
            {message && <Alert tone="success">{message}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}
            <form onSubmit={handleSubmit} className="stack-md">
              <InputField
                label="New Password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <InputField
                label="Confirm New Password"
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <div className="row-between">
                <Link to="/login" style={{ fontSize: 13, fontWeight: 600 }}>
                  ← Back to Sign In
                </Link>
                <Button type="submit" variant="primary" loading={loading}>
                  Reset Password
                </Button>
              </div>
            </form>
          </div>
        </Card>
      </div>
    </PublicPortalLayout>
  );
};
