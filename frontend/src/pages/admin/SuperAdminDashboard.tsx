import React, { useEffect, useState } from 'react';
import { Activity, Key, ShieldAlert, Users } from 'lucide-react';
import { adminAuditService } from '../../api/services';
import { Alert, Button, Card, DataTable, StatCard, StatusPill } from '../../components/ui';
import type { Column } from '../../components/ui';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { NavItem } from '../../layouts/DashboardLayout';
import type { AuditEvent, SystemOverview, User, UserRole } from '../../types';
import { formatRoleLabel, formatTimestamp } from '../../utils/format';

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'System Overview', icon: <Activity size={17} /> },
  { id: 'users', label: 'Users & Roles', icon: <Users size={17} /> },
  { id: 'security', label: 'Security & Audit', icon: <ShieldAlert size={17} /> },
];

const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'REGISTRY_OFFICER',
  'EXAM_OFFICER',
  'HOD',
  'STUDENT',
  'AUDITOR',
];

export const SuperAdminDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      adminAuditService.getOverview(),
      adminAuditService.listUsers(),
      adminAuditService.listAuditEvents(),
    ])
      .then(([ov, usr, aud]) => {
        setOverview(ov);
        setUsers(usr);
        setAudit(aud);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load admin console.'))
      .finally(() => setLoading(false));
  }, []);

  const handleRoleChange = async (user: User, newRole: UserRole) => {
    setBusyId(user.id);
    setError(null);
    try {
      const updated = await adminAuditService.updateUserRole(user.id, newRole, user.is_active);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (user: User) => {
    setBusyId(user.id);
    setError(null);
    try {
      const updated = await adminAuditService.updateUserRole(user.id, user.role, !user.is_active);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account status.');
    } finally {
      setBusyId(null);
    }
  };

  const userColumns: Column<User>[] = [
    {
      key: 'name',
      header: 'Account',
      render: (u) => (
        <div>
          <div style={{ fontWeight: 600 }}>{u.full_name}</div>
          <div className="body-sm">{u.email}</div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Assigned Role',
      render: (u) => (
        <select
          className="vt-select"
          style={{ width: 'auto', padding: '5px 10px', fontSize: 13 }}
          value={u.role}
          disabled={busyId === u.id}
          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
        >
          {ALL_ROLES.map((r) => (
            <option key={r} value={r}>
              {formatRoleLabel(r)}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'mfa',
      header: 'MFA',
      render: (u) => (
        <StatusPill tone={u.mfa_enabled ? 'teal' : 'neutral'}>
          {u.mfa_enabled ? 'Enabled' : 'Disabled'}
        </StatusPill>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <StatusPill tone={u.is_active ? 'success' : 'error'}>
          {u.is_active ? 'Active' : 'Suspended'}
        </StatusPill>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (u) => (
        <Button
          size="sm"
          variant={u.is_active ? 'outline' : 'secondary'}
          loading={busyId === u.id}
          onClick={() => handleToggleActive(u)}
        >
          {u.is_active ? 'Suspend' : 'Activate'}
        </Button>
      ),
    },
  ];

  const auditColumns: Column<AuditEvent>[] = [
    { key: 'seq', header: '#', render: (a) => <span className="mono-sm">{a.sequence}</span> },
    { key: 'event', header: 'Event', render: (a) => <span className="mono-sm">{a.event_type}</span> },
    { key: 'actor', header: 'Actor', render: (a) => a.actor_name },
    { key: 'target', header: 'Target', render: (a) => <span className="mono-sm">{a.target_ref}</span> },
    { key: 'time', header: 'Timestamp', render: (a) => formatTimestamp(a.timestamp) },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (a) => (
        <StatusPill tone={a.outcome === 'SUCCESS' ? 'success' : a.outcome === 'WARNING' ? 'warning' : 'error'}>
          {a.outcome}
        </StatusPill>
      ),
    },
  ];

  return (
    <DashboardLayout
      title="Super Administrator"
      subtitle="System configuration, user & role governance, and security monitoring"
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onNavChange={setActiveNav}
    >
      <div className="stack-lg">
        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid-12">
          <div className="col-span-3">
            <StatCard label="Registered Students" value={overview?.total_students ?? '—'} />
          </div>
          <div className="col-span-3">
            <StatCard label="Issued Transcripts" value={overview?.issued_transcripts ?? '—'} />
          </div>
          <div className="col-span-3">
            <StatCard label="Verifications (24h)" value={overview?.verifications_24h ?? '—'} />
          </div>
          <div className="col-span-3">
            <StatCard
              label="Signing Key Status"
              value={overview?.signing_key_status ?? '—'}
              icon={<Key size={18} />}
            />
          </div>
        </div>

        {activeNav === 'overview' && (
          <Card title="Recent Security & Audit Activity">
            <DataTable
              columns={auditColumns}
              data={audit}
              keyExtractor={(a) => a.id}
              loading={loading}
            />
          </Card>
        )}

        {activeNav === 'users' && (
          <Card title="User & Role Management" subtitle="Enforce least-privilege access control across institutional roles.">
            <DataTable
              columns={userColumns}
              data={users}
              keyExtractor={(u) => u.id}
              loading={loading}
            />
          </Card>
        )}

        {activeNav === 'security' && (
          <>
            <Alert tone={overview?.security_alerts_open ? 'warning' : 'success'}>
              {overview?.security_alerts_open
                ? `${overview.security_alerts_open} security alert(s) require review.`
                : 'No open security alerts.'}
            </Alert>
            <Card title="Audit Trail Overview">
              <DataTable
                columns={auditColumns}
                data={audit}
                keyExtractor={(a) => a.id}
                loading={loading}
              />
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};
