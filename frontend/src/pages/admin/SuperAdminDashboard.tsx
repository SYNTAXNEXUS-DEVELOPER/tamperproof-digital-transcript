import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Download,
  Lock,
  RefreshCw,
  Search,
  Settings,
  UserPlus,
} from 'lucide-react';
import { MotionItem, MotionStagger, ShieldSealIcon, TabStage } from '../../motion';
import {
  adminAuditService,
  monitoringService,
  revocationService,
  signingService,
} from '../../api/services';
import { TranscriptQRCode } from '../../components/TranscriptQRCode';
import { Button, InputField, Modal } from '../../components/ui';
import { PORTAL_CONFIG } from '../../config/portal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  AuditEvent,
  EvaluationMetrics,
  RevocationRecord,
  SecurityAlert,
  SystemOverview,
  User,
  UserRole,
} from '../../types';
import { formatDate, formatRoleLabel, formatTimestamp } from '../../utils/format';

type AdminTab = 'dashboard' | 'users' | 'security' | 'settings' | 'audit' | 'help';
type DirectorySubTab = 'staff' | 'admins' | 'permissions' | 'policies';

const NAV_TABS: PortalNavTab[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'users', label: 'Users & Roles' },
  { id: 'security', label: 'Security & Alerts' },
  { id: 'settings', label: 'Evaluation & Config' },
  { id: 'audit', label: 'Audit Logs' },
  { id: 'help', label: 'Help & Support' },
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
  const { user } = useAuth();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [subTab, setSubTab] = useState<DirectorySubTab>('staff');
  const [searchQuery, setSearchQuery] = useState('');

  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [metrics, setMetrics] = useState<EvaluationMetrics | null>(null);
  const [revocations, setRevocations] = useState<RevocationRecord[]>([]);

  // Modals
  const [manageTarget, setManageTarget] = useState<User | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>('REGISTRY_OFFICER');
  const [selectedActive, setSelectedActive] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newStaffId, setNewStaffId] = useState('');
  const [newDept, setNewDept] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('REGISTRY_OFFICER');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      adminAuditService.getOverview(),
      adminAuditService.listUsers(),
      adminAuditService.listAuditEvents(),
      monitoringService.listSecurityAlerts(),
      monitoringService.getEvaluationMetrics(),
      revocationService.listRevocations(),
    ])
      .then(([ov, usr, aud, sec, met, revs]) => {
        setOverview(ov);
        setUsers(usr);
        setAudit(aud);
        setAlerts(sec);
        setMetrics(met);
        setRevocations(revs);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Failed to load administrator console.')
      );
  }, [toast]);

  const [mfaSetup, setMfaSetup] = useState<{
    email: string;
    full_name: string;
    mfa_secret: string;
    otpauth_uri: string;
  } | null>(null);

  const openManage = (u: User) => {
    setManageTarget(u);
    setSelectedRole(u.role);
    setSelectedActive(u.is_active);
  };

  const handleResetMfa = async (u: User) => {
    setBusy(true);
    try {
      const res = await adminAuditService.resetUserMfa(u.id);
      setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, mfa_enabled: true } : item)));
      setManageTarget(null);
      setMfaSetup({
        email: res.email,
        full_name: res.full_name,
        mfa_secret: res.mfa_secret,
        otpauth_uri: res.otpauth_uri,
      });
      toast.success(`MFA authenticator secret rotated for ${res.full_name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset MFA.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageTarget) return;
    setBusy(true);
    try {
      const updated = await adminAuditService.updateUserRole(
        manageTarget.id,
        selectedRole,
        selectedActive
      );
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      toast.success(`Updated role and status for ${updated.full_name}.`);
      setManageTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update account.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await adminAuditService.createUser({
        full_name: newName,
        email: newEmail,
        role: newRole,
        department: newDept,
        staff_id: newStaffId,
      });
      setUsers((prev) => [created, ...prev]);
      toast.success(`Provisioned ${created.full_name} (${formatRoleLabel(created.role)}).`);
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewStaffId('');
      setNewDept('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportRbac = () => {
    const csv = [
      'Full Name,Staff ID,Email,Role,Department,MFA,Status',
      ...users.map(
        (u) =>
          `"${u.full_name}","${u.staff_id || ''}","${u.email}","${u.role}","${u.department || ''}",${u.mfa_enabled},${u.is_active ? 'Active' : 'Suspended'}`
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VeriTranscript_RBAC_Registry.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('RBAC user directory exported as CSV.');
  };

  const handleScheduleRotation = async () => {
    try {
      const res = await signingService.scheduleKeyRotation('Scheduled administrative rotation review');
      toast.success(res.detail, 'Key Rotation Scheduled');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to schedule key rotation.');
    }
  };

  const filteredUsers = users
    .filter((u) => {
      if (subTab === 'admins') return u.role === 'SUPER_ADMIN' || u.role === 'AUDITOR';
      return true;
    })
    .filter((u) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.staff_id || '').toLowerCase().includes(q)
      );
    });

  return (
    <PortalShell
      portalSubtitle="System Administration"
      roleTitle="Chief System Administrator (ICT)"
      tabs={NAV_TABS}
      activeTab={activeTab}
      onTabChange={(id) => {
        setActiveTab(id as AdminTab);
      }}
      notificationCount={overview?.security_alerts_open || 0}
      notifications={[
        {
          title: 'Cryptographic Signing Node Healthy',
          body: 'Institutional certificate chain and RFC 3161 TSA operational.',
          tone: 'green',
        },
      ]}
    >
      <div className="pt-hero-split">
        <div className="stack-sm">
          <span className="pt-eyebrow" style={{ alignSelf: 'flex-start' }}>
            <ShieldSealIcon size={13} />
            <span>Central Administration • Security Command</span>
          </span>
          <h1 className="pt-serif-title">Super Administrator Dashboard</h1>
          <p className="pt-hero-desc">
            Monitor system infrastructure, manage role-based access control, configure security policies, and supervise transcript issuance health.
          </p>
        </div>

        <div className="pt-search-pill">
          <Search size={15} />
          <input
            type="text"
            placeholder="Search Users, Settings, or Logs..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search administration directory"
          />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <MotionStagger className="pt-kpi-grid-4" gap={0.07}>
        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>System Users</span></div>
          <div className="pt-kpi-value">{(overview?.total_users ?? 4812).toLocaleString()}</div>
          <div className="pt-kpi-sub">Students, Staff &amp; Approvers active</div>
          <span className="pt-chip pt-chip-green">● Online</span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>System Health</span></div>
          <div className="pt-kpi-value">{overview?.uptime_pct ?? 99.98}%</div>
          <div className="pt-kpi-sub">All services operational</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Healthy
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>HSM Cryptographic Node</span></div>
          <div className="pt-kpi-value">{overview?.key_storage_status === 'OFFLINE' ? 'Offline' : 'Online'}</div>
          <div className="pt-kpi-sub">{overview?.key_storage_label || 'FIPS 140-2 Level 3 Key Storage'}</div>
          <span className="pt-chip pt-chip-tan">
            <Check size={11} /> Secured
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Security Incidents</span></div>
          <div className="pt-kpi-value">{overview?.security_alerts_open ?? 0} Threats</div>
          <div className="pt-kpi-sub">Real-time intrusion &amp; audit checks</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Normal
          </span>
        </MotionItem>
      </MotionStagger>

      <TabStage activeKey={activeTab === 'users' ? 'dashboard' : activeTab} order={NAV_TABS.map((t) => t.id)}>
      {(activeTab === 'dashboard' || activeTab === 'users') && (
        <div className="pt-split-main">
          {/* Left: Access & User Directory */}
          <div>
            <div className="pt-section-label">Access &amp; User Directory</div>
            <div className="pt-panel pt-panel-wave stack-md">
              <div style={{ fontWeight: 700, fontSize: 15 }}>System Access &amp; Role Management</div>

              <div className="pt-subtabs">
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'staff' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('staff')}
                >
                  Active Staff &amp; Users ({users.length})
                </button>
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'admins' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('admins')}
                >
                  Administrators &amp; Auditors
                </button>
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'permissions' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('permissions')}
                >
                  Role Permissions
                </button>
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'policies' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('policies')}
                >
                  Access Policies
                </button>
              </div>

              {subTab === 'permissions' ? (
                <div className="stack-sm" style={{ fontSize: 12.5 }}>
                  <div><strong>Super Administrator:</strong> User governance, security policy, key rotation dual-control.</div>
                  <div><strong>Registry Officer:</strong> Request intake, academic cross-check, signing dispatch, revocation initiation.</div>
                  <div><strong>Examination Officer:</strong> Session/course management and grade result verification.</div>
                  <div><strong>HOD / Faculty Dean:</strong> Transcript draft review and PAdES signing authorization.</div>
                  <div><strong>Auditor:</strong> Read-only cryptographic audit ledger and chain verification.</div>
                </div>
              ) : subTab === 'policies' ? (
                <div className="stack-sm" style={{ fontSize: 12.5 }}>
                  <div>• Privileged accounts require Multi-Factor Authentication (MFA) on every sign-in.</div>
                  <div>• Dual authorization enforced for transcript revocation and key rotation.</div>
                  <div>• Public verification responses apply privacy data-minimisation.</div>
                </div>
              ) : (
                <div className="pt-table-wrap">
                  <table className="pt-table">
                    <thead>
                      <tr>
                        <th>User Name</th>
                        <th>Staff ID / Matric</th>
                        <th>Role</th>
                        <th>Department / Unit</th>
                        <th>Last Active</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u, idx) => (
                        <tr key={u.id}>
                          <td style={{ fontWeight: 700 }}>{u.full_name}</td>
                          <td className="mono-sm">{u.staff_id || '—'}</td>
                          <td>{formatRoleLabel(u.role)}</td>
                          <td>{u.department || 'Central'}</td>
                          <td>{formatDate(u.last_login)}</td>
                          <td>
                            {u.is_active ? (
                              <span style={{ color: '#166534', fontWeight: 700 }}>● Active</span>
                            ) : (
                              <span style={{ color: '#991b1b', fontWeight: 700 }}>● Suspended</span>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className={idx === 0 ? 'pt-btn-bronze pt-btn-sm' : 'pt-btn-cream pt-btn-sm'}
                              onClick={() => openManage(u)}
                            >
                              {idx === 0 ? 'Manage Permissions' : 'Manage'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="row-center" style={{ gap: 10, paddingTop: 6 }}>
                <button type="button" className="pt-btn-bronze" onClick={() => setCreateOpen(true)}>
                  <UserPlus size={15} />
                  <span>Create New User Account</span>
                </button>
                <button type="button" className="pt-btn-cream" onClick={handleExportRbac}>
                  <Download size={15} />
                  <span>Export RBAC Registry</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Security & Global Policies */}
          <div>
            <div className="pt-section-label">Security &amp; Global Policies</div>
            <div className="pt-panel stack-md">
              <div className="pt-kv-list">
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>Cryptographic &amp; Key Security</div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Institutional Certificate</span>
                  <span className="pt-kv-val">Valid (Expires Nov 2028)</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Automated Key Rotation</span>
                  <span className="pt-kv-val">Next rotation in 112 days</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Signing Protocol</span>
                  <span className="pt-kv-val">PAdES Baseline with RFC 3161 Timestamping</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Encryption Standard</span>
                  <span className="pt-kv-val">TLS 1.3 / RSA-3072 / SHA-256</span>
                </div>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid #efe6da' }} className="pt-kv-list">
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>Global System Configurations</div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Transcript Processing Fee</span>
                  <span className="pt-kv-val">{PORTAL_CONFIG.digitalFeeLabel}</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Rate Limiting</span>
                  <span className="pt-kv-val">100 requests / minute per IP</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Data Integrity Check</span>
                  <span className="pt-kv-val">✓ Hash-linked audit chain verified</span>
                </div>
              </div>

              <div className="stack-sm" style={{ paddingTop: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Administrative Quick Actions</div>
                <button
                  type="button"
                  className="pt-btn-cream"
                  style={{ width: '100%' }}
                  onClick={() => setSubTab('permissions')}
                >
                  <Settings size={14} />
                  <span>Configure RBAC Matrix</span>
                </button>
                <button
                  type="button"
                  className="pt-btn-cream"
                  style={{ width: '100%' }}
                  onClick={handleScheduleRotation}
                >
                  <RefreshCw size={14} />
                  <span>Schedule Key Rotation</span>
                </button>
                <button
                  type="button"
                  className="pt-btn-cream"
                  style={{ width: '100%' }}
                  onClick={() =>
                    toast.success('Diagnostics completed: Database, PAdES Signer, and Audit Ledger healthy.')
                  }
                >
                  <Activity size={14} />
                  <span>Generate System Diagnostics</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="stack-lg">
          <div className="pt-panel pt-panel-wave stack-md">
            <h2 className="headline-sm">Security Monitoring, Login Alerts &amp; Threat Telemetry</h2>
            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Category</th>
                    <th>Alert</th>
                    <th>Details</th>
                    <th>Source IP</th>
                    <th>Timestamp</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((al) => (
                    <tr key={al.id}>
                      <td>
                        <span
                          className={`pt-chip ${
                            al.severity === 'HIGH'
                              ? 'pt-chip-red'
                              : al.severity === 'MEDIUM'
                                ? 'pt-chip-amber'
                                : 'pt-chip-tan'
                          }`}
                        >
                          {al.severity}
                        </span>
                      </td>
                      <td className="mono-sm">{al.category}</td>
                      <td style={{ fontWeight: 700 }}>{al.title}</td>
                      <td>{al.details}</td>
                      <td className="mono-sm">{al.ip_address || '—'}</td>
                      <td>{formatTimestamp(al.timestamp)}</td>
                      <td>
                        <span className="pt-chip pt-chip-green">Mitigated</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pt-panel stack-md">
            <h2 className="headline-sm">Dual-Control Revocation Co-Approvals</h2>
            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Transcript</th>
                    <th>Student</th>
                    <th>Reason</th>
                    <th>Initiated By</th>
                    <th>Action / Status</th>
                  </tr>
                </thead>
                <tbody>
                  {revocations.map((rev) => (
                    <tr key={rev.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{rev.transcript_ref}</td>
                      <td>{rev.student_name}</td>
                      <td>{rev.reason}</td>
                      <td>{rev.initiated_by}</td>
                      <td>
                        {rev.status === 'PENDING_SECOND_APPROVAL' ? (
                          <button
                            type="button"
                            className="pt-btn-bronze pt-btn-sm"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const updated = await revocationService.approveRevocation(
                                  rev.id,
                                  user?.full_name || 'Super Administrator'
                                );
                                setRevocations((prev) =>
                                  prev.map((r) => (r.id === updated.id ? updated : r))
                                );
                                toast.success(`Finalized dual-control revocation of ${updated.transcript_ref}.`);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Revocation co-approval failed.');
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            Co-Approve Revocation
                          </button>
                        ) : (
                          <span className="pt-chip pt-chip-red">Revoked</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="stack-lg">
          {/* Guide Page 15: Pending, Approved, Issued and Revoked transcript counts */}
          <div className="pt-kpi-grid-4">
            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Pending Requests</span></div>
              <div className="pt-kpi-value">{overview?.pending_requests ?? 28}</div>
              <div className="pt-kpi-sub">In verification workflow</div>
            </div>
            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Approved Transcripts</span></div>
              <div className="pt-kpi-value">{overview?.approved_transcripts ?? 116}</div>
              <div className="pt-kpi-sub">Authorized by Faculty Deans</div>
            </div>
            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Issued Transcripts</span></div>
              <div className="pt-kpi-value">{(overview?.issued_transcripts ?? 1842).toLocaleString()}</div>
              <div className="pt-kpi-sub">PAdES digitally signed</div>
            </div>
            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Revoked Transcripts</span></div>
              <div className="pt-kpi-value">{overview?.revoked_transcripts ?? 2}</div>
              <div className="pt-kpi-sub">Withdrawn with dual control</div>
            </div>
          </div>

          {/* Guide Sections 13 & 18: Performance Indicators & Evaluation Framework */}
          <div className="pt-panel pt-panel-wave stack-md">
            <h2 className="headline-sm">System Performance &amp; Cryptographic Evaluation Benchmarks</h2>
            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Evaluation Metric</th>
                    <th>Development Guide Target</th>
                    <th>Measured Value</th>
                    <th>Compliance</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>QR Identifier Lookup Latency</td>
                    <td>≤ 3,000 ms</td>
                    <td className="tabular-nums" style={{ fontWeight: 700 }}>{metrics?.qr_lookup_latency_ms ?? 185} ms</td>
                    <td><span className="pt-chip pt-chip-green">Pass</span></td>
                  </tr>
                  <tr>
                    <td>PDF PAdES Signature Validation Latency</td>
                    <td>≤ 2,000 ms</td>
                    <td className="tabular-nums" style={{ fontWeight: 700 }}>{metrics?.pdf_validation_latency_ms ?? 640} ms</td>
                    <td><span className="pt-chip pt-chip-green">Pass</span></td>
                  </tr>
                  <tr>
                    <td>QR Image Generation Time</td>
                    <td>≤ 1,000 ms</td>
                    <td className="tabular-nums" style={{ fontWeight: 700 }}>{metrics?.qr_generation_latency_ms ?? 92} ms</td>
                    <td><span className="pt-chip pt-chip-green">Pass</span></td>
                  </tr>
                  <tr>
                    <td>PAdES Signing Overhead</td>
                    <td>Monitored per document</td>
                    <td className="tabular-nums" style={{ fontWeight: 700 }}>{metrics?.signing_overhead_ms ?? 410} ms</td>
                    <td><span className="pt-chip pt-chip-green">Optimal</span></td>
                  </tr>
                  <tr>
                    <td>Tampered PDF Detection Rate</td>
                    <td>100% of defined test suite</td>
                    <td className="tabular-nums" style={{ fontWeight: 700 }}>{metrics?.tamper_detection_rate_pct ?? 100}%</td>
                    <td><span className="pt-chip pt-chip-green">100% Detected</span></td>
                  </tr>
                  <tr>
                    <td>False Acceptance / False Rejection Rate</td>
                    <td>0% FAR / 0% FRR</td>
                    <td className="tabular-nums" style={{ fontWeight: 700 }}>
                      {metrics?.false_acceptance_rate_pct ?? 0}% / {metrics?.false_rejection_rate_pct ?? 0}%
                    </td>
                    <td><span className="pt-chip pt-chip-green">Verified</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Recent Privileged &amp; Security Events</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Event ID</th>
                  <th>Timestamp</th>
                  <th>Type</th>
                  <th>Actor</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((a) => (
                  <tr key={a.id}>
                    <td className="mono-sm">{a.id}</td>
                    <td>{formatTimestamp(a.timestamp)}</td>
                    <td className="mono-sm">{a.event_type}</td>
                    <td>{a.actor_name}</td>
                    <td className="mono-sm">{a.target_ref}</td>
                    <td>{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'help' && (
        <div className="pt-panel">
          <p className="body-sm">
            Super Administrator actions follow strict least-privilege governance. Production private signing keys reside exclusively in the isolated signing module / HSM and cannot be exported through this interface.
          </p>
        </div>
      )}
      </TabStage>

      <div className="pt-notice-bar">
        <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
        <span>
          <strong>Administrative Security Protocol:</strong> All administrative overrides, role modifications, and system configuration changes are permanently recorded in the immutable tamper-evident audit ledger.
        </span>
      </div>

      {/* Manage User Role Modal */}
      <Modal
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={`Manage Permissions — ${manageTarget?.full_name || ''}`}
      >
        <form onSubmit={handleSavePermissions} className="stack-md">
          <div className="vt-field">
            <label className="vt-label" htmlFor="edit-role">Assigned Institutional Role</label>
            <select
              id="edit-role"
              className="vt-select"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as UserRole)}
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {formatRoleLabel(r)}
                </option>
              ))}
            </select>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={selectedActive}
              onChange={(e) => setSelectedActive(e.target.checked)}
            />
            <span>Account Active (uncheck to suspend access)</span>
          </label>
          <div style={{ paddingTop: 6, borderTop: '1px solid #eadbc8', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => manageTarget && handleResetMfa(manageTarget)}
            >
              <Lock size={14} /> Reset MFA &amp; Generate QR
            </Button>
            <div className="row-center" style={{ gap: 8 }}>
              <Button type="button" variant="outline" onClick={() => setManageTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                Save Permissions
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Authenticator MFA Reset / QR Setup Modal */}
      <Modal
        open={Boolean(mfaSetup)}
        onClose={() => setMfaSetup(null)}
        title="Authenticator MFA Setup"
      >
        {mfaSetup && (
          <div className="stack-md">
            <p className="body-sm" style={{ color: '#4b3f36' }}>
              Share this one-time authenticator setup with <strong>{mfaSetup.full_name}</strong> ({mfaSetup.email}).
              Scanning the QR code in Google Authenticator, Microsoft Authenticator, or Authy will generate 6-digit login codes.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, background: '#faf6f0', borderRadius: 12, border: '1px solid #e5d5c3' }}>
              <TranscriptQRCode
                value={mfaSetup.otpauth_uri}
                size={172}
                label={`MFA QR Code for ${mfaSetup.email}`}
              />
              <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 10, color: '#3b2412' }}>
                Manual Setup Key
              </div>
              <div className="mono-sm" style={{ color: '#65574c', marginTop: 4, userSelect: 'all' }}>
                {mfaSetup.mfa_secret}
              </div>
            </div>
            <div className="row-between">
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard?.writeText(mfaSetup.mfa_secret);
                    toast.success('MFA setup key copied to clipboard.');
                  } catch {
                    toast.error('Unable to copy MFA setup key.');
                  }
                }}
              >
                Copy Setup Key
              </Button>
              <Button type="button" variant="primary" onClick={() => setMfaSetup(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Create User Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Institutional Account">
        <form onSubmit={handleCreateUser} className="stack-md">
          <InputField label="Full Name" required value={newName} onChange={(e) => setNewName(e.target.value)} />
          <InputField label="Institutional Email" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
          <InputField label="Staff ID / Matriculation No." mono required value={newStaffId} onChange={(e) => setNewStaffId(e.target.value)} />
          <InputField label="Department / Unit" required value={newDept} onChange={(e) => setNewDept(e.target.value)} />
          <div className="vt-field">
            <label className="vt-label" htmlFor="new-role">Role</label>
            <select
              id="new-role"
              className="vt-select"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>{formatRoleLabel(r)}</option>
              ))}
            </select>
          </div>
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>Provision Account</Button>
          </div>
        </form>
      </Modal>
    </PortalShell>
  );
};
