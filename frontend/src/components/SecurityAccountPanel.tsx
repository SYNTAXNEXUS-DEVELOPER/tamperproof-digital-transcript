import React, { useEffect, useState } from 'react';
import { KeyRound, MailCheck, ShieldCheck, ShieldOff } from 'lucide-react';
import { authService } from '../api/services';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { PasswordChangeRequestItem } from '../types';
import { formatTimestamp } from '../utils/format';
import { TranscriptQRCode } from './TranscriptQRCode';
import { Alert, Button, InputField } from './ui';

export const SecurityAccountPanel: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const [mfaStatus, setMfaStatus] = useState<{ mfa_enabled: boolean; recovery_codes_remaining: number } | null>(null);
  const [setupUri, setSetupUri] = useState<string | null>(null);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disablePw, setDisablePw] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [busy, setBusy] = useState(false);

  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwdReason, setPwdReason] = useState('');
  const [pwdRequests, setPwdRequests] = useState<PasswordChangeRequestItem[]>([]);

  useEffect(() => {
    authService.getMfaStatus().then(setMfaStatus).catch(() => {});
    authService.listPasswordChangeRequests().then(setPwdRequests).catch(() => {});
  }, []);

  const handleStartMfa = async () => {
    setBusy(true);
    try {
      const res = await authService.setupMfa();
      setSetupUri(res.otpauth_uri);
      setSetupSecret(res.mfa_secret);
      setRecoveryCodes(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to initialize 2FA setup.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authService.confirmMfa(totpCode);
      setRecoveryCodes(res.recovery_codes);
      setSetupUri(null);
      setSetupSecret(null);
      setTotpCode('');
      setMfaStatus({ mfa_enabled: true, recovery_codes_remaining: res.recovery_codes.length });
      await refreshUser();
      toast.success('Two-factor authentication enabled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid authenticator code.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await authService.disableMfa(disablePw, disableCode);
      setMfaStatus({ mfa_enabled: false, recovery_codes_remaining: 0 });
      setDisablePw('');
      setDisableCode('');
      await refreshUser();
      toast.success('Two-factor authentication disabled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to disable 2FA.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendEmailVerification = async () => {
    setBusy(true);
    try {
      const res = await authService.sendEmailVerification();
      toast.success(res.detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await authService.changePassword(newPw, currPw);
      setCurrPw('');
      setNewPw('');
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPwdRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await authService.submitPasswordChangeRequest(pwdReason);
      setPwdRequests((prev) => [created, ...prev]);
      setPwdReason('');
      toast.success('Password change request submitted for Super Admin review.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      {/* Institutional Email Verification */}
      <div className="pt-panel stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="row-center">
            <MailCheck size={18} color="#7c4a24" />
            <div>
              <h3 className="headline-sm" style={{ margin: 0 }}>Institutional Email Verification</h3>
              <div className="body-sm">{user?.email}</div>
            </div>
          </div>
          {user?.email_verified ? (
            <span className="pt-chip pt-chip-green">Verified Institutional Email</span>
          ) : (
            <Button type="button" variant="primary" size="sm" onClick={handleSendEmailVerification} loading={busy}>
              Send Verification Link
            </Button>
          )}
        </div>
      </div>

      {/* Two-Factor Authentication */}
      <div className="pt-panel stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="row-center">
            <ShieldCheck size={18} color="#7c4a24" />
            <div>
              <h3 className="headline-sm" style={{ margin: 0 }}>Two-Factor Authentication (TOTP)</h3>
              <div className="body-sm">
                Status:{' '}
                <strong>{mfaStatus?.mfa_enabled ? 'Enabled' : 'Disabled'}</strong>
                {mfaStatus?.mfa_enabled && ` • ${mfaStatus.recovery_codes_remaining} recovery code(s) remaining`}
              </div>
            </div>
          </div>
          {!mfaStatus?.mfa_enabled && !setupUri && (
            <Button type="button" variant="primary" size="sm" onClick={handleStartMfa} loading={busy}>
              Set Up 2FA
            </Button>
          )}
        </div>

        {setupUri && (
          <form onSubmit={handleConfirmMfa} className="stack-md" style={{ borderTop: '1px solid #eadfce', paddingTop: 14 }}>
            <Alert tone="info">
              Scan this QR code in Google Authenticator, Authy, or Microsoft Authenticator, then enter the 6-digit code below.
            </Alert>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
              <TranscriptQRCode value={setupUri} size={156} label="2FA Authenticator QR Code" />
              <div className="stack-sm" style={{ flex: '1 1 220px' }}>
                <div className="body-sm">Manual Setup Key:</div>
                <code className="mono-sm" style={{ padding: '6px 10px', background: '#f7efe3', borderRadius: 6 }}>
                  {setupSecret}
                </code>
                <InputField
                  label="6-Digit Verification Code"
                  required
                  mono
                  maxLength={6}
                  placeholder="Enter 6-digit code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
                <div className="row-center" style={{ gap: 8 }}>
                  <Button type="submit" variant="primary" size="sm" loading={busy}>
                    Confirm &amp; Enable 2FA
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setSetupUri(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </form>
        )}

        {recoveryCodes && (
          <Alert tone="warning" title="Save Your Single-Use Recovery Codes">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 6, marginTop: 8 }}>
              {recoveryCodes.map((c) => (
                <code key={c} className="mono-sm" style={{ background: '#fff', padding: '4px 6px', borderRadius: 4 }}>
                  {c}
                </code>
              ))}
            </div>
          </Alert>
        )}

        {mfaStatus?.mfa_enabled && user?.role !== 'STUDENT' && (
          <Alert tone="info">Two-factor authentication is required for staff and administrator accounts and cannot be disabled.</Alert>
        )}
        {mfaStatus?.mfa_enabled && user?.role === 'STUDENT' && (
          <form onSubmit={handleDisableMfa} className="stack-sm" style={{ borderTop: '1px solid #eadfce', paddingTop: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Disable or Reconfigure 2FA</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <InputField
                label="Current Password"
                type="password"
                required
                value={disablePw}
                onChange={(e) => setDisablePw(e.target.value)}
              />
              <InputField
                label="6-Digit TOTP or Recovery Code"
                required
                mono
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
              />
            </div>
            <div>
              <Button type="submit" variant="outline" size="sm" loading={busy}>
                <ShieldOff size={14} /> Disable 2FA
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Password Management */}
      <div className="pt-panel stack-md">
        <div className="row-center">
          <KeyRound size={18} color="#7c4a24" />
          <h3 className="headline-sm" style={{ margin: 0 }}>Password Management</h3>
        </div>
        <form onSubmit={handleChangePassword} className="stack-sm">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <InputField
              label="Current Password"
              type="password"
              required
              value={currPw}
              onChange={(e) => setCurrPw(e.target.value)}
            />
            <InputField
              label="New Password"
              type="password"
              required
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div>
            <Button type="submit" variant="primary" size="sm" loading={busy}>
              Update Password
            </Button>
          </div>
        </form>

        {user?.role === 'STUDENT' && (
          <div style={{ borderTop: '1px solid #eadfce', paddingTop: 14 }} className="stack-md">
            <h4 className="headline-sm" style={{ fontSize: 14, margin: 0 }}>
              Submit Administrator-Reviewed Password Change Request
            </h4>
            <form onSubmit={handleSubmitPwdRequest} className="stack-sm">
              <div className="vt-field">
                <label className="vt-label" htmlFor="pwd-req-reason">
                  Reason for Password Change <span style={{ color: '#b91c1c' }}>*</span>
                </label>
                <textarea
                  id="pwd-req-reason"
                  required
                  minLength={10}
                  rows={2}
                  className="vt-textarea"
                  placeholder="Explain why you need a password change..."
                  value={pwdReason}
                  onChange={(e) => setPwdReason(e.target.value)}
                />
              </div>
              <div>
                <Button type="submit" variant="outline" size="sm" loading={busy}>
                  Submit Password Change Request
                </Button>
              </div>
            </form>

            {pwdRequests.length > 0 && (
              <div className="pt-table-wrap">
                <table className="pt-table">
                  <thead>
                    <tr>
                      <th>Submitted</th>
                      <th>Reason</th>
                      <th>Status</th>
                      <th>Review Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pwdRequests.map((r) => (
                      <tr key={r.id}>
                        <td>{formatTimestamp(r.created_at)}</td>
                        <td>{r.reason}</td>
                        <td><span className="pt-chip pt-chip-tan">{r.status}</span></td>
                        <td>{r.review_notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
