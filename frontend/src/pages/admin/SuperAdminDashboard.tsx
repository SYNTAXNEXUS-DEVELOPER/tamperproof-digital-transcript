import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { MotionItem, MotionStagger, ShieldSealIcon, TabStage } from '../../motion';
import { triggerBlobDownload } from '../../api/client';
import {
  academicsService,
  adminAuditService,
  authService,
  monitoringService,
  revocationService,
  signingService,
  transcriptService,
} from '../../api/services';
import { HelpSupportPanel } from '../../components/HelpSupportPanel';
import { SecurityAccountPanel } from '../../components/SecurityAccountPanel';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { TranscriptQRCode } from '../../components/TranscriptQRCode';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  AuditEvent,
  DepartmentItem,
  DepartmentProgramme,
  EvaluationMetrics,
  FacultyItem,
  InstitutionalSettingsItem,
  PasswordChangeRequestItem,
  RevocationRecord,
  SecurityAlert,
  StudentResult,
  SystemOverview,
  TranscriptRequest,
  User,
  UserRole,
} from '../../types';
import { formatDate, formatGpa, formatRoleLabel, formatTimestamp } from '../../utils/format';

type AdminTab = 'dashboard' | 'users' | 'transcripts' | 'academics' | 'security' | 'settings' | 'audit' | 'help';
type DirectorySubTab = 'staff' | 'admins' | 'pwd_requests' | 'permissions';

const NAV_TABS: PortalNavTab[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'users', label: 'Users & Passwords' },
  { id: 'transcripts', label: 'Transcript Requests' },
  { id: 'academics', label: 'Academic Structure' },
  { id: 'security', label: 'Security & Alerts' },
  { id: 'settings', label: 'Policies & Config' },
  { id: 'audit', label: 'Audit Logs' },
  { id: 'help', label: 'Help & Support' },
];

const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'REGISTRY_OFFICER',
  'EXAM_OFFICER',
  'HOD',
  'APPROVER',
  'STUDENT',
  'AUDITOR',
];

export const SuperAdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as AdminTab | null;
  const urlRef = searchParams.get('ref') || '';
  const [activeTab, setActiveTab] = useState<AdminTab>(
    urlTab && NAV_TABS.some((t) => t.id === urlTab) ? urlTab : 'dashboard'
  );
  const [subTab, setSubTab] = useState<DirectorySubTab>('staff');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [transcriptRequests, setTranscriptRequests] = useState<TranscriptRequest[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<TranscriptRequest | null>(null);
  const [trxStatusFilter, setTrxStatusFilter] = useState<string>('ALL');
  const [trxPreview, setTrxPreview] = useState<TranscriptRequest | null>(null);
  const [trxResults, setTrxResults] = useState<StudentResult[]>([]);
  const [rejectTarget, setRejectTarget] = useState<TranscriptRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [trxBusyId, setTrxBusyId] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [metrics, setMetrics] = useState<EvaluationMetrics | null>(null);
  const [revocations, setRevocations] = useState<RevocationRecord[]>([]);
  const [pwdRequests, setPwdRequests] = useState<PasswordChangeRequestItem[]>([]);
  const [, setInstSettings] = useState<InstitutionalSettingsItem | null>(null);

  // Academic structure
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [programmes, setProgrammes] = useState<DepartmentProgramme[]>([]);
  const [facCode, setFacCode] = useState('');
  const [facName, setFacName] = useState('');
  const [deptFacId, setDeptFacId] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [progDeptId, setProgDeptId] = useState('');
  const [progCode, setProgCode] = useState('');
  const [progName, setProgName] = useState('');

  // Manage User Modal
  const [manageTarget, setManageTarget] = useState<User | null>(null);
  const [manageActivity, setManageActivity] = useState<AuditEvent[]>([]);
  const [editName, setEditName] = useState('');
  const [editPersonalEmail, setEditPersonalEmail] = useState('');
  const [editSchoolEmail, setEditSchoolEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('REGISTRY_OFFICER');
  const [editDept, setEditDept] = useState('');
  const [editFaculty, setEditFaculty] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editMatric, setEditMatric] = useState('');
  const [editProg, setEditProg] = useState('');
  const [editLevel, setEditLevel] = useState('100');
  const [editActive, setEditActive] = useState(true);
  const [tempPwBanner, setTempPwBanner] = useState<string | null>(null);

  // Create User Modal
  const [suspendTarget, setSuspendTarget] = useState<User | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPersonalEmail, setNewPersonalEmail] = useState('');
  const [newSchoolEmail, setNewSchoolEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('STUDENT');
  const [newFaculty, setNewFaculty] = useState('');
  const [newDept, setNewDept] = useState('');
  const [newProg, setNewProg] = useState('');
  const [newLevel, setNewLevel] = useState('100');
  const [newStaffId, setNewStaffId] = useState('');
  const [newMatric, setNewMatric] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [genPassword, setGenPassword] = useState(true);
  const [newActive, setNewActive] = useState(true);
  const [createdCreds, setCreatedCreds] = useState<{ personal_email: string; school_email?: string | null; matric_number?: string; staff_id?: string; password: string; email_sent?: boolean; email_warning?: string | null } | null>(null);

  // Password Change Request Review Modal
  const [reviewTarget, setReviewTarget] = useState<PasswordChangeRequestItem | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  // Institutional Settings form
  const [domainsInput, setDomainsInput] = useState('');
  const [enforceDomains, setEnforceDomains] = useState(false);
  const [requirePwdApproval, setRequirePwdApproval] = useState(true);
  const [matricPattern, setMatricPattern] = useState('');

  const [busy, setBusy] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<{
    email: string;
    full_name: string;
    mfa_secret: string;
    otpauth_uri: string;
  } | null>(null);

  const loadAll = useCallback(() => {
    Promise.all([
      adminAuditService.getOverview(),
      adminAuditService.listUsers(),
      adminAuditService.listAuditEvents(),
      monitoringService.listSecurityAlerts(),
      monitoringService.getEvaluationMetrics(),
      revocationService.listRevocations(),
      authService.listPasswordChangeRequests(),
      adminAuditService.getInstitutionalSettings(),
      academicsService.listFaculties(),
      academicsService.listDepartmentsRaw(),
      academicsService.listDepartments(),
      transcriptService.listRequests(),
    ])
      .then(([ov, usr, aud, sec, met, revs, pwReqs, cfg, facs, depts, progs, trxList]) => {
        setOverview(ov);
        setUsers(usr);
        setAudit(aud);
        setAlerts(sec);
        setMetrics(met);
        setRevocations(revs);
        setPwdRequests(pwReqs);
        setInstSettings(cfg);
        setDomainsInput((cfg.allowed_email_domains || []).join(', '));
        setEnforceDomains(cfg.enforce_email_domain);
        setRequirePwdApproval(cfg.require_admin_password_approval);
        setMatricPattern(cfg.matric_number_pattern || '');
        setFaculties(facs);
        setDepartments(depts);
        setProgrammes(progs);
        setTranscriptRequests(trxList);
        if (facs[0]) setDeptFacId((prev) => prev || facs[0].id);
        if (depts[0]) setProgDeptId((prev) => prev || depts[0].id);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Failed to load administrator console.')
      );
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Keep dashboard totals in step with the user list after account mutations.
  const refreshUsersAndOverview = useCallback(async () => {
    try {
      const [ov, usr] = await Promise.all([
        adminAuditService.getOverview(),
        adminAuditService.listUsers(),
      ]);
      setOverview(ov);
      setUsers(usr);
    } catch {
      // Local state was already updated; a later reload will resync totals.
    }
  }, []);

  useEffect(() => {
    if (urlTab && NAV_TABS.some((t) => t.id === urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  useEffect(() => {
    if (activeTab === 'transcripts') {
      transcriptService
        .listRequests()
        .then((list) => {
          setTranscriptRequests(list);
          if (urlRef) {
            const match = list.find((r) => r.reference_code.toLowerCase() === urlRef.toLowerCase() || r.id === urlRef);
            if (match) setSelectedRequest(match);
          } else if (!selectedRequest && list[0]) {
            setSelectedRequest(list[0]);
          }
        })
        .catch(() => {});
    }
  }, [activeTab, urlRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTabChange = (tabId: string) => {
    const next = tabId as AdminTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'transcripts') nextParams.delete('ref');
    if (next !== 'help') nextParams.delete('ticket');
    setSearchParams(nextParams, { replace: true });
  };

  const openManage = async (u: User) => {
    setManageTarget(u);
    setTempPwBanner(null);
    setEditName(u.full_name);
    setEditPersonalEmail(u.personal_email || u.email);
    setEditSchoolEmail(u.school_email || '');
    setEditRole(u.role);
    setEditDept(u.department || '');
    setEditFaculty(u.faculty || '');
    setEditStaffId(u.role === 'STUDENT' ? '' : u.staff_id || '');
    setEditMatric(u.matric_number || '');
    setEditProg(u.programme || '');
    setEditLevel(String(u.current_level || 100));
    setEditActive(u.is_active);
    try {
      const detail = await adminAuditService.getUserDetail(u.id);
      setManageActivity(detail.activity || []);
    } catch {
      setManageActivity([]);
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageTarget) return;
    setBusy(true);
    try {
      const updated = await adminAuditService.updateUser(manageTarget.id, {
        full_name: editName.trim(),
        personal_email: editPersonalEmail.trim(),
        school_email: editSchoolEmail.trim(),
        role: editRole,
        department: editDept.trim(),
        faculty: editFaculty.trim(),
        staff_id: editStaffId.trim(),
        matric_number: editMatric.trim(),
        programme: editProg.trim(),
        current_level: Number(editLevel) || 100,
        is_active: editActive,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      void refreshUsersAndOverview();
      toast.success(`Updated profile for ${updated.full_name}.`);
      setManageTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update account.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminResetPassword = async () => {
    if (!manageTarget) return;
    setBusy(true);
    try {
      const res = await adminAuditService.resetUserPassword(manageTarget.id);
      if (res.temporary_password) {
        setTempPwBanner(res.temporary_password);
      }
      toast.success(res.detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setBusy(false);
    }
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

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const isStu = newRole === 'STUDENT';
      const created = await adminAuditService.createUser({
        full_name: newName.trim(),
        personal_email: newPersonalEmail.trim(),
        school_email: newSchoolEmail.trim() || undefined,
        role: newRole,
        faculty: newFaculty.trim(),
        department: newDept.trim(),
        programme: isStu ? newProg.trim() : undefined,
        current_level: isStu ? Number(newLevel) || 100 : undefined,
        matric_number: isStu ? newMatric.trim() : undefined,
        staff_id: !isStu ? newStaffId.trim() : undefined,
        is_active: newActive,
        // Student and ordinary staff initial passwords are set by the
        // backend. Only Super Administrator provisioning uses these fields.
        generate_password: newRole === 'SUPER_ADMIN' ? genPassword : false,
        password: newRole === 'SUPER_ADMIN' && !genPassword ? newPassword : undefined,
        must_change_password: true,
        // Staff and admin accounts must enrol in MFA; students are not forced.
        mfa_enabled: !isStu,
      });
      setUsers((prev) => [created, ...prev]);
      void refreshUsersAndOverview();
      toast.success(`Provisioned ${created.full_name} (${formatRoleLabel(created.role)}).`);
      setCreateOpen(false);
      const initialPassword = created.initial_password || created.generated_password;
      if (initialPassword) {
        setCreatedCreds({
          personal_email: created.personal_email || created.email,
          school_email: created.school_email || null,
          matric_number: created.matric_number || undefined,
          staff_id: created.role === 'STUDENT' ? undefined : created.staff_id || undefined,
          password: initialPassword,
          email_sent: created.email_sent,
          email_warning: created.email_warning,
        });
      }
      // Reset every field so the next account does not inherit this one's
      // role, faculty, department, programme, or level.
      setNewName('');
      setNewPersonalEmail('');
      setNewSchoolEmail('');
      setNewRole('STUDENT');
      setNewFaculty('');
      setNewDept('');
      setNewProg('');
      setNewLevel('100');
      setNewStaffId('');
      setNewMatric('');
      setNewPassword('');
      setGenPassword(true);
      setNewActive(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleReactivateUser = async (u: User) => {
    setBusy(true);
    try {
      const updated = await adminAuditService.reactivateUser(u.id);
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (manageTarget?.id === updated.id) setManageTarget(updated);
      void refreshUsersAndOverview();
      toast.success(`Account ${updated.full_name} reactivated and login lockouts cleared.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reactivate account.');
    } finally {
      setBusy(false);
    }
  };

  const handleSuspendUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    setBusy(true);
    try {
      const updated = await adminAuditService.suspendUser(suspendTarget.id, suspendReason);
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (manageTarget?.id === updated.id) setManageTarget(updated);
      void refreshUsersAndOverview();
      toast.success(`Account ${updated.full_name} suspended.`);
      setSuspendTarget(null);
      setSuspendReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to suspend account.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewPwdRequest = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!reviewTarget) return;
    setBusy(true);
    try {
      const updated = await authService.reviewPasswordChangeRequest(reviewTarget.id, decision, reviewNotes);
      setPwdRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setReviewTarget(null);
      setReviewNotes('');
      toast.success(`Password request ${decision.toLowerCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to review request.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await adminAuditService.updateInstitutionalSettings({
        allowed_email_domains: domainsInput
          .split(',')
          .map((d) => d.trim().toLowerCase())
          .filter(Boolean),
        enforce_email_domain: enforceDomains,
        require_admin_password_approval: requirePwdApproval,
        matric_number_pattern: matricPattern.trim(),
      });
      setInstSettings(updated);
      toast.success('Institutional security & domain policies saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await academicsService.createFaculty({ code: facCode, name: facName });
      setFaculties((prev) => [...prev, created]);
      setFacCode('');
      setFacName('');
      if (!deptFacId) setDeptFacId(created.id);
      toast.success(`Created faculty ${created.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create faculty.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await academicsService.createDepartment({
        faculty_id: deptFacId,
        code: deptCode,
        name: deptName,
      });
      setDepartments((prev) => [...prev, created]);
      setDeptCode('');
      setDeptName('');
      if (!progDeptId) setProgDeptId(created.id);
      toast.success(`Created department ${created.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create department.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProgramme = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await academicsService.createProgramme({
        department_id: progDeptId,
        degree_code: progCode,
        programme: progName,
      });
      setProgrammes((prev) => [...prev, created]);
      setProgCode('');
      setProgName('');
      toast.success(`Created programme ${created.programme}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create programme.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportRbac = () => {
    const csvCell = (raw: unknown) => {
      const str = String(raw ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [
      'Full Name,Staff/Matric ID,Personal Email,School Email,Role,Department,Faculty,MFA,Status,Created,Last Login',
      ...users.map((u) =>
        [
          csvCell(u.full_name),
          csvCell(u.matric_number || u.staff_id || ''),
          csvCell(u.personal_email || u.email),
          csvCell(u.school_email || ''),
          csvCell(u.role),
          csvCell(u.department || ''),
          csvCell(u.faculty || ''),
          String(u.mfa_enabled),
          csvCell(u.is_active ? 'Active' : 'Suspended'),
          csvCell(u.created_at || ''),
          csvCell(u.last_login || ''),
        ].join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VeriTranscript_Users_Registry.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('User directory exported as CSV.');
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
      if (roleFilter !== 'ALL') return u.role === roleFilter;
      return true;
    })
    .filter((u) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.personal_email || '').toLowerCase().includes(q) ||
        (u.school_email || '').toLowerCase().includes(q) ||
        (u.staff_id || '').toLowerCase().includes(q) ||
        (u.matric_number || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
      );
    });

  const pendingPwdCount = pwdRequests.filter((r) => r.status === 'PENDING').length;

  return (
    <PortalShell
      portalSubtitle="System Administration"
      roleTitle="Chief System Administrator (ICT)"
      tabs={NAV_TABS}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      <div className="pt-hero-split">
        <div className="stack-sm">
          <span className="pt-eyebrow" style={{ alignSelf: 'flex-start' }}>
            <ShieldSealIcon size={13} />
            <span>Central Administration • Security Command</span>
          </span>
          <h1 className="pt-serif-title">Super Administrator Dashboard</h1>
          <p className="pt-hero-desc">
            Manage institutional accounts, academic structures, role-based access control, security policies, and transcript issuance health.
          </p>
        </div>

        <div className="pt-search-pill">
          <Search size={15} />
          <input
            type="text"
            placeholder="Search Users, Matric, Email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search administration directory"
          />
        </div>
      </div>

      {/* 4 KPI Cards (real DB values) */}
      <MotionStagger className="pt-kpi-grid-4" gap={0.07}>
        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>System Users</span></div>
          <div className="pt-kpi-value">{(overview?.total_users ?? users.length).toLocaleString()}</div>
          <div className="pt-kpi-sub">{users.filter((u) => u.is_active).length} active accounts</div>
          <span className="pt-chip pt-chip-green">● Online</span>
        </MotionItem>

        <MotionItem
          className="pt-kpi-card"
          onClick={() => handleTabChange('transcripts')}
          style={{ cursor: 'pointer' }}
        >
          <div className="pt-kpi-label"><span>Transcript Requests</span></div>
          <div className="pt-kpi-value">{overview?.pending_requests ?? 0}</div>
          <div className="pt-kpi-sub">{overview?.issued_transcripts ?? 0} issued • {overview?.revoked_transcripts ?? 0} revoked</div>
          <span className="pt-chip pt-chip-tan">Manage Requests →</span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Signing Node</span></div>
          <div className="pt-kpi-value">{overview?.key_storage_status === 'OFFLINE' ? 'Offline' : 'Online'}</div>
          <div className="pt-kpi-sub">Key status: {overview?.signing_key_status ?? 'ACTIVE'}</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Secured
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Security Incidents</span></div>
          <div className="pt-kpi-value">{overview?.security_alerts_open ?? 0}</div>
          <div className="pt-kpi-sub">{pendingPwdCount} password request(s) pending</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Monitored
          </span>
        </MotionItem>
      </MotionStagger>

      <TabStage activeKey={activeTab === 'users' ? 'dashboard' : activeTab} order={NAV_TABS.map((t) => t.id)}>
        {(activeTab === 'dashboard' || activeTab === 'users') && (
          <div className="stack-lg">
            <div className="pt-panel pt-panel-wave stack-md">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>User Directory &amp; Password Governance</div>
                <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="vt-select"
                    style={{ width: 'auto' }}
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    aria-label="Filter by role"
                  >
                    <option value="ALL">All Roles</option>
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>{formatRoleLabel(r)}</option>
                    ))}
                  </select>
                  <button type="button" className="pt-btn-bronze pt-btn-sm" onClick={() => setCreateOpen(true)}>
                    <UserPlus size={14} /> Create User
                  </button>
                  <button type="button" className="pt-btn-cream pt-btn-sm" onClick={handleExportRbac}>
                    <Download size={14} /> Export CSV
                  </button>
                </div>
              </div>

              <div className="pt-subtabs">
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'staff' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('staff')}
                >
                  All Users ({users.length})
                </button>
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'admins' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('admins')}
                >
                  Admins &amp; Auditors
                </button>
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'pwd_requests' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('pwd_requests')}
                >
                  Password Requests ({pendingPwdCount})
                </button>
                <button
                  type="button"
                  className={`pt-subtab ${subTab === 'permissions' ? 'pt-subtab-active' : ''}`}
                  onClick={() => setSubTab('permissions')}
                >
                  Role Matrix
                </button>
              </div>

              {subTab === 'pwd_requests' ? (
                <div className="pt-table-wrap">
                  <table className="pt-table">
                    <thead>
                      <tr>
                        <th>Student / User</th>
                        <th>Submitted</th>
                        <th>Reason</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pwdRequests.length === 0 ? (
                        <tr><td colSpan={5} style={{ textAlign: 'center' }}>No password change requests.</td></tr>
                      ) : (
                        pwdRequests.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <div style={{ fontWeight: 700 }}>{r.user_name}</div>
                              <div className="mono-sm">{r.matric_number || r.user_email}</div>
                            </td>
                            <td>{formatTimestamp(r.created_at)}</td>
                            <td>{r.reason}</td>
                            <td><span className="pt-chip pt-chip-tan">{r.status}</span></td>
                            <td>
                              {r.status === 'PENDING' ? (
                                <button
                                  type="button"
                                  className="pt-btn-bronze pt-btn-sm"
                                  onClick={() => setReviewTarget(r)}
                                >
                                  Review
                                </button>
                              ) : (
                                <span className="body-sm">{r.review_notes || 'Reviewed'}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : subTab === 'permissions' ? (
                <div className="stack-sm" style={{ fontSize: 12.5 }}>
                  <div><strong>Super Administrator:</strong> User governance, academic structure, security policy, dual-control co-approval.</div>
                  <div><strong>Registry Officer:</strong> Process requests, validate records, prepare transcripts, and manage issuance.</div>
                  <div><strong>Examination Officer:</strong> Session/course management and grade result entry &amp; verification.</div>
                  <div><strong>HOD / Authorized Approver:</strong> Transcript draft review, review history inspection, and signing authorization.</div>
                  <div><strong>Student:</strong> Transcript requests, status tracking, PDF download, 2FA &amp; email verification.</div>
                  <div><strong>Auditor:</strong> Read-only cryptographic audit ledger, filtering, export, and hash-chain verification.</div>
                </div>
              ) : (
                <div className="pt-table-wrap">
                  <table className="pt-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>ID / Matric</th>
                        <th>Role</th>
                        <th>Department</th>
                        <th>Created</th>
                        <th>Last Login</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <div style={{ fontWeight: 700 }}>{u.full_name}</div>
                            <div className="body-sm">{u.personal_email || u.email}</div>
                            {u.school_email && <div className="body-sm">{u.school_email}</div>}
                          </td>
                          <td className="mono-sm">{u.matric_number || u.staff_id || '—'}</td>
                          <td>{formatRoleLabel(u.role)}</td>
                          <td>{u.department || 'Central'}</td>
                          <td>{formatDate(u.created_at)}</td>
                          <td>{formatDate(u.last_login)}</td>
                          <td>
                            {u.account_status === 'SUSPENDED' || !u.is_active ? (
                              <span className="pt-chip pt-chip-red">● Suspended</span>
                            ) : u.account_status === 'LOCKED' ? (
                              <span className="pt-chip pt-chip-amber">● Locked ({u.failed_login_attempts || 0} fails)</span>
                            ) : (
                              <span className="pt-chip pt-chip-green">● Active</span>
                            )}
                          </td>
                          <td>
                            <div className="row-center" style={{ gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="pt-btn-cream pt-btn-sm"
                                onClick={() => openManage(u)}
                              >
                                Manage
                              </button>
                              {(u.account_status === 'SUSPENDED' || !u.is_active || u.account_status === 'LOCKED') && (
                                <button
                                  type="button"
                                  className="pt-btn-bronze pt-btn-sm"
                                  disabled={busy}
                                  onClick={() => handleReactivateUser(u)}
                                >
                                  {u.account_status === 'LOCKED' ? 'Lift Lockout' : 'Reactivate'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'academics' && (
          <div className="stack-lg">
            <div className="pt-panel stack-md">
              <div className="row-center">
                <Building2 size={18} color="#7c4a24" />
                <h2 className="headline-sm" style={{ margin: 0 }}>Faculties ({faculties.length})</h2>
              </div>
              <form onSubmit={handleCreateFaculty} className="row-center" style={{ flexWrap: 'wrap', gap: 10 }}>
                <InputField label="Faculty Code" required value={facCode} onChange={(e) => setFacCode(e.target.value)} placeholder="e.g. FCE" />
                <InputField label="Faculty Name" required value={facName} onChange={(e) => setFacName(e.target.value)} placeholder="e.g. Computing & Engineering" />
                <Button type="submit" variant="primary" size="sm" loading={busy} style={{ marginTop: 18 }}>
                  <Plus size={14} /> Add Faculty
                </Button>
              </form>
              <div className="pt-table-wrap">
                <table className="pt-table">
                  <thead><tr><th>Code</th><th>Name</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {faculties.map((f) => (
                      <tr key={f.id}>
                        <td className="mono">{f.code}</td>
                        <td>{f.name}</td>
                        <td><span className={`pt-chip ${f.is_active ? 'pt-chip-green' : 'pt-chip-red'}`}>{f.is_active ? 'Active' : 'Inactive'}</span></td>
                        <td>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                const upd = await academicsService.updateFaculty(f.id, { is_active: !f.is_active });
                                setFaculties((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Failed to update faculty status.');
                              }
                            }}
                          >
                            {f.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pt-panel stack-md">
              <h2 className="headline-sm" style={{ margin: 0 }}>Departments ({departments.length})</h2>
              <form onSubmit={handleCreateDepartment} className="row-center" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="vt-field">
                  <label className="vt-label">Faculty <span style={{ color: '#b91c1c' }}>*</span></label>
                  <select className="vt-select" required value={deptFacId} onChange={(e) => setDeptFacId(e.target.value)}>
                    <option value="">Select Faculty</option>
                    {faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
                <InputField label="Dept Code" required value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="e.g. CSC" />
                <InputField label="Dept Name" required value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="e.g. Computer Science" />
                <Button type="submit" variant="primary" size="sm" loading={busy} style={{ marginTop: 18 }}>
                  <Plus size={14} /> Add Department
                </Button>
              </form>
              <div className="pt-table-wrap">
                <table className="pt-table">
                  <thead><tr><th>Code</th><th>Department</th><th>Faculty</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {departments.map((d) => (
                      <tr key={d.id}>
                        <td className="mono">{d.code}</td>
                        <td>{d.name}</td>
                        <td>{d.faculty_name}</td>
                        <td><span className={`pt-chip ${d.is_active ? 'pt-chip-green' : 'pt-chip-red'}`}>{d.is_active ? 'Active' : 'Inactive'}</span></td>
                        <td>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                const upd = await academicsService.updateDepartment(d.id, { is_active: !d.is_active });
                                setDepartments((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Failed to update department status.');
                              }
                            }}
                          >
                            {d.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pt-panel stack-md">
              <h2 className="headline-sm" style={{ margin: 0 }}>Degree Programmes ({programmes.length})</h2>
              <form onSubmit={handleCreateProgramme} className="row-center" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="vt-field">
                  <label className="vt-label">Department <span style={{ color: '#b91c1c' }}>*</span></label>
                  <select className="vt-select" required value={progDeptId} onChange={(e) => setProgDeptId(e.target.value)}>
                    <option value="">Select Department</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <InputField label="Degree Code" required value={progCode} onChange={(e) => setProgCode(e.target.value)} placeholder="e.g. BSC-CSC" />
                <InputField label="Programme Name" required value={progName} onChange={(e) => setProgName(e.target.value)} placeholder="e.g. B.Sc. Computer Science" />
                <Button type="submit" variant="primary" size="sm" loading={busy} style={{ marginTop: 18 }}>
                  <Plus size={14} /> Add Programme
                </Button>
              </form>
              <div className="pt-table-wrap">
                <table className="pt-table">
                  <thead><tr><th>Code</th><th>Programme</th><th>Department</th><th>Faculty</th><th>Status</th></tr></thead>
                  <tbody>
                    {programmes.map((p) => (
                      <tr key={p.id}>
                        <td className="mono">{p.degree_code}</td>
                        <td>{p.programme}</td>
                        <td>{p.department}</td>
                        <td>{p.faculty}</td>
                        <td><span className="pt-chip pt-chip-green">{p.is_active !== false ? 'Active' : 'Inactive'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="stack-lg">
            <div className="pt-panel pt-panel-wave stack-md">
              <div className="row-between">
                <h2 className="headline-sm" style={{ margin: 0 }}>Security Monitoring, Login Alerts &amp; Threat Telemetry</h2>
                <button type="button" className="pt-btn-cream pt-btn-sm" onClick={handleScheduleRotation}>
                  <RefreshCw size={14} /> Schedule Key Rotation
                </button>
              </div>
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
                    </tr>
                  </thead>
                  <tbody>
                    {alerts.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center' }}>No security alerts recorded.</td></tr>
                    ) : (
                      alerts.map((al) => (
                        <tr key={al.id}>
                          <td>
                            <span className={`pt-chip ${al.severity === 'HIGH' ? 'pt-chip-red' : 'pt-chip-amber'}`}>
                              {al.severity}
                            </span>
                          </td>
                          <td className="mono-sm">{al.category}</td>
                          <td style={{ fontWeight: 700 }}>{al.title}</td>
                          <td>{al.details}</td>
                          <td className="mono-sm">{al.ip_address || '—'}</td>
                          <td>{formatTimestamp(al.timestamp)}</td>
                        </tr>
                      ))
                    )}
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
                    {revocations.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center' }}>No revocation records.</td></tr>
                    ) : (
                      revocations.map((rev) => (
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
                                    setRevocations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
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
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <SecurityAccountPanel />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="stack-lg">
            <div className="pt-panel stack-md">
              <div className="row-center">
                <Settings size={18} color="#7c4a24" />
                <h2 className="headline-sm" style={{ margin: 0 }}>Institutional Security, Email Domain &amp; Matriculation Policy</h2>
              </div>
              <form onSubmit={handleSaveSettings} className="stack-md">
                <InputField
                  label="Allowed School Email Domains (comma-separated)"
                  value={domainsInput}
                  onChange={(e) => setDomainsInput(e.target.value)}
                  placeholder="university.edu.ng, student.university.edu.ng"
                />
                <InputField
                  label="Matriculation Number Validation Regex"
                  mono
                  value={matricPattern}
                  onChange={(e) => setMatricPattern(e.target.value)}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={enforceDomains} onChange={(e) => setEnforceDomains(e.target.checked)} />
                  <span>Enforce school email domains (personal Gmail/Yahoo addresses cannot be used as school email)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={requirePwdApproval} onChange={(e) => setRequirePwdApproval(e.target.checked)} />
                  <span>Require Super Admin approval for student password recovery requests</span>
                </label>
                <div>
                  <Button type="submit" variant="primary" loading={busy}>Save Institutional Policies</Button>
                </div>
              </form>
            </div>

            <div className="pt-panel pt-panel-wave stack-md">
              <div className="row-center">
                <Activity size={18} color="#7c4a24" />
                <h2 className="headline-sm" style={{ margin: 0 }}>Live System Evaluation Metrics</h2>
              </div>
              <div className="pt-table-wrap">
                <table className="pt-table">
                  <thead>
                    <tr><th>Metric</th><th>Current Database Value</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>Total Verification Checks</td><td className="tabular-nums">{metrics?.total_verifications ?? 0}</td></tr>
                    <tr><td>Valid Verification Outcomes</td><td className="tabular-nums">{metrics?.valid_verifications ?? 0}</td></tr>
                    <tr><td>Invalid / Tamper Rejected</td><td className="tabular-nums">{metrics?.invalid_verifications ?? 0}</td></tr>
                    <tr><td>Issued Signed Transcripts</td><td className="tabular-nums">{metrics?.issued_transcripts ?? 0}</td></tr>
                    <tr><td>Total Audit Ledger Events</td><td className="tabular-nums">{metrics?.total_audit_events ?? 0}</td></tr>
                    <tr><td>Audit Hash Chain Integrity</td><td>{metrics?.audit_chain_intact ? 'INTACT' : 'CHECK REQUIRED'}</td></tr>
                    <tr><td>Signing Key Status</td><td>{metrics?.signing_key_status ?? overview?.signing_key_status ?? 'ACTIVE'}</td></tr>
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
                    <th>Seq</th>
                    <th>Timestamp</th>
                    <th>Type</th>
                    <th>Actor</th>
                    <th>Target</th>
                    <th>Outcome</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((a) => (
                    <tr key={a.id}>
                      <td className="mono-sm">#{a.sequence}</td>
                      <td>{formatTimestamp(a.timestamp)}</td>
                      <td className="mono-sm">{a.event_type}</td>
                      <td>{a.actor_name}</td>
                      <td className="mono-sm">{a.target_ref}</td>
                      <td><span className="pt-chip pt-chip-tan">{a.outcome}</span></td>
                      <td>{a.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'transcripts' && (
          <div className="stack-lg">
            <div className="pt-panel stack-md">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div className="row-center" style={{ gap: 8 }}>
                  <FileText size={18} color="#7c4a24" />
                  <h2 className="headline-sm" style={{ margin: 0 }}>
                    Transcript Requests Management ({transcriptRequests.length})
                  </h2>
                </div>
                <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="vt-select"
                    style={{ width: 'auto' }}
                    value={trxStatusFilter}
                    onChange={(e) => setTrxStatusFilter(e.target.value)}
                    aria-label="Filter transcript requests by status"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="ACADEMIC_VERIFICATION">Academic Verification</option>
                    <option value="APPROVED">Approved</option>
                    <option value="GENERATED">Generated</option>
                    <option value="ISSUED">Issued</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="REVOKED">Revoked</option>
                  </select>
                  <button
                    type="button"
                    className="pt-btn-cream pt-btn-sm"
                    onClick={async () => {
                      try {
                        const [reqs, ov] = await Promise.all([
                          transcriptService.listRequests(),
                          adminAuditService.getOverview(),
                        ]);
                        setTranscriptRequests(reqs);
                        setOverview(ov);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Failed to refresh transcript requests.');
                      }
                    }}
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                </div>
              </div>

              {transcriptRequests.length === 0 ? (
                <p className="body-sm">No transcript requests have been submitted yet.</p>
              ) : (
                <div className="pt-split-even">
                  <div className="pt-table-wrap">
                    <table className="pt-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Student</th>
                          <th>Recipient</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transcriptRequests
                          .filter((r) => trxStatusFilter === 'ALL' || r.status === trxStatusFilter)
                          .filter((r) => {
                            const q = searchQuery.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              r.reference_code.toLowerCase().includes(q) ||
                              r.student_name.toLowerCase().includes(q) ||
                              r.matric_number.toLowerCase().includes(q) ||
                              r.recipient_organization.toLowerCase().includes(q)
                            );
                          })
                          .map((r) => (
                            <tr
                              key={r.id}
                              onClick={() => setSelectedRequest(r)}
                              style={{
                                cursor: 'pointer',
                                backgroundColor: selectedRequest?.id === r.id ? '#fbf4e8' : undefined,
                              }}
                            >
                              <td className="mono-sm" style={{ fontWeight: 700 }}>{r.reference_code}</td>
                              <td>
                                <div style={{ fontWeight: 600 }}>{r.student_name}</div>
                                <div className="body-sm" style={{ fontSize: 11 }}>{r.matric_number}</div>
                              </td>
                              <td>
                                <div>{r.recipient_organization}</div>
                                <div className="body-sm" style={{ fontSize: 11 }}>{r.purpose}</div>
                              </td>
                              <td>
                                <span
                                  className={`pt-chip ${
                                    r.status === 'ISSUED'
                                      ? 'pt-chip-green'
                                      : r.status === 'REJECTED' || r.status === 'REVOKED'
                                        ? 'pt-chip-red'
                                        : 'pt-chip-amber'
                                  }`}
                                >
                                  {r.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                  {selectedRequest && (
                    <div className="stack-md" style={{ padding: 16, border: '1px solid #eadfce', borderRadius: 12, background: '#fffcf8' }}>
                      <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div className="mono-sm" style={{ fontWeight: 700, color: '#7c4a24' }}>{selectedRequest.reference_code}</div>
                          <h3 className="headline-sm" style={{ margin: '2px 0 0' }}>{selectedRequest.student_name}</h3>
                          <div className="body-sm">{selectedRequest.matric_number} • {selectedRequest.programme}</div>
                        </div>
                        <span className="pt-chip pt-chip-tan">{selectedRequest.status}</span>
                      </div>

                      <div className="pt-kv-list">
                        <div className="pt-kv-item">
                          <span className="pt-kv-key">Recipient</span>
                          <span className="pt-kv-val">{selectedRequest.recipient_name} — {selectedRequest.recipient_organization}</span>
                        </div>
                        <div className="pt-kv-item">
                          <span className="pt-kv-key">Recipient Email &amp; Delivery</span>
                          <span className="pt-kv-val">{selectedRequest.recipient_email} ({selectedRequest.delivery_mode})</span>
                        </div>
                        <div className="pt-kv-item">
                          <span className="pt-kv-key">Purpose &amp; Submitted</span>
                          <span className="pt-kv-val">{selectedRequest.purpose} • {formatTimestamp(selectedRequest.submitted_at)}</span>
                        </div>
                        {selectedRequest.cgpa !== undefined && (
                          <div className="pt-kv-item">
                            <span className="pt-kv-key">Academic Standing</span>
                            <span className="pt-kv-val">CGPA {formatGpa(selectedRequest.cgpa)} ({selectedRequest.award_class || 'Verified'})</span>
                          </div>
                        )}
                      </div>

                      <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setTrxPreview(selectedRequest);
                            void academicsService.listResults(selectedRequest.student_id).then(setTrxResults).catch(() => setTrxResults([]));
                          }}
                        >
                          <Eye size={13} /> Preview
                        </Button>

                        {selectedRequest.status === 'SUBMITTED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={trxBusyId === selectedRequest.id}
                            onClick={async () => {
                              setTrxBusyId(selectedRequest.id);
                              try {
                                const upd = await transcriptService.startReview(selectedRequest.id);
                                setTranscriptRequests((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
                                setSelectedRequest(upd);
                                void adminAuditService.getOverview().then(setOverview);
                                window.dispatchEvent(new Event('vt:refresh-notifications'));
                                toast.success(`${upd.reference_code} moved to Under Review.`);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Unable to start review.');
                              } finally {
                                setTrxBusyId(null);
                              }
                            }}
                          >
                            Start Review
                          </Button>
                        )}

                        {['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION'].includes(selectedRequest.status) && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              loading={trxBusyId === selectedRequest.id}
                              onClick={async () => {
                                setTrxBusyId(selectedRequest.id);
                                try {
                                  const upd = await transcriptService.approve(
                                    selectedRequest.id,
                                    'Reviewed and approved by Super Administrator.'
                                  );
                                  setTranscriptRequests((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
                                  setSelectedRequest(upd);
                                  void adminAuditService.getOverview().then(setOverview);
                                  window.dispatchEvent(new Event('vt:refresh-notifications'));
                                  toast.success(`Approved ${upd.reference_code}.`);
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : 'Unable to approve request.');
                                } finally {
                                  setTrxBusyId(null);
                                }
                              }}
                            >
                              <CheckCircle2 size={13} /> Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={trxBusyId === selectedRequest.id}
                              onClick={() => {
                                setRejectTarget(selectedRequest);
                                setRejectReason('');
                              }}
                            >
                              <XCircle size={13} /> Reject
                            </Button>
                          </>
                        )}

                        {selectedRequest.status === 'APPROVED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={trxBusyId === selectedRequest.id}
                            onClick={async () => {
                              setTrxBusyId(selectedRequest.id);
                              try {
                                const upd = await transcriptService.generate(selectedRequest.id);
                                setTranscriptRequests((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
                                setSelectedRequest(upd);
                                void adminAuditService.getOverview().then(setOverview);
                                window.dispatchEvent(new Event('vt:refresh-notifications'));
                                toast.success(`Draft PDF generated for ${upd.reference_code}.`);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Unable to generate PDF.');
                              } finally {
                                setTrxBusyId(null);
                              }
                            }}
                          >
                            Generate Draft PDF
                          </Button>
                        )}

                        {(selectedRequest.status === 'APPROVED' || selectedRequest.status === 'GENERATED') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={trxBusyId === selectedRequest.id}
                            onClick={async () => {
                              setTrxBusyId(selectedRequest.id);
                              try {
                                const upd = await transcriptService.signAndIssue(selectedRequest.id);
                                setTranscriptRequests((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
                                setSelectedRequest(upd);
                                void adminAuditService.getOverview().then(setOverview);
                                window.dispatchEvent(new Event('vt:refresh-notifications'));
                                toast.success(`Signed and issued ${upd.reference_code}.`);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Unable to sign & issue.');
                              } finally {
                                setTrxBusyId(null);
                              }
                            }}
                          >
                            <Send size={13} /> Sign &amp; Issue
                          </Button>
                        )}

                        {selectedRequest.status === 'ISSUED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                const blob = await transcriptService.downloadPdf(selectedRequest.id);
                                triggerBlobDownload(blob, `${selectedRequest.reference_code}-signed.pdf`);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Download failed.');
                              }
                            }}
                          >
                            <Download size={13} /> Download PDF
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'help' && <HelpSupportPanel />}
      </TabStage>

      {/* Manage User Profile & Permissions Modal */}
      <Modal
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={`Manage User — ${manageTarget?.full_name || ''}`}
        size="lg"
      >
        {manageTarget && (
          <form onSubmit={handleSaveUser} className="stack-md">
            {tempPwBanner && (
              <Alert tone="warning" title="Generated Temporary Password (Copy Now)">
                <code className="mono-sm">{tempPwBanner}</code> — User can log in immediately with this password.
              </Alert>
            )}
            {(manageTarget.account_status === 'SUSPENDED' || !manageTarget.is_active) && (
              <Alert tone="error" title="Account Administratively Suspended">
                <div><strong>Reason:</strong> {manageTarget.suspension_reason || 'Suspended by administrator.'}</div>
                {manageTarget.suspended_at && (
                  <div><strong>Suspended At:</strong> {formatTimestamp(manageTarget.suspended_at)} {manageTarget.suspended_by_name ? `by ${manageTarget.suspended_by_name}` : ''}</div>
                )}
              </Alert>
            )}
            {manageTarget.account_status === 'LOCKED' && (
              <Alert tone="warning" title="Temporary Login Lockout Active">
                <div>Failed login attempts: {manageTarget.failed_login_attempts || 0}. Locked until {formatTimestamp(manageTarget.locked_until)}.</div>
              </Alert>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <InputField label="Full Name" required value={editName} onChange={(e) => setEditName(e.target.value)} />
              <InputField label="Personal Email" type="email" required value={editPersonalEmail} onChange={(e) => setEditPersonalEmail(e.target.value)} />
              <InputField label="School Email (Optional)" type="email" value={editSchoolEmail} onChange={(e) => setEditSchoolEmail(e.target.value)} />
              <div className="vt-field">
                <label className="vt-label" htmlFor="edit-role">Role <span style={{ color: '#b91c1c' }}>*</span></label>
                <select id="edit-role" className="vt-select" value={editRole} onChange={(e) => setEditRole(e.target.value as UserRole)}>
                  {ALL_ROLES.map((r) => <option key={r} value={r}>{formatRoleLabel(r)}</option>)}
                </select>
              </div>
              <InputField label="Faculty" value={editFaculty} onChange={(e) => setEditFaculty(e.target.value)} />
              <InputField label="Department" value={editDept} onChange={(e) => setEditDept(e.target.value)} />
              {editRole === 'STUDENT' ? (
                <>
                  <InputField label="Matriculation Number" mono value={editMatric} onChange={(e) => setEditMatric(e.target.value)} />
                  <InputField label="Academic Programme" value={editProg} onChange={(e) => setEditProg(e.target.value)} />
                  <InputField label="Academic Level" type="number" value={editLevel} onChange={(e) => setEditLevel(e.target.value)} />
                </>
              ) : (
                <InputField label="Staff ID" mono value={editStaffId} onChange={(e) => setEditStaffId(e.target.value)} />
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
              <span>Account Active (uncheck to suspend access)</span>
            </label>

            {manageActivity.length > 0 && (
              <div className="stack-sm" style={{ maxHeight: 140, overflowY: 'auto', borderTop: '1px solid #eadbc8', paddingTop: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 12 }}>Recent Account Activity</div>
                {manageActivity.slice(0, 5).map((ev) => (
                  <div key={ev.id} className="body-sm" style={{ fontSize: 11.5 }}>
                    • {formatTimestamp(ev.timestamp)} — {ev.event_type} ({ev.outcome}): {ev.details}
                  </div>
                ))}
              </div>
            )}

            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8, borderTop: '1px solid #eadbc8', paddingTop: 10 }}>
              <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={handleAdminResetPassword}>
                  <KeyRound size={14} /> Reset Password
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => handleResetMfa(manageTarget)}>
                  <Lock size={14} /> Reset MFA QR
                </Button>
                {(manageTarget.account_status === 'SUSPENDED' || !manageTarget.is_active || manageTarget.account_status === 'LOCKED') ? (
                  <Button type="button" variant="primary" size="sm" disabled={busy} onClick={() => handleReactivateUser(manageTarget)}>
                    {manageTarget.account_status === 'LOCKED' ? 'Lift Lockout' : 'Reactivate Account'}
                  </Button>
                ) : (
                  <Button type="button" variant="danger" size="sm" disabled={busy} onClick={() => setSuspendTarget(manageTarget)}>
                    Suspend Account
                  </Button>
                )}
              </div>
              <div className="row-center" style={{ gap: 8 }}>
                <Button type="button" variant="outline" onClick={() => setManageTarget(null)}>Cancel</Button>
                <Button type="submit" variant="primary" loading={busy}>Save Changes</Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Authenticator MFA Reset / QR Setup Modal */}
      <Modal open={Boolean(mfaSetup)} onClose={() => setMfaSetup(null)} title="Authenticator MFA Setup">
        {mfaSetup && (
          <div className="stack-md">
            <p className="body-sm">
              Share this authenticator setup with <strong>{mfaSetup.full_name}</strong> ({mfaSetup.email}).
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 16, background: '#faf6f0', borderRadius: 12, border: '1px solid #e5d5c3' }}>
              <TranscriptQRCode value={mfaSetup.otpauth_uri} size={172} label={`MFA QR Code for ${mfaSetup.email}`} />
              <div className="mono-sm" style={{ marginTop: 10, userSelect: 'all' }}>{mfaSetup.mfa_secret}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <Button type="button" variant="primary" onClick={() => setMfaSetup(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Create User Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Institutional Account" size="lg">
        <form onSubmit={handleCreateUser} className="stack-md">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <InputField label="Full Name" required value={newName} onChange={(e) => setNewName(e.target.value)} />
            <InputField label="Personal Email" type="email" required value={newPersonalEmail} onChange={(e) => setNewPersonalEmail(e.target.value)} />
            <InputField label="School Email (Optional)" type="email" value={newSchoolEmail} onChange={(e) => setNewSchoolEmail(e.target.value)} />
            <div className="vt-field">
              <label className="vt-label" htmlFor="new-role">Assigned Institutional Role <span style={{ color: '#b91c1c' }}>*</span></label>
              <select id="new-role" className="vt-select" value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
                {ALL_ROLES.map((r) => <option key={r} value={r}>{formatRoleLabel(r)}</option>)}
              </select>
            </div>
            <InputField label="Faculty" value={newFaculty} onChange={(e) => setNewFaculty(e.target.value)} />
            <InputField label="Department" required value={newDept} onChange={(e) => setNewDept(e.target.value)} />
            {newRole === 'STUDENT' ? (
              <>
                <InputField label="Matriculation Number" mono required value={newMatric} onChange={(e) => setNewMatric(e.target.value)} />
                <InputField label="Academic Programme" value={newProg} onChange={(e) => setNewProg(e.target.value)} />
                <InputField label="Academic Level" type="number" value={newLevel} onChange={(e) => setNewLevel(e.target.value)} />
              </>
            ) : (
              <InputField label="Staff Identification Number" mono value={newStaffId} onChange={(e) => setNewStaffId(e.target.value)} />
            )}
          </div>

          {newRole === 'SUPER_ADMIN' ? (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={genPassword} onChange={(e) => setGenPassword(e.target.checked)} />
                <span>Auto-generate a strong initial password</span>
              </label>
              {!genPassword && (
                <InputField
                  label="Initial Password"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              )}
            </>
          ) : (
            <Alert tone="info">
              {newRole === 'STUDENT'
                ? 'The student initial password will be student. A welcome email will be sent to the personal email and school email if entered. The student must change the password at first login.'
                : 'The staff initial password will be staff plus three random digits. A welcome email will be sent to the personal email and school email if entered. The staff member must change the password and set up MFA at first login.'}
            </Alert>
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={newActive} onChange={(e) => setNewActive(e.target.checked)} />
            <span>Account Active</span>
          </label>

          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>Provision Account</Button>
          </div>
        </form>
      </Modal>

      {/* Generated Credentials Modal */}
      <Modal open={Boolean(createdCreds)} onClose={() => setCreatedCreds(null)} title="Account Provisioned: Initial Credentials">
        {createdCreds && (
          <div className="stack-md">
            <Alert tone="success">
              Account is active and ready for immediate login using personal email, school email, matriculation number, or staff ID with the initial password below.
            </Alert>
            {createdCreds.email_sent ? (
              <Alert tone="success">Welcome email sent with the login link and initial password.</Alert>
            ) : (
              <Alert tone="warning">
                {createdCreds.email_warning || 'The welcome email was not sent. Give the initial password to the user privately.'}
              </Alert>
            )}
            <div><strong>Personal Email:</strong> <span className="mono">{createdCreds.personal_email}</span></div>
            {createdCreds.school_email && (
              <div><strong>School Email:</strong> <span className="mono">{createdCreds.school_email}</span></div>
            )}
            {createdCreds.matric_number && (
              <div><strong>Matriculation Number:</strong> <span className="mono">{createdCreds.matric_number}</span></div>
            )}
            {createdCreds.staff_id && (
              <div><strong>Staff ID:</strong> <span className="mono">{createdCreds.staff_id}</span></div>
            )}
            <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
              <strong>Initial Password:</strong>
              <code className="mono" style={{ padding: '4px 8px', background: '#faf4ea', borderRadius: 6 }}>{createdCreds.password}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard?.writeText(createdCreds.password);
                    toast.success('Initial password copied.');
                  } catch {
                    toast.error('Unable to copy password.');
                  }
                }}
              >
                Copy Password
              </Button>
            </div>
            <div style={{ textAlign: 'right' }}>
              <Button type="button" variant="primary" onClick={() => setCreatedCreds(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Suspend Account Modal */}
      <Modal open={Boolean(suspendTarget)} onClose={() => setSuspendTarget(null)} title={`Suspend Account — ${suspendTarget?.full_name || ''}`}>
        <form onSubmit={handleSuspendUser} className="stack-md">
          <Alert tone="warning">
            Suspending this account will immediately block sign-in until an administrator reactivates it.
          </Alert>
          <InputField
            label="Reason for Suspension"
            required
            placeholder="e.g. Policy review or unauthorized access investigation"
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setSuspendTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={busy}>Confirm Suspension</Button>
          </div>
        </form>
      </Modal>

      {/* Password Change Request Review Modal */}
      <Modal open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} title="Review Password Change Request">
        {reviewTarget && (
          <div className="stack-md">
            <div className="body-sm">
              <strong>User:</strong> {reviewTarget.user_name} ({reviewTarget.user_email})<br />
              <strong>Reason:</strong> {reviewTarget.reason}
            </div>
            <InputField
              label="Review Notes"
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Optional approval or rejection notes"
            />
            <div className="row-between">
              <Button type="button" variant="danger" loading={busy} onClick={() => handleReviewPwdRequest('REJECTED')}>
                Reject
              </Button>
              <Button type="button" variant="primary" loading={busy} onClick={() => handleReviewPwdRequest('APPROVED')}>
                Approve &amp; Send Reset Link
              </Button>
            </div>
          </div>
        )}
      </Modal>
      {/* Reject Transcript Request Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Transcript Request — ${rejectTarget?.reference_code || ''}`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rejectTarget) return;
            setTrxBusyId(rejectTarget.id);
            try {
              const upd = await transcriptService.reject(rejectTarget.id, rejectReason.trim() || 'Returned by administrator.');
              setTranscriptRequests((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
              if (selectedRequest?.id === upd.id) setSelectedRequest(upd);
              void adminAuditService.getOverview().then(setOverview);
              window.dispatchEvent(new Event('vt:refresh-notifications'));
              toast.success(`Rejected ${upd.reference_code}.`);
              setRejectTarget(null);
              setRejectReason('');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Unable to reject request.');
            } finally {
              setTrxBusyId(null);
            }
          }}
          className="stack-md"
        >
          <InputField
            label="Reason for Rejection"
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Explain why this request is returned or rejected"
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={Boolean(trxBusyId)}>Confirm Rejection</Button>
          </div>
        </form>
      </Modal>

      <TranscriptPreviewModal
        open={Boolean(trxPreview)}
        onClose={() => setTrxPreview(null)}
        transcript={trxPreview}
        results={trxResults}
      />
    </PortalShell>
  );
};
