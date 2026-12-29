import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, CheckCheck, CheckCircle2, Clock, Globe, Lock, LogOut, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { authService, notificationService } from '../api/services';
import { PORTAL_CONFIG } from '../config/portal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Alert, Button, InputField, Modal } from '../components/ui';
import { TranscriptQRCode } from '../components/TranscriptQRCode';
import {
  HamburgerButton,
  LiquidScrollProgress,
  NavOverlay,
  NotificationBellIcon,
  popoverVariants,
  spring,
  staggerItem,
  type NavOverlayItem,
} from '../motion';
import type { NotificationItem } from '../types';
import { formatTimestamp } from '../utils/format';
import '../styles/portal-theme.css';
import '../layouts/layouts.css';

export interface PortalNavTab {
  id: string;
  label: string;
  href?: string;
}

interface PortalShellProps {
  portalSubtitle: string;
  roleTitle?: string;
  tabs: PortalNavTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  notificationCount?: number;
  notifications?: { title: string; body: string; tone?: 'green' | 'amber' }[];
  children: React.ReactNode;
}

export const PortalShell: React.FC<PortalShellProps> = ({
  portalSubtitle,
  roleTitle,
  tabs,
  activeTab,
  onTabChange,
  children,
}) => {
  const { user, logout, setUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifItems, setNotifItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifClusterRef = useRef<HTMLDivElement>(null);

  // First-login forced password change
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [mfaSetupUri, setMfaSetupUri] = useState<string | null>(null);
  const [mfaSetupSecret, setMfaSetupSecret] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaErr, setMfaErr] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await notificationService.list();
      setNotifItems(res.items || []);
      setUnreadCount(res.unread_count || 0);
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 30000);
    const onRefresh = () => {
      void loadNotifications();
    };
    window.addEventListener('vt:refresh-notifications', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('vt:refresh-notifications', onRefresh);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (notifClusterRef.current && !notifClusterRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [notifOpen]);

  const handleMarkRead = async (item: NotificationItem) => {
    if (!item.is_read) {
      try {
        await notificationService.markRead(item.id);
        setNotifItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    if (item.target_url && item.target_url.startsWith('/') && !item.target_url.startsWith('//')) {
      navigate(item.target_url);
    }
    window.dispatchEvent(new Event('vt:refresh-notifications'));
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead();
      setNotifItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleFirstLoginPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    if (newPw.length < 8) {
      setPwErr('Password must be at least 8 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr('Passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await authService.changePassword(newPw);
      setUser(res.user);
      setNewPw('');
      setConfirmPw('');
      toast.success('Your password has been updated.');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setPwBusy(false);
    }
  };

  const handleStartMfaEnrolment = async () => {
    setMfaBusy(true);
    setMfaErr(null);
    try {
      const res = await authService.setupMfa();
      setMfaSetupUri(res.otpauth_uri);
      setMfaSetupSecret(res.mfa_secret);
    } catch (err) {
      setMfaErr(err instanceof Error ? err.message : 'Unable to start authenticator setup.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfaEnrolment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaErr(null);
    try {
      const res = await authService.confirmMfa(mfaCode);
      setRecoveryCodes(res.recovery_codes);
      setMfaSetupUri(null);
      setMfaSetupSecret(null);
      setMfaCode('');
      const me = await authService.getCurrentUser();
      setUser(me);
      toast.success('Authenticator enabled.');
    } catch (err) {
      setMfaErr(err instanceof Error ? err.message : 'Invalid authenticator code.');
    } finally {
      setMfaBusy(false);
    }
  };

  const displayName = user?.full_name || 'Authorized User';
  const initials = displayName
    .split(' ')
    .filter((w) => !w.endsWith('.'))
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'VT';

  const overlayItems: NavOverlayItem[] = tabs.map((tab) => ({
    id: tab.id,
    label: tab.label,
    to: tab.href,
    active: !tab.href && activeTab === tab.id,
    onClick: tab.href ? undefined : () => onTabChange(tab.id),
  }));

  return (
    <div className="pt-shell">
      <LiquidScrollProgress />
      <div className="pt-backdrop" aria-hidden="true" />

      <div className="pt-header-wrap">
        <header className="pt-header">
          <div className="pt-header-inner">
            <button
              type="button"
              onClick={() => onTabChange(tabs[0]?.id || 'dashboard')}
              className="vt-landing-brand"
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
            >
              <div className="vt-landing-brand-text">
                <span className="vt-landing-brand-title">DIGITAL TRANSCRIPT SYSTEM</span>
                <span className="vt-landing-brand-sub-row">
                  <span className="vt-landing-brand-sub">{portalSubtitle}</span>
                </span>
              </div>
            </button>

            <nav className="pt-nav" aria-label={`${portalSubtitle} navigation`}>
              {tabs.map((tab) =>
                tab.href ? (
                  <Link key={tab.id} to={tab.href} className="pt-nav-item">
                    {tab.label}
                  </Link>
                ) : (
                  <button
                    key={tab.id}
                    type="button"
                    className={`pt-nav-item ${activeTab === tab.id ? 'pt-nav-item-active' : ''}`}
                    onClick={() => onTabChange(tab.id)}
                  >
                    {tab.label}
                    {activeTab === tab.id && (
                      <motion.span
                        layoutId={`portal-nav-ink-${portalSubtitle}`}
                        className="mx-nav-indicator"
                        transition={spring.liquid}
                      />
                    )}
                  </button>
                )
              )}
            </nav>

            <div className="pt-user-cluster" ref={notifClusterRef}>
              <div className="pt-profile-pill">
                <div className="pt-avatar">{initials}</div>
                <div className="pt-desktop-only">
                  <div className="pt-profile-name">{displayName}</div>
                  <div className="pt-profile-sub">
                    {roleTitle || user?.staff_id || user?.department || ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="pt-icon-btn"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  void loadNotifications();
                }}
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <NotificationBellIcon size={15} active={unreadCount > 0} />
                {unreadCount > 0 && (
                  <span className="pt-notif-dot">{unreadCount}</span>
                )}
              </button>

              <button
                type="button"
                className="pt-logout-btn pt-desktop-only"
                onClick={logout}
              >
                Log Out
              </button>

              <HamburgerButton
                open={mobileOpen}
                onToggle={() => setMobileOpen((prev) => !prev)}
                className="pt-hamburger"
                controlsId="portal-nav-overlay"
                ariaLabel="Toggle navigation"
              />

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    className="mx-popover"
                    role="dialog"
                    aria-label="Portal Notifications"
                    variants={popoverVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                  >
                    <div className="mx-popover-head">
                      <span className="mx-popover-title">Notifications ({unreadCount} unread)</span>
                      <div className="row-center" style={{ gap: 4 }}>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            className="vt-btn vt-btn-ghost vt-btn-sm"
                            onClick={handleMarkAllRead}
                            title="Mark all as read"
                          >
                            <CheckCheck size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="vt-btn vt-btn-ghost vt-btn-sm"
                          onClick={() => setNotifOpen(false)}
                          aria-label="Close notifications"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="mx-popover-body">
                      {notifItems.length === 0 ? (
                        <div className="mx-popover-empty">
                          <NotificationBellIcon size={20} />
                          <span>No notifications yet.</span>
                        </div>
                      ) : (
                        notifItems.map((n) => (
                          <motion.div
                            key={n.id}
                            className="mx-notif"
                            variants={staggerItem}
                            onClick={() => handleMarkRead(n)}
                            style={{
                              cursor: 'pointer',
                              opacity: n.is_read ? 0.72 : 1,
                              backgroundColor: n.is_read ? 'transparent' : 'rgba(139, 87, 42, 0.06)',
                              borderRadius: 8,
                            }}
                          >
                            <div
                              className={`mx-notif-icon ${
                                n.tone === 'warning' || n.tone === 'error'
                                  ? 'mx-notif-icon-amber'
                                  : 'mx-notif-icon-green'
                              }`}
                            >
                              {n.tone === 'warning' || n.tone === 'error' ? (
                                <Clock size={16} />
                              ) : (
                                <CheckCircle2 size={16} />
                              )}
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontWeight: n.is_read ? 600 : 700, fontSize: 12.5, color: '#23150b' }}>
                                {n.title}
                              </div>
                              <div className="body-sm" style={{ marginTop: 2 }}>
                                {n.message}
                              </div>
                              <div className="body-sm" style={{ fontSize: 10.5, color: '#8a7868', marginTop: 3 }}>
                                {formatTimestamp(n.created_at)}
                              </div>
                            </div>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
      </div>

      <NavOverlay
        id="portal-nav-overlay"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={portalSubtitle}
        items={overlayItems}
        footer={
          <>
            <span>{displayName}</span>
            <button
              type="button"
              className="mx-nav-footer-btn"
              onClick={() => {
                setMobileOpen(false);
                logout();
              }}
            >
              <LogOut size={13} />
              <span>Log Out</span>
            </button>
          </>
        }
      />

      <main className="pt-main">{children}</main>

      <Modal
        open={Boolean(user?.must_change_password)}
        onClose={() => {}}
        title="Set Your New Institutional Password"
      >
        <form onSubmit={handleFirstLoginPasswordChange} className="stack-md">
          <Alert tone="info">
            For your security, you must set a new personal password before continuing.
          </Alert>
          {pwErr && <Alert tone="error">{pwErr}</Alert>}
          <InputField
            label="New Password"
            type="password"
            required
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="Minimum 8 characters"
          />
          <InputField
            label="Confirm New Password"
            type="password"
            required
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="Re-enter new password"
          />
          <Button type="submit" variant="primary" loading={pwBusy}>
            Update Password &amp; Continue
          </Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(recoveryCodes || (user?.mfa_enrolment_required && !user?.must_change_password))}
        onClose={() => {}}
        title="Set Up Authenticator"
      >
        <div className="stack-md">
          <Alert tone="info">
            Staff and administrator accounts must use an authenticator app. Set it up now to continue.
          </Alert>
          {mfaErr && <Alert tone="error">{mfaErr}</Alert>}
          {recoveryCodes ? (
            <>
              <Alert tone="warning" title="Save Your Single-Use Recovery Codes">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 6, marginTop: 8 }}>
                  {recoveryCodes.map((c) => (
                    <code key={c} className="mono-sm" style={{ background: '#fff', padding: '4px 6px', borderRadius: 4 }}>{c}</code>
                  ))}
                </div>
              </Alert>
              <Button type="button" variant="primary" onClick={() => setRecoveryCodes(null)}>
                I Have Saved Them, Continue
              </Button>
            </>
          ) : !mfaSetupUri ? (
            <Button type="button" variant="primary" loading={mfaBusy} onClick={handleStartMfaEnrolment}>
              Start Authenticator Setup
            </Button>
          ) : (
            <form onSubmit={handleConfirmMfaEnrolment} className="stack-md">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
                <TranscriptQRCode value={mfaSetupUri} size={156} label="Authenticator QR Code" />
                <div className="stack-sm" style={{ flex: '1 1 220px' }}>
                  <div className="body-sm">Manual Setup Key:</div>
                  <code className="mono-sm" style={{ padding: '6px 10px', background: '#f7efe3', borderRadius: 6 }}>{mfaSetupSecret}</code>
                  <InputField label="6-Digit Verification Code" required mono maxLength={6} placeholder="Enter 6-digit code" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} />
                </div>
              </div>
              <Button type="submit" variant="primary" loading={mfaBusy}>Confirm and Enable Authenticator</Button>
            </form>
          )}
        </div>
      </Modal>

      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: '#f8ebd8' }}>
                Digital Transcript System
              </div>
              <div style={{ fontSize: 11, color: 'rgba(248, 235, 216, 0.65)', display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span>Official Academic Verification</span>
              </div>
            </div>
          </div>
          <div className="vt-landing-footer-tagline">Secure. Verify. Trust.</div>
          <div className="vt-landing-footer-links">
            <Link to="/verify">Verify Portal</Link>
            <span>•</span>
            <Link to="/about#privacy">Privacy &amp; Trust</Link>
            <span>•</span>
            <a href={`mailto:${PORTAL_CONFIG.registryEmail}`}>Support</a>
          </div>
        </div>
        <div className="vt-landing-footer-icons" aria-hidden="true">
          <Lock size={14} />
          <Globe size={14} />
          <Award size={14} />
        </div>
      </footer>
    </div>
  );
};
