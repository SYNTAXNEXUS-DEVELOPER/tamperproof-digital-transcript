import React, { useEffect, useState } from 'react';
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
  Sparkles,
} from 'lucide-react';
import {
  academicsService,
  signingService,
  studentService,
  transcriptService,
} from '../../api/services';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import { PORTAL_CONFIG } from '../../config/portal';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  SigningServiceStatus,
  StudentProfile,
  StudentResult,
  TranscriptRequest,
} from '../../types';
import { formatDate, formatGpa } from '../../utils/format';
import { SigningControlPanel } from './SigningControlPanel';

type RegistryTab = 'dashboard' | 'signing' | 'issued' | 'students' | 'help';
type QueueFilter = 'all' | 'new' | 'audit' | 'sign';

const NAV_TABS: PortalNavTab[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'signing', label: 'Signing & Issuance' },
  { id: 'issued', label: 'Issued & Revocations' },
  { id: 'students', label: 'Student Directory' },
  { id: 'help', label: 'Help & Support' },
];

export const RegistryDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<RegistryTab>('dashboard');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [studentQuery, setStudentQuery] = useState('');

  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [signingStatus, setSigningStatus] = useState<SigningServiceStatus | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<TranscriptRequest | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [flagTarget, setFlagTarget] = useState<TranscriptRequest | null>(null);
  const [flagReason, setFlagReason] = useState('');

  useEffect(() => {
    Promise.all([
      transcriptService.listRequests(),
      studentService.listStudents(),
      academicsService.listResults(),
      signingService.getStatus(),
    ])
      .then(([reqs, stus, res, sig]) => {
        setRequests(reqs);
        setStudents(stus);
        setResults(res);
        setSigningStatus(sig);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load registry workspace.')
      );
  }, []);

  const updateRequestInState = (updated: TranscriptRequest, msg: string) => {
    setRequests((prev) => {
      const exists = prev.some((r) => r.id === updated.id);
      return exists ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated, ...prev];
    });
    setSuccessMsg(msg);
  };

  const runItemAction = async (
    id: string,
    fn: (targetId: string) => Promise<TranscriptRequest>,
    label: string
  ) => {
    setBusyId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await fn(id);
      updateRequestInState(updated, `${updated.reference_code}: ${label}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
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
  const issuedList = requests.filter((r) => r.status === 'ISSUED');

  const activeQueue = requests
    .filter((r) => r.status !== 'ISSUED' && r.status !== 'REVOKED')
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
      setSuccessMsg(`Verified ${incomingList.length} incoming request(s) and routed to Faculty Dean.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchSign = async () => {
    if (readyToSignList.length === 0) return;
    setBusyId('batch-sign');
    try {
      for (const req of readyToSignList) {
        const updated = await transcriptService.signAndIssue(req.id);
        setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      }
      setSuccessMsg(`Digitally signed and issued ${readyToSignList.length} approved transcript(s).`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setBusyId(revokeTarget.id);
    try {
      const updated = await transcriptService.revoke(revokeTarget.id, revokeReason);
      updateRequestInState(updated, `Transcript ${updated.reference_code} revoked.`);
      setRevokeTarget(null);
      setRevokeReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revocation failed.');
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
      setError(err instanceof Error ? err.message : 'Flagging failed.');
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
      onTabChange={(id) => {
        setSuccessMsg(null);
        setActiveTab(id as RegistryTab);
      }}
      notificationCount={incomingList.length + readyToSignList.length}
      notifications={[
        {
          title: `${incomingList.length} Incoming Transcript Requests`,
          body: 'New student applications awaiting academic record verification.',
          tone: 'amber',
        },
        {
          title: `${readyToSignList.length} Approved Transcripts Ready for Signing`,
          body: 'Authorized by Faculty Dean and queued for PAdES signature.',
          tone: 'green',
        },
      ]}
    >
      {error && <Alert tone="error">{error}</Alert>}
      {successMsg && <Alert tone="success">{successMsg}</Alert>}

      {activeTab === 'dashboard' && (
        <>
          <div className="pt-hero-split">
            <div className="stack-sm">
              <span className="pt-eyebrow" style={{ alignSelf: 'flex-start' }}>
                <Sparkles size={12} />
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
          <div className="pt-kpi-grid-4">
            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Incoming Queue</span></div>
              <div className="pt-kpi-value">{incomingList.length}</div>
              <div className="pt-kpi-sub">New requests pending review</div>
              <span className="pt-chip pt-chip-amber">
                <Clock size={11} /> Action Required
              </span>
            </div>

            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Under Verification</span></div>
              <div className="pt-kpi-value">{underVerificationList.length}</div>
              <div className="pt-kpi-sub">Academic record cross-checks</div>
              <span className="pt-chip pt-chip-blue">● Record Audit</span>
            </div>

            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Awaiting Signature</span></div>
              <div className="pt-kpi-value">{readyToSignList.length}</div>
              <div className="pt-kpi-sub">Approved by Deans, queueing for seal</div>
              <span className="pt-chip pt-chip-tan">✦ Ready for Sign</span>
            </div>

            <div className="pt-kpi-card">
              <div className="pt-kpi-label"><span>Issued Transcripts</span></div>
              <div className="pt-kpi-value">{issuedList.length}</div>
              <div className="pt-kpi-sub">Digitally signed &amp; QR-certified</div>
              <span className="pt-chip pt-chip-green">
                <Check size={11} /> Completed
              </span>
            </div>
          </div>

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
                    All Requests ({requests.filter((r) => r.status !== 'ISSUED' && r.status !== 'REVOKED').length})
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
                    Records Audit ({underVerificationList.length})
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
                              {(r.status === 'UNDER_REVIEW' || r.status === 'ACADEMIC_VERIFICATION') && (
                                <span style={{ fontWeight: 700, color: '#166534' }}>● Verified — Awaiting Dean</span>
                              )}
                              {(r.status === 'APPROVED' || r.status === 'GENERATED') && (
                                <span style={{ fontWeight: 700, color: '#7c4a24' }}>✦ Approved — Queue for Sign</span>
                              )}
                              {r.status === 'REJECTED' && (
                                <span style={{ fontWeight: 700, color: '#991b1b' }}>⚠ Discrepancy — Flagged</span>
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
                                      runItemAction(r.id, transcriptService.verifyRecords, 'Routed to Faculty Dean')
                                    }
                                  >
                                    Route to Dean
                                  </button>
                                )}
                                {(r.status === 'APPROVED' || r.status === 'GENERATED') && (
                                  <button
                                    type="button"
                                    className="pt-btn-cream pt-btn-sm"
                                    disabled={busyId === r.id}
                                    onClick={() =>
                                      runItemAction(r.id, transcriptService.signAndIssue, 'Signed & issued')
                                    }
                                  >
                                    Queue Sign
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
          onSignOne={async (id) =>
            runItemAction(id, transcriptService.signAndIssue, 'PAdES signature applied & issued')
          }
          onBatchSign={handleBatchSign}
          onRevokeRequest={(trx) => setRevokeTarget(trx)}
        />
      )}

      {activeTab === 'issued' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Issued Transcripts, Revocations &amp; Replacements</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Transcript ID</th>
                  <th>Student</th>
                  <th>Version</th>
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
                      <td>{formatDate(r.issued_at)}</td>
                      <td>
                        {r.status === 'ISSUED' ? (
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
                          {r.status === 'ISSUED' && (
                            <button type="button" className="pt-btn-red-outline pt-btn-sm" onClick={() => setRevokeTarget(r)}>
                              Revoke
                            </button>
                          )}
                          {r.status === 'REVOKED' && (
                            <button
                              type="button"
                              className="pt-btn-bronze pt-btn-sm"
                              disabled={busyId === r.id}
                              onClick={() =>
                                runItemAction(r.id, transcriptService.replace, 'Replacement version created')
                              }
                            >
                              <RefreshCw size={13} /> Replace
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
      )}

      {activeTab === 'students' && (
        <div className="pt-panel stack-md">
          <div className="row-between">
            <h2 className="headline-sm">Student Academic Directory</h2>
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
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'help' && (
        <div className="pt-panel stack-sm">
          <h2 className="headline-sm">Registry Standard Operating Procedures</h2>
          <p className="body-sm">
            1. Verify student identity, credit completion, and Senate approval before routing to the Faculty Dean.
            <br />
            2. Only approved transcripts enter the PAdES cryptographic signing queue.
            <br />
            3. Corrections require revoking the superseded transcript with a logged reason and issuing a new version. Contact IT Security at <strong>{PORTAL_CONFIG.registryEmail}</strong> for signing node incidents.
          </p>
        </div>
      )}

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />

      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={`Revoke Transcript — ${revokeTarget?.reference_code}`}
      >
        <form onSubmit={handleRevokeConfirm} className="stack-md">
          <Alert tone="warning">
            Revoking an issued transcript permanently marks it as REVOKED on the public verification portal.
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
              Confirm Revocation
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
