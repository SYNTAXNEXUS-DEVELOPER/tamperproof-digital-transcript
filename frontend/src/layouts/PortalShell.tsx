import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Clock, Globe, Lock, LogOut, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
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
  notificationCount = 0,
  notifications = [],
  children,
}) => {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifClusterRef = useRef<HTMLDivElement>(null);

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
                  <span className="vt-student-project-tag">STUDENT PROJECT</span>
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
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <NotificationBellIcon size={15} active={notificationCount > 0} />
                {notificationCount > 0 && (
                  <span className="pt-notif-dot">{notificationCount}</span>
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
                      <span className="mx-popover-title">Portal Notifications</span>
                      <button
                        type="button"
                        className="vt-btn vt-btn-ghost vt-btn-sm"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Close notifications"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="mx-popover-body">
                      {notifications.length === 0 ? (
                        <div className="mx-popover-empty">
                          <NotificationBellIcon size={20} />
                          <span>No unread operational notifications.</span>
                        </div>
                      ) : (
                        notifications.map((n, idx) => (
                          <motion.div key={idx} className="mx-notif" variants={staggerItem}>
                            <div
                              className={`mx-notif-icon ${
                                n.tone === 'amber' ? 'mx-notif-icon-amber' : 'mx-notif-icon-green'
                              }`}
                            >
                              {n.tone === 'amber' ? <Clock size={16} /> : <CheckCircle2 size={16} />}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 12.5, color: '#23150b' }}>
                                {n.title}
                              </div>
                              <div className="body-sm" style={{ marginTop: 2 }}>
                                {n.body}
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

      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: '#f8ebd8' }}>
                Digital Transcript System
              </div>
              <div style={{ fontSize: 11, color: 'rgba(248, 235, 216, 0.65)', display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span>Official Academic Verification</span>
                <span className="vt-student-project-tag vt-student-project-tag-dark">STUDENT PROJECT</span>
              </div>
            </div>
          </div>
          <div className="vt-landing-footer-tagline">Secure. Verify. Trust.</div>
          <div className="vt-landing-footer-links">
            <Link to="/verify">Verify Portal</Link>
            <span>•</span>
            <Link to="/">Privacy Policy</Link>
            <span>•</span>
            <a href="mailto:registrar@university.edu.ng">Support</a>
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
