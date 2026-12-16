import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatRoleLabel } from '../utils/format';
import { Button, StatusPill } from '../components/ui';
import './layouts.css';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface DashboardLayoutProps {
  title: string;
  subtitle?: string;
  navItems: NavItem[];
  activeNav: string;
  onNavChange: (id: string) => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  title,
  subtitle,
  navItems,
  activeNav,
  onNavChange,
  children,
}) => {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="vt-shell">
      {drawerOpen && (
        <div
          className="vt-sidebar-overlay"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`vt-sidebar ${drawerOpen ? 'vt-sidebar-open' : ''}`}>
        <div>
          <div className="vt-sidebar-brand">
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 'var(--radius-default)',
                backgroundColor: 'var(--color-tertiary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={20} color="#ffffff" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16 }}>
                VeriTranscript
              </div>
              <div className="label-sm" style={{ color: 'var(--color-on-primary-container)' }}>
                Digital Registry
              </div>
            </div>
            <button
              type="button"
              className="vt-mobile-menu-btn vt-btn vt-btn-ghost vt-btn-sm"
              style={{ marginLeft: 'auto', color: '#ffffff' }}
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="vt-sidebar-nav" aria-label="Dashboard navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`vt-nav-item ${activeNav === item.id ? 'vt-nav-item-active' : ''}`}
                onClick={() => {
                  onNavChange(item.id);
                  setDrawerOpen(false);
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="vt-sidebar-footer">
          <div>
            <div style={{ fontWeight: 600, fontSize: 13 }}>{user?.full_name}</div>
            <div className="body-sm" style={{ color: 'var(--color-on-primary-container)' }}>
              {user ? formatRoleLabel(user.role) : ''}
            </div>
          </div>
          <Link
            to="/verify"
            style={{ color: 'var(--color-on-primary-container)', fontSize: 12, fontWeight: 600 }}
          >
            Public Verification Portal →
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={logout}
            style={{
              backgroundColor: 'rgba(255,255,255,0.08)',
              borderColor: 'rgba(255,255,255,0.2)',
              color: '#ffffff',
            }}
          >
            <LogOut size={14} />
            Sign Out
          </Button>
        </div>
      </aside>

      <div className="vt-main-wrap">
        <header className="vt-topbar">
          <div className="row-center">
            <Button
              variant="outline"
              size="sm"
              className="vt-mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={16} />
            </Button>
            <div>
              <h1 className="headline-sm">{title}</h1>
              {subtitle && <p className="body-sm">{subtitle}</p>}
            </div>
          </div>

          <div className="row-center">
            {user && (
              <StatusPill tone="teal" dot={false}>
                {formatRoleLabel(user.role)}
              </StatusPill>
            )}
          </div>
        </header>

        <main className="vt-main-content">{children}</main>
      </div>
    </div>
  );
};
