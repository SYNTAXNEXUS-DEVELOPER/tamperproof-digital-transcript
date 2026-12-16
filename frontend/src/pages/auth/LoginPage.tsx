import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Lock } from 'lucide-react';
import { USE_MOCK_API } from '../../api/client';
import { Alert, Button, Card, InputField } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import { getRoleHomePath } from '../../utils/format';

export const LoginPage: React.FC = () => {
  const { login, verifyMfa } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(email, password);
      if (res.mfa_required && res.mfa_session_token) {
        setMfaToken(res.mfa_session_token);
      } else if (res.user) {
        navigate(getRoleHomePath(res.user.role), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await verifyMfa(mfaToken, mfaCode);
      if (res.user) {
        navigate(getRoleHomePath(res.user.role), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicPortalLayout>
      <div style={{ maxWidth: 'var(--max-auth-width)', margin: '24px auto' }}>
        <Card
          title={mfaToken ? 'Multi-Factor Verification' : 'Institutional Sign In'}
          subtitle={
            mfaToken
              ? 'Enter the 6-digit code from your authenticator app to complete sign-in.'
              : 'Access your university transcript and registry workspace.'
          }
        >
          <div className="stack-md">
            {error && <Alert tone="error">{error}</Alert>}

            {!mfaToken ? (
              <form onSubmit={handleLogin} className="stack-md">
                <InputField
                  label="Institutional Email"
                  type="email"
                  required
                  placeholder="name@university.edu.ng"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <InputField
                  label="Password"
                  type="password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <div className="row-between">
                  <Link to="/forgot-password" style={{ fontSize: 13, fontWeight: 600 }}>
                    Forgot password?
                  </Link>
                  <Button type="submit" variant="primary" loading={loading}>
                    <Lock size={15} />
                    Sign In
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleMfaSubmit} className="stack-md">
                <InputField
                  label="6-Digit MFA Code"
                  mono
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  hint="Privileged accounts require multi-factor authentication."
                />
                <div className="row-between">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setMfaToken(null);
                      setMfaCode('');
                      setError(null);
                    }}
                  >
                    Back to Sign In
                  </Button>
                  <Button type="submit" variant="secondary" loading={loading}>
                    <KeyRound size={15} />
                    Verify Code
                  </Button>
                </div>
              </form>
            )}

            {USE_MOCK_API && !mfaToken && (
              <Alert tone="warning" title="Isolated Mock Mode Active">
                <div className="stack-sm" style={{ marginTop: 4 }}>
                  <span>Quick-fill synthetic accounts (any password, 6-digit MFA for staff):</span>
                  <div className="row-center" style={{ gap: 6 }}>
                    {[
                      { label: 'Student', email: 't.balogun@student.university.edu.ng' },
                      { label: 'Registry', email: 'registry@university.edu.ng' },
                      { label: 'Exam Officer', email: 'exams@university.edu.ng' },
                      { label: 'HOD', email: 'hod.csc@university.edu.ng' },
                      { label: 'Super Admin', email: 'admin@university.edu.ng' },
                      { label: 'Auditor', email: 'auditor@university.edu.ng' },
                    ].map((preset) => (
                      <Button
                        key={preset.label}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEmail(preset.email);
                          setPassword('demo-pass');
                        }}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </Alert>
            )}
          </div>
        </Card>
      </div>
    </PublicPortalLayout>
  );
};
