import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../../api/services';
import { Alert, Button, Card, InputField } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';

export const ForgotPasswordPage: React.FC = () => {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicPortalLayout>
      <div style={{ maxWidth: 'var(--max-auth-width)', margin: '24px auto' }}>
        <Card
          title="Forgot Password"
          subtitle="Enter your institutional email address to receive password reset instructions."
        >
          <div className="stack-md">
            {message && <Alert tone="success">{message}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}
            <form onSubmit={handleSubmit} className="stack-md">
              <InputField
                label="Institutional Email"
                type="email"
                required
                placeholder="name@university.edu.ng"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <div className="row-between">
                <Link to="/login" style={{ fontSize: 13, fontWeight: 600 }}>
                  ← Back to Sign In
                </Link>
                <Button type="submit" variant="primary" loading={loading}>
                  Send Reset Link
                </Button>
              </div>
            </form>
          </div>
        </Card>
      </div>
    </PublicPortalLayout>
  );
};
