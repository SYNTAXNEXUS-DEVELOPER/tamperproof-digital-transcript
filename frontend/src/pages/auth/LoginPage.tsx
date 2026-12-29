import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  FileSearch,
  GraduationCap,
  IdCard,
  KeyRound,
  Loader2,
  Lock,
  Settings,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DualArrow, LockSecurityIcon, MotionItem, MotionReveal, MotionStagger, ease, spring } from '../../motion';
import { USE_MOCK_API } from '../../api/client';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import { PORTAL_CONFIG } from '../../config/portal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import { getRoleHomePath } from '../../utils/format';
import '../public/verification-portal.css';
import '../../styles/portal-theme.css';

type LoginCategory = 'student' | 'staff' | 'admin';

export const LoginPage: React.FC = () => {
  const { login, verifyMfa } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const requestedCategory = searchParams.get('category');
  const initialCategory: LoginCategory =
    requestedCategory === 'staff' || requestedCategory === 'admin' ? requestedCategory : 'student';

  const [category, setCategory] = useState<LoginCategory>(initialCategory);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (mfaToken && !useRecoveryMode) {
      const timer = window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [mfaToken, useRecoveryMode]);

  const otpDigits = Array.from({ length: 6 }, (_, i) => mfaCode[i] || '');

  const handleOtpChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[idx] = '';
      setMfaCode(next.join(''));
      return;
    }
    if (cleaned.length > 1) {
      const merged = cleaned.slice(0, 6);
      setMfaCode(merged);
      const focusIdx = Math.min(merged.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[idx] = cleaned;
    setMfaCode(next.join(''));
    if (idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      const next = [...otpDigits];
      next[idx - 1] = '';
      setMfaCode(next.join(''));
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setMfaCode(pasted);
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };
  const [error, setError] = useState<string | null>(null);
  const [activateOpen, setActivateOpen] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login(identifier, password, rememberMe, category);
      if (res.mfa_required && res.mfa_session_token) {
        setMfaToken(res.mfa_session_token);
        toast.info('Enter your 6-digit authenticator code to complete sign-in.', 'MFA Required');
      } else if (res.user) {
        toast.success(`Signed in as ${res.user.full_name}.`);
        navigate(getRoleHomePath(res.user.role), { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg);
      toast.error(msg, 'Sign In Failed');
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
        toast.success(`Signed in as ${res.user.full_name}.`);
        navigate(getRoleHomePath(res.user.role), { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid verification code.';
      setError(msg);
      toast.error(msg, 'MFA Verification Failed');
    } finally {
      setLoading(false);
    }
  };

  const placeholderText =
    category === 'student'
      ? 'e.g., MAT/2021/0412, personal email, or school email'
      : category === 'staff'
        ? 'e.g., REG/2019/0284, personal email, or school email'
        : 'e.g., ADM/2018/0001, personal email, or school email';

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
            className="vpp-card vpp-login-card"
            aria-label="University Transcript Portal Sign In"
          >
            <AnimatePresence>
              {loading && (
                <motion.div
                  className="mx-login-beam"
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: [0.15, 1, 0.15], opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            {/* Orbital Monogram & Card Title */}
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div className="mx-login-emblem">
                <motion.svg
                  className="mx-login-ring"
                  viewBox="0 0 72 72"
                  fill="none"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                  aria-hidden="true"
                >
                  <circle
                    cx="36"
                    cy="36"
                    r="33"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeDasharray="10 8"
                  />
                </motion.svg>
                <motion.svg
                  className="mx-login-ring"
                  viewBox="0 0 72 72"
                  fill="none"
                  style={{ color: 'rgba(215, 177, 124, 0.65)' }}
                  animate={{ rotate: -360 }}
                  transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
                  aria-hidden="true"
                >
                  <circle
                    cx="36"
                    cy="36"
                    r="26"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="24 44"
                    strokeLinecap="round"
                  />
                </motion.svg>
                <div className="mx-login-monogram">DT</div>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.h2
                  key={mfaToken ? 'mfa-title' : 'login-title'}
                  initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                  transition={{ duration: 0.25, ease: ease.out }}
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 23,
                    fontWeight: 700,
                    color: '#2c1a0e',
                  }}
                >
                  {mfaToken ? 'Multi-Factor Verification' : 'University Transcript Portal'}
                </motion.h2>
              </AnimatePresence>
            </div>

            {!mfaToken && (
              <div className="vpp-tab-bar" role="tablist" aria-label="Account category">
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'student'}
                  className={`vpp-tab-btn mx-seg-btn ${category === 'student' ? 'vpp-tab-btn-active' : ''}`}
                  onClick={() => setCategory('student')}
                >
                  {category === 'student' && (
                    <motion.span layoutId="login-cat-pill" className="mx-seg-pill" transition={spring.snappy} />
                  )}
                  <GraduationCap size={14} />
                  <span className="vpp-label-desktop">Student</span>
                  <span className="vpp-label-mobile">Student</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'staff'}
                  className={`vpp-tab-btn mx-seg-btn ${category === 'staff' ? 'vpp-tab-btn-active' : ''}`}
                  onClick={() => setCategory('staff')}
                >
                  {category === 'staff' && (
                    <motion.span layoutId="login-cat-pill" className="mx-seg-pill" transition={spring.snappy} />
                  )}
                  <KeyRound size={14} />
                  <span className="vpp-label-desktop">Staff &amp; Approver</span>
                  <span className="vpp-label-mobile">Staff</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'admin'}
                  className={`vpp-tab-btn mx-seg-btn ${category === 'admin' ? 'vpp-tab-btn-active' : ''}`}
                  onClick={() => setCategory('admin')}
                >
                  {category === 'admin' && (
                    <motion.span layoutId="login-cat-pill" className="mx-seg-pill" transition={spring.snappy} />
                  )}
                  <Settings size={14} />
                  <span className="vpp-label-desktop">Administrator</span>
                  <span className="vpp-label-mobile">Admin</span>
                </button>
              </div>
            )}

            {error && <Alert tone="error">{error}</Alert>}

            <AnimatePresence mode="wait" initial={false}>
              {!mfaToken ? (
                <motion.form
                  key="credentials-form"
                  onSubmit={handleLogin}
                  className="stack-md"
                  initial={{ opacity: 0, x: -16, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: -16, filter: 'blur(4px)' }}
                  transition={{ duration: 0.32, ease: ease.out }}
                >
                  <div className="vt-field">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.label
                        key={category}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: ease.out }}
                        className="vt-label"
                        htmlFor="login-identifier"
                        style={{ color: '#2c1a0e' }}
                      >
                        {category === 'student'
                          ? 'Matriculation Number or Username'
                          : 'Staff ID, Personal Email, or School Email'}
                      </motion.label>
                    </AnimatePresence>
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
                        type={showPassword ? 'text' : 'password'}
                        required
                        className="vp-code-input"
                        style={{ paddingRight: 154 }}
                        placeholder="••••••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="mx-login-eye-btn"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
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
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#6b5d52', fontWeight: 600 }}>
                      <motion.span
                        className="mx-login-status-dot"
                        animate={{ opacity: [0.65, 1, 0.65] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                        aria-hidden="true"
                      />
                      <span>Secure TLS Connection</span>
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="vp-bronze-btn"
                    style={{ width: '100%', borderRadius: 10, padding: '13px 20px' }}
                    disabled={loading}
                  >
                    <span className="mx-btn-stack">
                      <AnimatePresence mode="wait" initial={false}>
                        {loading ? (
                          <motion.span
                            key="signing-in"
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.16, ease: ease.out }}
                          >
                            <Loader2 size={15} className="mx-spinner" aria-hidden="true" />
                            <span>Authenticating…</span>
                          </motion.span>
                        ) : (
                          <motion.span
                            key="sign-in"
                            initial={{ opacity: 0, y: -5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 5 }}
                            transition={{ duration: 0.16, ease: ease.out }}
                          >
                            <span>Sign In to Portal</span>
                            <DualArrow size={15} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="mfa-form"
                  onSubmit={handleMfaSubmit}
                  className="stack-md"
                  initial={{ opacity: 0, x: 20, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: 20, filter: 'blur(4px)' }}
                  transition={{ duration: 0.34, ease: ease.out }}
                >
                  <p className="body-sm" style={{ textAlign: 'center', color: '#4b3f36' }}>
                    {useRecoveryMode
                      ? 'Enter one of your 9-character backup recovery codes (XXXX-XXXX) to sign in.'
                      : 'Enter the 6-digit verification code from your authenticator app.'}
                  </p>

                  <AnimatePresence mode="wait" initial={false}>
                    {!useRecoveryMode ? (
                      <motion.div
                        key="otp-boxes"
                        className="mx-otp-grid"
                        role="group"
                        aria-label="6-digit authentication code"
                        initial={{ opacity: 0, y: 8 }}
                        animate={error ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] } : { opacity: 1, y: 0, x: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.28, ease: ease.out }}
                      >
                        {otpDigits.map((digit, idx) => (
                          <motion.div
                            key={idx}
                            className="mx-otp-cell"
                            initial={{ opacity: 0, scale: 0.85, y: 10 }}
                            animate={{ opacity: 1, scale: digit ? [1, 1.08, 1] : 1, y: 0 }}
                            transition={{
                              delay: idx * 0.04,
                              duration: 0.25,
                              ease: ease.out,
                            }}
                          >
                            <input
                              ref={(el) => {
                                otpRefs.current[idx] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                              maxLength={6}
                              aria-label={`Verification digit ${idx + 1}`}
                              className={`mx-otp-input ${digit ? 'mx-otp-input-filled' : ''}`}
                              value={digit}
                              onChange={(e) => handleOtpChange(idx, e.target.value)}
                              onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                              onPaste={handleOtpPaste}
                            />
                          </motion.div>
                        ))}
                      </motion.div>
                    ) : (
                      <motion.div
                        key="recovery-box"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.24, ease: ease.out }}
                      >
                        <InputField
                          label="Backup Recovery Code"
                          mono
                          required
                          maxLength={16}
                          placeholder="XXXX-XXXX"
                          value={mfaCode}
                          onChange={(e) => setMfaCode(e.target.value)}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setUseRecoveryMode((prev) => !prev);
                        setMfaCode('');
                        setError(null);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#7c4a24',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      {useRecoveryMode ? 'Use 6-digit authenticator code instead' : 'Use a backup recovery code instead'}
                    </button>
                  </div>

                  <div className="row-between">
                    <button
                      type="button"
                      className="pt-btn-cream"
                      onClick={() => {
                        setMfaToken(null);
                        setMfaCode('');
                        setUseRecoveryMode(false);
                        setError(null);
                      }}
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="pt-btn-bronze"
                      disabled={loading || (!useRecoveryMode && mfaCode.length < 6) || (useRecoveryMode && !mfaCode.trim())}
                    >
                      {loading ? (
                        <Loader2 size={14} className="mx-spinner" aria-hidden="true" />
                      ) : (
                        <KeyRound size={14} />
                      )}
                      <span>{loading ? 'Verifying…' : 'Verify & Continue'}</span>
                    </button>
                  </div>
                  <p className="body-sm" style={{ textAlign: 'center', color: '#746253', fontSize: 11.5, marginTop: 4 }}>
                    Lost access to your authenticator app? Use a backup recovery code above, or contact your Super Administrator to reset your MFA setup.
                  </p>
                </motion.form>
              )}
            </AnimatePresence>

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
                  Isolated Mock Preview (local development only) - Quick Fill:
                </div>
                <div className="row-center" style={{ gap: 5 }}>
                  {[
                    { label: 'Student', id: 'MAT/2021/0412', cat: 'student' as LoginCategory },
                    { label: 'Registry', id: 'REG/2019/0284', cat: 'staff' as LoginCategory },
                    { label: 'HOD / Approver', id: 'DEAN/ENG/2016/0041', cat: 'staff' as LoginCategory },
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
            <MotionReveal direction="up">
              <h2 className="vpp-how-title" style={{ fontSize: 24, marginBottom: 20 }}>
                Secure Academic Access
              </h2>
            </MotionReveal>
            <MotionStagger className="vpp-how-grid" gap={0.08}>
              <MotionItem className="vpp-how-card" style={{ flexDirection: 'row', textAlign: 'left', padding: '18px 20px' }}>
                <div className="vpp-how-icon" style={{ width: 44, height: 44 }}>
                  <Lock size={20} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title" style={{ fontSize: 14.5 }}>Encrypted Session</h3>
                  <p className="vpp-how-card-desc" style={{ fontSize: 12 }}>
                    All data transfers and sessions are secured with enterprise TLS 1.3 encryption.
                  </p>
                </div>
              </MotionItem>

              <MotionItem className="vpp-how-card" style={{ flexDirection: 'row', textAlign: 'left', padding: '18px 20px' }}>
                <div className="vpp-how-icon" style={{ width: 44, height: 44 }}>
                  <Users size={20} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title" style={{ fontSize: 14.5 }}>Role-Based Access</h3>
                  <p className="vpp-how-card-desc" style={{ fontSize: 12 }}>
                    Strict verification for students, registry officers, approvers, and auditors.
                  </p>
                </div>
              </MotionItem>

              <MotionItem className="vpp-how-card" style={{ flexDirection: 'row', textAlign: 'left', padding: '18px 20px' }}>
                <div className="vpp-how-icon" style={{ width: 44, height: 44 }}>
                  <FileSearch size={20} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title" style={{ fontSize: 14.5 }}>Audited Access</h3>
                  <p className="vpp-how-card-desc" style={{ fontSize: 12 }}>
                    Every authentication and access event is recorded in the tamper-evident audit trail.
                  </p>
                </div>
              </MotionItem>
            </MotionStagger>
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
            Student accounts are provisioned by the Registry. Sign in with your matriculation number, personal email, or school email.
          </p>
          <Alert tone="info">
            To activate a first-time account or recover access, use <Link to="/forgot-password">Forgot Password</Link> with your personal or school email, or contact <strong>{PORTAL_CONFIG.registryEmail}</strong>.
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
