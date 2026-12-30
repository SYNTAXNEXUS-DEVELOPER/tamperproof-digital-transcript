import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckSquare,
  Clock,
  Eye,
  Flag,
  Lock,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { DocumentScanIcon, MotionItem, MotionStagger, TabStage } from '../../motion';
import {
  academicsService,
  revocationService,
  signingService,
  studentService,
  transcriptService,
  verificationService,
} from '../../api/services';
import { HelpSupportPanel } from '../../components/HelpSupportPanel';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  RevocationRecord,
  SigningServiceStatus,
  StudentProfile,
  StudentResult,
  TranscriptRequest,
  VerificationLogEntry,
} from '../../types';
import { formatDate, formatGpa, formatTimestamp } from '../../utils/format';
import { SigningControlPanel } from './SigningControlPanel';

type RegistryTab = 'dashboard' | 'signing' | 'issued' | 'students' | 'verifications' | 'help';
type QueueFilter = 'all' | 'new' | 'audit' | 'sign';

const NAV_TABS: PortalNavTab[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'signing', label: 'Signing & Issuance' },
  { id: 'issued', label: 'Issued & Revocations' },
  { id: 'students', label: 'Students & Records' },
  { id: 'verifications', label: 'Verification Logs' },
  { id: 'help', label: 'Help & Support' },
];

export const RegistryDashboard: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as RegistryTab | null;
  const [activeTab, setActiveTab] = useState<RegistryTab>(
    urlTab && NAV_TABS.some((t) => t.id === urlTab) ? urlTab : 'dashboard'
  );

  useEffect(() => {
    if (urlTab && NAV_TABS.some((t) => t.id === urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (tabId: string) => {
    const next = tabId as RegistryTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'help') nextParams.delete('ticket');
    setSearchParams(nextParams, { replace: true });
  };
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [studentQuery, setStudentQuery] = useState('');

  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [signingStatus, setSigningStatus] = useState<SigningServiceStatus | null>(null);
  const [revocations, setRevocations] = useState<RevocationRecord[]>([]);
  const [verificationLogs, setVerificationLogs] = useState<VerificationLogEntry[]>([]);
  const [inspectStudent, setInspectStudent] = useState<StudentProfile | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<TranscriptRequest | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [flagTarget, setFlagTarget] = useState<TranscriptRequest | null>(null);
  const [flagReason, setFlagReason] = useState('');
  const [replaceTarget, setReplaceTarget] = useState<TranscriptRequest | null>(null);
  const [replaceReason, setReplaceReason] = useState('');

  useEffect(() => {
    Promise.all([
      transcriptService.listRequests(),
      studentService.listStudents(),
      academicsService.listResults(),
      signingService.getStatus(),
      revocationService.listRevocations(),
      verificationService.listVerificationLogs(),
    ])
      .then(([reqs, stus, res, sig, revs, vlogs]) => {
        setRequests(reqs);
        setStudents(stus);
        setResults(res);
        setSigningStatus(sig);
        setRevocations(revs);
        setVerificationLogs(vlogs);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Failed to load registry workspace.')
      );
  }, [toast]);

  const updateRequestInState = (updated: TranscriptRequest, msg: string) => {
    setRequests((prev) => {
      const exists = prev.some((r) => r.id === updated.id);
      return exists ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated, ...prev];
    });
    toast.success(msg);
  };

  const runItemAction = async (
    id: string,
    fn: (targetId: string) => Promise<TranscriptRequest>,
    label: string
  ) => {
    setBusyId(id);
    try {
      const updated = await fn(id);
      updateRequestInState(updated, `${updated.reference_code}: ${label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const incomingList = requests.filter((r) => r.status === 'SUBMITTED');
  const underVerificationList = requests.filter(
    (r) => r.status === 'UNDER_REVIEW' || r.status === 'ACADEMIC_VERIFICATION'
  );
  const readyToSignList = requests.filter(
    (r) => r.status === 'APPROVED' || r.status === 'GENERATED'
  );
  const generatedReadyList = requests.filter((r) => r.status === 'GENERATED');
  const issuedList = requests.filter((r) => r.status === 'ISSUED');

  const pendingRevocationIds = new Set(
    revocations.filter((rev) => rev.status === 'PENDING_SECOND_APPROVAL').map((rev) => rev.transcript_id)
  );
  const auditQueueCount = requests.filter(
    (r) => r.status === 'UNDER_REVIEW' || r.status === 'ACADEMIC_VERIFICATION' || r.status === 'REJECTED'
  ).length;

  const activeQueue = requests
    .filter((r) => r.status !== 'ISSUED' && r.status !== 'REVOKED' && r.status !== 'CANCELLED')
    .filter((r) => {
      if (queueFilter === 'new') return r.status === 'SUBMITTED';
      if (queueFilter === 'audit')
        return r.status === 'UNDER_REVIEW' || r.status === 'ACADEMIC_VERIFICATION' || r.status === 'REJECTED';
      if (queueFilter === 'sign') return r.status === 'APPROVED' || r.status === 'GENERATED';
      return true;
    })
    .filter((r) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        r.reference_code.toLowerCase().includes(q) ||
        r.student_name.toLowerCase().includes(q) ||
        r.matric_number.toLowerCase().includes(q)
      );
    });

  const handleBatchVerify = async () => {
    if (incomingList.length === 0) return;
    setBusyId('batch');
    try {
      for (const req of incomingList) {
        const updated = await transcriptService.verifyRecords(req.id);
        setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      }
      toast.success(`Verified ${incomingList.length} incoming request(s) and routed to HOD / Approver.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Batch verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchSign = async () => {
    if (generatedReadyList.length === 0) {
      toast.error('Generate draft PDFs first before batch signing.');
      return;
    }
    setBusyId('batch-sign');
    try {
      for (const req of generatedReadyList) {
        const updated = await transcriptService.signAndIssue(req.id);
        setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      }
      toast.success(`Digitally signed and issued ${generatedReadyList.length} transcript(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Batch signing failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setBusyId(revokeTarget.id);
    try {
      const created = await revocationService.initiateRevocation(
        revokeTarget.id,
        revokeReason,
        user?.full_name || 'Registry Officer'
      );
      setRevocations((prev) => [created, ...prev]);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === revokeTarget.id ? { ...r, revocation_pending: true } : r
        )
      );
      toast.success(
        `Revocation initiated for ${revokeTarget.reference_code}. Awaiting second authorised officer co-approval.`
      );
      setRevokeTarget(null);
      setRevokeReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Revocation initiation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleFlagConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagTarget) return;
    setBusyId(flagTarget.id);
    try {
      const updated = await transcriptService.flag(flagTarget.id, flagReason);
      updateRequestInState(updated, `Request ${updated.reference_code} flagged for department review.`);
      setFlagTarget(null);
      setFlagReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Flagging failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget) return;
    setBusyId(replaceTarget.id);
    try {
      const created = await transcriptService.replace(replaceTarget.id, replaceReason);
      setRequests((prev) => [
        created,
        ...prev.map((r) => (r.id === replaceTarget.id && r.status === 'ISSUED' ? { ...r, status: 'REVOKED' as const } : r)),
      ]);
      toast.success(`Replacement version ${created.reference_code} (v${created.version}) created.`);
      setReplaceTarget(null);
      setReplaceReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Replacement failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PortalShell
      portalSubtitle="Registry Operations"
      roleTitle="Senior Registry Officer (Records)"
      tabs={NAV_TABS}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      notificationCount={incomingList.length + readyToSignList.length}
      notifications={[
        {
          title: `${incomingList.length} Incoming Transcript Requests`,
          body: 'New student applications awaiting academic record verification.',
          tone: 'amber',
        },
        {
          title: `${readyToSignList.length} Approved Transcripts Ready for Signing`,
          body: 'Authorized by HOD / Approver and queued for PAdES signature.',
          tone: 'green',
        },
      ]}
    >
      <TabStage activeKey={activeTab} order={NAV_TABS.map((t) => t.id)}>
      {activeTab === 'dashboard' && (
        <>
          <div className="pt-hero-split">
            <div className="stack-sm">
              <span className="pt-eyebrow" style={{ alignSelf: 'flex-start' }}>
                <DocumentScanIcon size={13} />
                <span>Registry Operations • Transcript Processing Portal</span>
              </span>
              <h1 className="pt-serif-title">Registry Operations Dashboard</h1>
              <p className="pt-hero-desc">
                Manage incoming transcript requests, verify academic records, and dispatch certified documents for digital signing.
              </p>
            </div>

            <div className="pt-search-pill">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search Requests (Matric / Request ID)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search transcript requests"
              />
            </div>
          </div>

          {/* 4 KPI Cards */}
          <MotionStagger className="pt-kpi-grid-4" gap={0.07}>
            <MotionItem className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Incoming Queue</span></div>
              <div className="pt-kpi-value">{incomingList.length}</div>
              <div className="pt-kpi-sub">New requests pending review</div>
              <span className="pt-chip pt-chip-amber">
                <Clock size={11} /> Action Required
              </span>
            </MotionItem>

            <MotionItem className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Under Verification</span></div>
              <div className="pt-kpi-value">{underVerificationList.length}</div>
              <div className="pt-kpi-sub">Academic record cross-checks</div>
              <span className="pt-chip pt-chip-blue">● Record Audit</span>
            </MotionItem>

            <MotionItem className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Awaiting Signature</span></div>
              <div className="pt-kpi-value">{readyToSignList.length}</div>
              <div className="pt-kpi-sub">Approved by HOD / Approver, queueing for seal</div>
              <span className="pt-chip pt-chip-tan"><Lock size={11} /> Ready for Sign</span>
            </MotionItem>

            <MotionItem className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Issued Transcripts</span></div>
              <div className="pt-kpi-value">{issuedList.length}</div>
              <div className="pt-kpi-sub">Digitally signed &amp; QR-certified</div>
              <span className="pt-chip pt-chip-green">
                <Check size={11} /> Completed
              </span>
            </MotionItem>
          </MotionStagger>

          {/* Main Split */}
          <div className="pt-split-main">
            <div>
              <div className="pt-section-label">Active Processing Queue</div>
              <div className="pt-panel pt-panel-wave stack-md">
                <div className="pt-subtabs">
                  <button
                    type="button"
                    className={`pt-subtab ${queueFilter === 'all' ? 'pt-subtab-active' : ''}`}
                    onClick={() => setQueueFilter('all')}
                  >
                    All Requests ({requests.filter((r) => r.status !== 'ISSUED' && r.status !== 'REVOKED' && r.status !== 'CANCELLED').length})
                  </button>
                  <button
                    type="button"
                    className={`pt-subtab ${queueFilter === 'new' ? 'pt-subtab-active' : ''}`}
                    onClick={() => setQueueFilter('new')}
                  >
                    New ({incomingList.length})
                  </button>
                  <button
                    type="button"
                    className={`pt-subtab ${queueFilter === 'audit' ? 'pt-subtab-active' : ''}`}
                    onClick={() => setQueueFilter('audit')}
                  >
                    Records Audit ({auditQueueCount})
                  </button>
                  <button
                    type="button"
                    className={`pt-subtab ${queueFilter === 'sign' ? 'pt-subtab-active' : ''}`}
                    onClick={() => setQueueFilter('sign')}
                  >
                    Ready to Sign ({readyToSignList.length})
                  </button>
                </div>

                <div className="pt-table-wrap">
                  <table className="pt-table">
                    <thead>
                      <tr>
                        <th>Request ID</th>
                        <th>Student / Matric</th>
                        <th>Program</th>
                        <th>Date Submitted</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeQueue.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#6e5f52' }}>
                            No requests match this filter.
                          </td>
                        </tr>
                      ) : (
                        activeQueue.map((r) => (
                          <tr key={r.id}>
                            <td className="mono" style={{ fontWeight: 700 }}>#{r.reference_code}</td>
                            <td>
                              <div style={{ fontWeight: 700 }}>{r.student_name}</div>
                              <div className="mono-sm" style={{ color: '#6e5f52' }}>{r.matric_number}</div>
                            </td>
                            <td>{r.programme}</td>
                            <td>{formatDate(r.submitted_at)}</td>
                            <td>
                              {r.status === 'SUBMITTED' && (
                                <span style={{ fontWeight: 700, color: '#4b3d32' }}>● Awaiting Record Check</span>
                              )}
                              {r.status === 'UNDER_REVIEW' && (
                                <span style={{ fontWeight: 700, color: '#92400e' }}>● Under Registry Review</span>
                              )}
                              {r.status === 'ACADEMIC_VERIFICATION' && (
                                <span style={{ fontWeight: 700, color: '#166534' }}>● Verified — Awaiting HOD</span>
                              )}
                              {r.status === 'APPROVED' && (
                                <span style={{ fontWeight: 700, color: '#92400e' }}>● Approved — Generate Draft</span>
                              )}
                              {r.status === 'GENERATED' && (
                                <span style={{ fontWeight: 700, color: '#7c4a24' }}>● Draft Ready — Ready to Sign</span>
                              )}
                              {r.status === 'REJECTED' && (
                                <span style={{ fontWeight: 700, color: '#991b1b' }}>⚠ Discrepancy — Flagged</span>
                              )}
                              {r.approved_results_count === 0 && (
                                <div style={{ fontSize: 11, color: '#b45309', marginTop: 2, fontWeight: 600 }}>
                                  ⚠ {(r.pending_results_count ?? 0) > 0
                                    ? `${r.pending_results_count} result(s) awaiting Exam Officer verification`
                                    : 'No verified course results (Exam Officer)'}
                                </div>
                              )}
                            </td>
                            <td>
                              <div className="row-center" style={{ gap: 6 }}>
                                {r.status === 'SUBMITTED' && (
                                  <button
                                    type="button"
                                    className="pt-btn-bronze pt-btn-sm"
                                    disabled={busyId === r.id}
                                    onClick={() =>
                                      runItemAction(r.id, transcriptService.startReview, 'Record check started')
                                    }
                                  >
                                    Review Record
                                  </button>
                                )}
                                {r.status === 'UNDER_REVIEW' && (
                                  <button
                                    type="button"
                                    className="pt-btn-cream pt-btn-sm"
                                    disabled={busyId === r.id}
                                    onClick={() =>
                                      runItemAction(r.id, transcriptService.verifyRecords, 'Routed to HOD / Approver')
                                    }
                                  >
                                    Route to HOD
                                  </button>
                                )}
                                {r.status === 'APPROVED' && (
                                  <button
                                    type="button"
                                    className="pt-btn-cream pt-btn-sm"
                                    disabled={busyId === r.id}
                                    onClick={() =>
                                      runItemAction(r.id, transcriptService.generate, 'Draft PDF generated — ready to sign')
                                    }
                                  >
                                    Generate Draft
                                  </button>
                                )}
                                {r.status === 'GENERATED' && (
                                  <button
                                    type="button"
                                    className="pt-btn-bronze pt-btn-sm"
                                    disabled={busyId === r.id}
                                    onClick={() =>
                                      runItemAction(r.id, transcriptService.signAndIssue, 'Signed & issued')
                                    }
                                  >
                                    Sign &amp; Issue
                                  </button>
                                )}
                                {r.status === 'REJECTED' && (
                                  <button
                                    type="button"
                                    className="pt-btn-cream pt-btn-sm"
                                    onClick={() => setPreviewItem(r)}
                                  >
                                    Review Flag
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="pt-btn-cream pt-btn-sm"
                                  onClick={() => setPreviewItem(r)}
                                  title="Preview draft"
                                >
                                  <Eye size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right: Operations & System Status */}
            <div>
              <div className="pt-section-label">Operations &amp; System Status</div>
              <div className="pt-panel stack-md">
                <div className="stack-sm">
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Registry Quick Actions</div>
                  <button
                    type="button"
                    className="pt-btn-cream"
                    style={{ width: '100%' }}
                    disabled={busyId === 'batch' || incomingList.length === 0}
                    onClick={handleBatchVerify}
                  >
                    <CheckSquare size={14} />
                    <span>Batch Verify Records ({incomingList.length})</span>
                  </button>
                  <button
                    type="button"
                    className="pt-btn-cream"
                    style={{ width: '100%' }}
                    onClick={() => setActiveTab('signing')}
                  >
                    <Send size={14} />
                    <span>Dispatch Approved to Signing Service</span>
                  </button>
                  <button
                    type="button"
                    className="pt-btn-cream"
                    style={{ width: '100%' }}
                    disabled={!activeQueue[0]}
                    onClick={() => activeQueue[0] && setFlagTarget(activeQueue[0])}
                  >
                    <Flag size={14} />
                    <span>Flag Record for Department Review</span>
                  </button>
                </div>

                <div style={{ paddingTop: 10, borderTop: '1px solid #efe6da' }} className="pt-kv-list">
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Signing Service Health</div>
                  <div className="pt-kv-item">
                    <span className="pt-kv-key">Status</span>
                    <span style={{ color: '#166534', fontWeight: 700, fontSize: 12.5 }}>
                      ✓ {signingStatus?.service_status === 'OPERATIONAL' ? 'Connected & Operational' : 'Active'}
                    </span>
                  </div>
                  <div className="pt-kv-item">
                    <span className="pt-kv-key">Key Status</span>
                    <span className="pt-kv-val">Institutional Cryptographic Certificate Active</span>
                  </div>
                  <div className="pt-kv-item">
                    <span className="pt-kv-key">HSM Queue Load</span>
                    <span className="pt-kv-val">Optimal (automated PAdES)</span>
                  </div>
                </div>

                <div style={{ paddingTop: 10, borderTop: '1px solid #efe6da' }} className="stack-sm">
                  <div style={{ fontWeight: 700, fontSize: 14 }}>Recent Dispatches</div>
                  {issuedList.slice(0, 3).map((item) => (
                    <div key={item.id} style={{ fontSize: 12, color: '#3b2c1e' }}>
                      <span style={{ color: '#166534', fontWeight: 700 }}>✓</span>{' '}
                      <span className="mono-sm">{item.reference_code}</span> issued to {item.student_name}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-notice-bar">
            <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
            <span>
              <strong>Security &amp; Compliance Notice:</strong> All registry operations, transcript reviews, and routing actions are cryptographically logged in the tamper-evident audit ledger.
            </span>
          </div>
        </>
      )}

      {activeTab === 'signing' && (
        <SigningControlPanel
          status={signingStatus}
          transcripts={requests}
          busy={Boolean(busyId)}
          onGenerateOne={async (id) =>
            runItemAction(id, transcriptService.generate, 'Draft PDF generated — ready to sign')
          }
          onSignOne={async (id) =>
            runItemAction(id, transcriptService.signAndIssue, 'PAdES signature applied & issued')
          }
          onBatchSign={handleBatchSign}
          onRevokeRequest={(trx) => setRevokeTarget(trx)}
        />
      )}

      {activeTab === 'issued' && (
        <div className="stack-lg">
          <div className="pt-panel stack-md">
            <h2 className="headline-sm">Issued Transcripts, Version Chain &amp; Replacements</h2>
            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Transcript ID</th>
                    <th>Student</th>
                    <th>Version</th>
                    <th>SHA-256 Fingerprint</th>
                    <th>Issued Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {requests
                    .filter((r) => r.status === 'ISSUED' || r.status === 'REVOKED')
                    .map((r) => (
                      <tr key={r.id}>
                        <td className="mono" style={{ fontWeight: 700 }}>{r.reference_code}</td>
                        <td>{r.student_name} ({r.matric_number})</td>
                        <td className="tabular-nums">v{r.version}</td>
                        <td className="mono-sm">
                          {r.sha256_hash ? `${r.sha256_hash.slice(0, 14)}…` : 'Verified PAdES'}
                        </td>
                        <td>{formatDate(r.issued_at)}</td>
                        <td>
                          {r.revocation_pending || pendingRevocationIds.has(r.id) ? (
                            <span className="pt-chip pt-chip-amber">Pending 2nd Approval</span>
                          ) : r.status === 'ISSUED' ? (
                            <span className="pt-chip pt-chip-green">Issued</span>
                          ) : (
                            <span className="pt-chip pt-chip-red">Revoked</span>
                          )}
                        </td>
                        <td>
                          <div className="row-center" style={{ gap: 6 }}>
                            <button type="button" className="pt-btn-cream pt-btn-sm" onClick={() => setPreviewItem(r)}>
                              <Eye size={13} /> Preview
                            </button>
                            {r.status === 'ISSUED' && !r.revocation_pending && !pendingRevocationIds.has(r.id) && (
                              <button type="button" className="pt-btn-red-outline pt-btn-sm" onClick={() => setRevokeTarget(r)}>
                                Initiate Revocation
                              </button>
                            )}
                            {(r.status === 'REVOKED' || r.status === 'ISSUED') && (
                              <button
                                type="button"
                                className="pt-btn-bronze pt-btn-sm"
                                disabled={busyId === r.id}
                                onClick={() => setReplaceTarget(r)}
                              >
                                <RefreshCw size={13} /> Replace (New Version)
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pt-panel stack-md">
            <h2 className="headline-sm">Dual-Control Revocation Register</h2>
            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Transcript</th>
                    <th>Student</th>
                    <th>Reason</th>
                    <th>Initiated By</th>
                    <th>Second Approver</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {revocations.map((rev) => (
                    <tr key={rev.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{rev.transcript_ref} (v{rev.version})</td>
                      <td>{rev.student_name}</td>
                      <td>{rev.reason}</td>
                      <td>{rev.initiated_by}</td>
                      <td>{rev.approved_by || 'Awaiting HOD / Admin'}</td>
                      <td>
                        {rev.status === 'REVOKED' ? (
                          <span className="pt-chip pt-chip-red">Revoked</span>
                        ) : (
                          <span className="pt-chip pt-chip-amber">Pending Co-Approval</span>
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

      {activeTab === 'students' && (
        <div className="pt-panel stack-md">
          <div className="row-between">
            <h2 className="headline-sm">Student Academic Directory &amp; Record Inspection</h2>
            <div className="pt-search-pill">
              <Search size={15} />
              <input
                type="text"
                placeholder="Filter by Name or Matriculation No..."
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Matriculation No.</th>
                  <th>Student Name</th>
                  <th>Department</th>
                  <th>Programme</th>
                  <th style={{ textAlign: 'right' }}>CGPA</th>
                  <th>Standing</th>
                  <th>Record</th>
                </tr>
              </thead>
              <tbody>
                {students
                  .filter((s) => {
                    const q = studentQuery.trim().toLowerCase();
                    return !q || s.full_name.toLowerCase().includes(q) || s.matric_number.toLowerCase().includes(q);
                  })
                  .map((s) => (
                    <tr key={s.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{s.matric_number}</td>
                      <td>{s.full_name}</td>
                      <td>{s.department}</td>
                      <td>{s.programme}</td>
                      <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {formatGpa(s.cgpa, s.gpa_scale)}
                      </td>
                      <td>{s.standing}</td>
                      <td>
                        <button
                          type="button"
                          className="pt-btn-cream pt-btn-sm"
                          onClick={() => setInspectStudent(s)}
                        >
                          <Eye size={13} /> View Academic Record
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'verifications' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Public Verification Activity Logs</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Transcript Ref</th>
                  <th>Verification ID</th>
                  <th>Method</th>
                  <th>Requester IP</th>
                  <th>Outcome</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {verificationLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatTimestamp(log.timestamp)}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{log.transcript_ref}</td>
                    <td className="mono-sm">{log.verification_id.slice(0, 16)}…</td>
                    <td>{log.method === 'PDF_UPLOAD' ? 'PDF Signature Check' : 'QR / ID Lookup'}</td>
                    <td className="mono-sm">{log.ip_masked}</td>
                    <td>
                      <span
                        className={`pt-chip ${
                          log.outcome === 'VALID'
                            ? 'pt-chip-green'
                            : log.outcome === 'PENDING'
                              ? 'pt-chip-amber'
                              : 'pt-chip-red'
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </td>
                    <td>{log.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'help' && <HelpSupportPanel />}
      </TabStage>

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />

      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={`Initiate Dual-Control Revocation — ${revokeTarget?.reference_code}`}
      >
        <form onSubmit={handleRevokeConfirm} className="stack-md">
          <Alert tone="warning">
            Dual authorization required: Initiating revocation logs your reason and routes the request to a second authorised officer (HOD / Authorized Approver or Super Administrator) to finalize revocation.
          </Alert>
          <InputField
            label="Official Revocation Reason"
            required
            placeholder="e.g. Superseded by corrected course unit entry..."
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busyId === revokeTarget?.id}>
              Submit for Co-Approval
            </Button>
          </div>
        </form>
      </Modal>

      {/* Student Academic Record Drill-Down Modal */}
      <Modal
        open={Boolean(inspectStudent)}
        onClose={() => setInspectStudent(null)}
        title={`Academic Record — ${inspectStudent?.full_name || ''} (${inspectStudent?.matric_number || ''})`}
        size="lg"
      >
        {inspectStudent && (
          <div className="stack-md">
            <div className="grid-12" style={{ gap: 10 }}>
              <div className="col-span-4">
                <div className="pt-kv-key">Programme</div>
                <div className="pt-kv-val">{inspectStudent.programme}</div>
              </div>
              <div className="col-span-4">
                <div className="pt-kv-key">Cumulative GPA</div>
                <div className="pt-kv-val tabular-nums">{formatGpa(inspectStudent.cgpa, inspectStudent.gpa_scale)}</div>
              </div>
              <div className="col-span-4">
                <div className="pt-kv-key">Standing &amp; Credits</div>
                <div className="pt-kv-val">{inspectStudent.standing} ({inspectStudent.total_credits}u)</div>
              </div>
            </div>

            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Course Code</th>
                    <th>Course Title</th>
                    <th style={{ textAlign: 'right' }}>Units</th>
                    <th style={{ textAlign: 'right' }}>Score / Grade</th>
                    <th>Verification</th>
                  </tr>
                </thead>
                <tbody>
                  {results
                    .filter((r) => r.student_id === inspectStudent.id)
                    .map((r) => (
                      <tr key={r.id}>
                        <td>{r.session_name} ({r.semester})</td>
                        <td className="mono">{r.course_code}</td>
                        <td>{r.course_title}</td>
                        <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.credit_unit}</td>
                        <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 700 }}>{r.score} ({r.grade})</td>
                        <td>
                          {r.approved ? (
                            <span className="pt-chip pt-chip-green">Approved</span>
                          ) : (
                            <span className="pt-chip pt-chip-amber">Pending Exam Office</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title={`Create Replacement Version — ${replaceTarget?.reference_code || ''}`}
      >
        <form onSubmit={handleReplaceConfirm} className="stack-md">
          <Alert tone="info">
            This preserves {replaceTarget?.reference_code} (v{replaceTarget?.version}) in the version history and creates v{(replaceTarget?.version || 1) + 1} for review and signing.
          </Alert>
          <InputField
            label="Reason for Replacement"
            required
            placeholder="e.g. Updated grade entry / corrected recipient details"
            value={replaceReason}
            onChange={(e) => setReplaceReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setReplaceTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busyId === replaceTarget?.id}>
              Create Replacement v{(replaceTarget?.version || 1) + 1}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(flagTarget)}
        onClose={() => setFlagTarget(null)}
        title={`Flag Discrepancy — ${flagTarget?.reference_code}`}
      >
        <form onSubmit={handleFlagConfirm} className="stack-md">
          <InputField
            label="Discrepancy / Department Review Note"
            required
            placeholder="Describe the grade or credit mismatch..."
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setFlagTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busyId === flagTarget?.id}>
              Flag Record
            </Button>
          </div>
        </form>
      </Modal>
    </PortalShell>
  );
};
