import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Bell, Globe, Lock, Menu, X } from 'lucide-react';
import { Modal } from '../components/ui';
import { useAuth } from '../context/AuthContext';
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

  const displayName = user?.full_name || 'Authorized User';
  const initials = displayName
    .split(' ')
    .filter((w) => !w.endsWith('.'))
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'VT';

  return (
    <div className="pt-shell">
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
              <div className="vt-dt-monogram" aria-hidden="true">DT</div>
              <div className="vt-landing-brand-text">
                <span className="vt-landing-brand-title">DIGITAL TRANSCRIPT SYSTEM</span>
                <span className="vt-landing-brand-sub">{portalSubtitle}</span>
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
                  </button>
                )
              )}
            </nav>

            <div className="pt-user-cluster">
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
                onClick={() => setNotifOpen(true)}
                aria-label="Notifications"
              >
                <Bell size={15} />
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

              <button
                type="button"
                className="pt-icon-btn pt-hamburger"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Toggle navigation"
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {mobileOpen && (
            <div className="vt-landing-mobile-menu">
              {tabs.map((tab) =>
                tab.href ? (
                  <Link
                    key={tab.id}
                    to={tab.href}
                    className="vt-landing-mobile-link"
                    onClick={() => setMobileOpen(false)}
                  >
                    {tab.label}
                  </Link>
                ) : (
                  <button
                    key={tab.id}
                    type="button"
                    className="vt-landing-mobile-link"
                    style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => {
                      onTabChange(tab.id);
                      setMobileOpen(false);
                    }}
                  >
                    {tab.label}
                  </button>
                )
              )}
              <button
                type="button"
                className="vt-landing-mobile-link"
                style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: '#991b1b' }}
                onClick={logout}
              >
                Log Out
              </button>
            </div>
          )}
        </header>
      </div>

      <main className="pt-main">{children}</main>

      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <span className="vt-dt-monogram-footer" aria-hidden="true">DT</span>
            <div>
              <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: '#f8ebd8' }}>
                Digital Transcript System
              </div>
              <div style={{ fontSize: 11, color: 'rgba(248, 235, 216, 0.65)' }}>
                Official Academic Verification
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

      <Modal open={notifOpen} onClose={() => setNotifOpen(false)} title="Portal Notifications">
        <div className="stack-sm">
          {notifications.length === 0 ? (
            <p className="body-sm">No unread operational notifications.</p>
          ) : (
            notifications.map((n, idx) => (
              <div
                key={idx}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: n.tone === 'amber' ? '#fbf0db' : '#eaf8f0',
                  border: `1px solid ${n.tone === 'amber' ? '#ebd1a0' : '#a8dfc0'}`,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title}</div>
                <div className="body-sm">{n.body}</div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
};
