import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  FileSearch,
  GraduationCap,
  IdCard,
  KeyRound,
  Lock,
  Settings,
  Users,
} from 'lucide-react';
import { LockSecurityIcon } from '../../motion';
import { USE_MOCK_API } from '../../api/client';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import { PORTAL_CONFIG } from '../../config/portal';
import { useAuth } from '../../context/AuthContext';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import { getRoleHomePath } from '../../utils/format';
import '../public/verification-portal.css';
import '../../styles/portal-theme.css';

type LoginCategory = 'student' | 'staff' | 'admin';

export const LoginPage: React.FC = () => {
  const { login, verifyMfa } = useAuth();
  const navigate = useNavigate();

  const [category, setCategory] = useState<LoginCategory>('student');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activateOpen, setActivateOpen] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(identifier, password, rememberMe);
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

  const placeholderText =
    category === 'student'
      ? 'e.g., MAT/2021/0412 or student email'
      : category === 'staff'
        ? 'e.g., REG/2019/0284 or staff email'
        : 'e.g., ADM/2018/0001 or admin email';

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />

        <div className="vpp-container" style={{ maxWidth: 960 }}>
          <header className="vpp-header">
            <span className="vpp-portal-pill">
              <LockSecurityIcon size={13} />
              <span>Secure Institutional Portal</span>
            </span>
            <h1 className="vpp-title">Sign In to Your Account</h1>
            <p className="vpp-subtitle">
              Access your university digital transcript account, submit requests, or review academic records.
            </p>
          </header>

          <section
            className="vpp-card"
            style={{ maxWidth: 500, padding: '30px 30px 24px' }}
            aria-label="University Transcript Portal Sign In"
          >
            {/* Monogram & Card Title */}
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 40,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: '#6d4120',
                  letterSpacing: -1,
                }}
              >
                DT
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 23,
                  fontWeight: 700,
                  color: '#2c1a0e',
                }}
              >
                {mfaToken ? 'Multi-Factor Verification' : 'University Transcript Portal'}
              </h2>
            </div>

            {!mfaToken && (
              <div className="vpp-tab-bar" role="tablist" aria-label="Account category">
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'student'}
                  className={`vpp-tab-btn ${category === 'student' ? 'vpp-tab-btn-active' : ''}`}
                  onClick={() => setCategory('student')}
                >
                  <GraduationCap size={14} />
                  <span>Student / Graduate</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'staff'}
                  className={`vpp-tab-btn ${category === 'staff' ? 'vpp-tab-btn-active' : ''}`}
                  onClick={() => setCategory('staff')}
                >
                  <KeyRound size={14} />
                  <span>Staff &amp; Approver</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'admin'}
                  className={`vpp-tab-btn ${category === 'admin' ? 'vpp-tab-btn-active' : ''}`}
                  onClick={() => setCategory('admin')}
                >
                  <Settings size={14} />
                  <span>Administrator</span>
                </button>
              </div>
            )}

            {error && <Alert tone="error">{error}</Alert>}

            {!mfaToken ? (
              <form onSubmit={handleLogin} className="stack-md">
                <div className="vt-field">
                  <label className="vt-label" htmlFor="login-identifier" style={{ color: '#2c1a0e' }}>
                    {category === 'student'
                      ? 'Matriculation Number or Username'
                      : 'Staff ID or Institutional Email'}
                  </label>
                  <div className="vp-code-input-wrap">
                    <IdCard size={17} className="vp-code-input-icon" />
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      className="vp-code-input"
                      placeholder={placeholderText}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                    />
                  </div>
                </div>

                <div className="vt-field">
                  <label className="vt-label" htmlFor="login-password" style={{ color: '#2c1a0e' }}>
                    Password
                  </label>
                  <div className="vp-code-input-wrap">
                    <Lock size={16} className="vp-code-input-icon" />
                    <input
                      id="login-password"
                      type="password"
                      required
                      className="vp-code-input"
                      style={{ paddingRight: 122 }}
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <Link
                      to="/forgot-password"
                      style={{
                        position: 'absolute',
                        right: 14,
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#7c4a24',
                      }}
                    >
                      Forgot Password?
                    </Link>
                  </div>
                </div>

                <div className="row-between" style={{ fontSize: 12, color: '#4b3f36' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    <span>Keep me signed in on this device</span>
                  </label>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#6b5d52', fontWeight: 600 }}>
                    <Lock size={12} />
                    <span>Secure TLS Connection</span>
                  </span>
                </div>

                <button
                  type="submit"
                  className="vp-bronze-btn"
                  style={{ width: '100%', borderRadius: 10, padding: '13px 20px' }}
                  disabled={loading}
                >
                  <span>{loading ? 'Signing In…' : 'Sign In to Portal'}</span>
                  <ArrowRight size={15} />
                </button>
              </form>
            ) : (
              <form onSubmit={handleMfaSubmit} className="stack-md">
                <p className="body-sm" style={{ textAlign: 'center', color: '#4b3f36' }}>
                  Enter the 6-digit verification code from your authenticator app to complete privileged sign-in.
                </p>
                <InputField
                  label="6-Digit Authentication Code"
                  mono
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                />
                <div className="row-between">
                  <button
                    type="button"
                    className="pt-btn-cream"
                    onClick={() => {
                      setMfaToken(null);
                      setMfaCode('');
                      setError(null);
                    }}
                  >
                    Back
                  </button>
                  <button type="submit" className="pt-btn-bronze" disabled={loading}>
                    <KeyRound size={14} />
                    <span>{loading ? 'Verifying…' : 'Verify & Continue'}</span>
                  </button>
                </div>
              </form>
            )}

            {!mfaToken && (
              <div style={{ textAlign: 'center', fontSize: 12.5, color: '#4b3f36' }}>
                First time accessing your transcripts?{' '}
                <button
                  type="button"
                  onClick={() => setActivateOpen(true)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#7c4a24',
                    fontWeight: 700,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                  }}
                >
                  Create / Activate Account
                </button>
              </div>
            )}

            {USE_MOCK_API && !mfaToken && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor: '#f7efe3',
                  border: '1px solid #e3d1ba',
                  fontSize: 11.5,
                }}
              >
                <div style={{ fontWeight: 700, color: '#5c3a21', marginBottom: 6 }}>
                  Isolated Mock Preview — Quick Fill (staff MFA: any 6 digits):
                </div>
                <div className="row-center" style={{ gap: 5 }}>
                  {[
                    { label: 'Student', id: 'MAT/2021/0412', cat: 'student' as LoginCategory },
                    { label: 'Registry', id: 'REG/2019/0284', cat: 'staff' as LoginCategory },
                    { label: 'Dean / HOD', id: 'DEAN/ENG/2016/0041', cat: 'staff' as LoginCategory },
                    { label: 'Exam Officer', id: 'EXM/2017/0110', cat: 'staff' as LoginCategory },
                    { label: 'Auditor', id: 'AUD/2020/0114', cat: 'staff' as LoginCategory },
                    { label: 'Super Admin', id: 'ADM/2018/0001', cat: 'admin' as LoginCategory },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="pt-btn-cream pt-btn-sm"
                      onClick={() => {
                        setCategory(preset.cat);
                        setIdentifier(preset.id);
                        setPassword('demo-pass');
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              style={{
                borderTop: '1px solid #eadfce',
                paddingTop: 12,
                textAlign: 'center',
                fontSize: 11.5,
                lineHeight: '17px',
                color: '#6b5d52',
              }}
            >
              Notice: Multi-Factor Authentication (MFA) is required for staff and administrative accounts.
              <br />
              Need assistance? Contact Registry Services at{' '}
              <a href={`mailto:${PORTAL_CONFIG.registryEmail}`} style={{ color: '#6d4120', fontWeight: 700 }}>
                {PORTAL_CONFIG.registryEmail}
              </a>
            </div>
          </section>

          {/* Secure Academic Access Strip */}
          <section style={{ marginTop: 44 }}>
            <h2 className="vpp-how-title" style={{ fontSize: 24, marginBottom: 20 }}>
              Secure Academic Access
            </h2>
            <div className="vpp-how-grid">
              <div className="vpp-how-card" style={{ flexDirection: 'row', textAlign: 'left', padding: '18px 20px' }}>
                <div className="vpp-how-icon" style={{ width: 44, height: 44 }}>
                  <Lock size={20} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title" style={{ fontSize: 14.5 }}>Encrypted Session</h3>
                  <p className="vpp-how-card-desc" style={{ fontSize: 12 }}>
                    All data transfers and sessions are secured with enterprise TLS 1.3 encryption.
                  </p>
                </div>
              </div>

              <div className="vpp-how-card" style={{ flexDirection: 'row', textAlign: 'left', padding: '18px 20px' }}>
                <div className="vpp-how-icon" style={{ width: 44, height: 44 }}>
                  <Users size={20} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title" style={{ fontSize: 14.5 }}>Role-Based Access</h3>
                  <p className="vpp-how-card-desc" style={{ fontSize: 12 }}>
                    Strict verification for students, registry officers, approvers, and auditors.
                  </p>
                </div>
              </div>

              <div className="vpp-how-card" style={{ flexDirection: 'row', textAlign: 'left', padding: '18px 20px' }}>
                <div className="vpp-how-icon" style={{ width: 44, height: 44 }}>
                  <FileSearch size={20} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title" style={{ fontSize: 14.5 }}>Audited Access</h3>
                  <p className="vpp-how-card-desc" style={{ fontSize: 12 }}>
                    Every authentication and access event is recorded in the tamper-evident audit trail.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={activateOpen}
        onClose={() => setActivateOpen(false)}
        title="Account Activation"
      >
        <div className="stack-md">
          <p className="body-sm">
            Student and graduate accounts are provisioned directly from verified Academic Registry records using your Matriculation Number and institutional email address.
          </p>
          <Alert tone="info">
            To activate a first-time account or recover access, use <Link to="/forgot-password">Forgot Password</Link> with your university email or contact <strong>{PORTAL_CONFIG.registryEmail}</strong>.
          </Alert>
          <div style={{ textAlign: 'right' }}>
            <Button variant="primary" onClick={() => setActivateOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </PublicPortalLayout>
  );
};
