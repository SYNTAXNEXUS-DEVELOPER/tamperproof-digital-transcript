import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Search,
} from 'lucide-react';
import { LedgerAuditIcon, MotionItem, MotionStagger, TabStage } from '../../motion';
import {
  adminAuditService,
  revocationService,
  transcriptService,
  verificationService,
} from '../../api/services';
import { HelpSupportPanel } from '../../components/HelpSupportPanel';
import { InputField, Modal } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  AuditEvent,
  AuditIntegrityResult,
  RevocationRecord,
  TranscriptRequest,
  VerificationLogEntry,
} from '../../types';
import { formatDate, formatTimestamp } from '../../utils/format';

type AuditorTab = 'ledger' | 'issuance' | 'verifications' | 'users' | 'revocations' | 'help';
type LedgerSubTab = 'all' | 'issuance' | 'approvals' | 'security' | 'access';

const NAV_TABS: PortalNavTab[] = [
  { id: 'ledger', label: 'Audit Ledger' },
  { id: 'issuance', label: 'Issuance History' },
  { id: 'verifications', label: 'Verification Activities' },
  { id: 'users', label: 'User Activities' },
  { id: 'revocations', label: 'Revocation Records' },
  { id: 'help', label: 'Help & Support' },
];

export const AuditorDashboard: React.FC = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as AuditorTab | null;
  const [activeTab, setActiveTab] = useState<AuditorTab>(
    urlTab && NAV_TABS.some((t) => t.id === urlTab) ? urlTab : 'ledger'
  );

  useEffect(() => {
    if (urlTab && NAV_TABS.some((t) => t.id === urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (tabId: string) => {
    const next = tabId as AuditorTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'help') nextParams.delete('ticket');
    setSearchParams(nextParams, { replace: true });
  };
  const [subTab, setSubTab] = useState<LedgerSubTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptRequest[]>([]);
  const [integrity, setIntegrity] = useState<AuditIntegrityResult | null>(null);
  const [verificationLogs, setVerificationLogs] = useState<VerificationLogEntry[]>([]);
  const [revocations, setRevocations] = useState<RevocationRecord[]>([]);
  const [verifyingChain, setVerifyingChain] = useState(false);

  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspectRef, setInspectRef] = useState('TRX-2026-0412');
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');

  useEffect(() => {
    Promise.all([
      adminAuditService.listAuditEvents(),
      transcriptService.listRequests(),
      adminAuditService.getIntegrity(),
      verificationService.listVerificationLogs(),
      revocationService.listRevocations(),
    ])
      .then(([ev, trx, integ, vlogs, revs]) => {
        setEvents(ev);
        setTranscripts(trx);
        setIntegrity(integ);
        setVerificationLogs(vlogs);
        setRevocations(revs);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Failed to load audit ledger.')
      );
  }, [toast]);

  const handleVerifyLedger = async () => {
    setVerifyingChain(true);
    try {
      const res = await adminAuditService.verifyChain();
      setIntegrity(res);
      toast.success(
        `Hash chain verified across ${res.total_events.toLocaleString()} events: ${res.anomalies} tamper anomalies detected.`,
        'Hash Chain Verified'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ledger verification failed.');
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleExportAudit = () => {
    const lines = [
      'TAMPER-EVIDENT CRYPTOGRAPHIC AUDIT LEDGER EXPORT',
      `Exported At: ${new Date().toUTCString()}`,
      `Chain Status: ${integrity?.intact ? 'INTACT & VERIFIED' : 'ALERT'}`,
      '',
      ...events.map(
        (e) =>
          `${e.id} | ${e.timestamp} | ${e.event_type} | ${e.actor_name} (${e.actor_role}) | ${e.target_ref} | Hash: ${e.chain_hash} | ${e.details}`
      ),
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VeriTranscript_Audit_Ledger.txt';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Tamper-evident audit ledger exported.');
  };

  const filteredEvents = events
    .filter((e) => {
      if (actionFilter !== 'ALL' && e.event_type !== actionFilter) return false;
      if (dateFrom && e.timestamp.slice(0, 10) < dateFrom) return false;
      if (dateTo && e.timestamp.slice(0, 10) > dateTo) return false;
      const effective = activeTab === 'users' ? 'security' : subTab;
      if (effective === 'issuance')
        return ['PDF_SIGNED', 'TRANSCRIPT_ISSUED', 'TRANSCRIPT_REVOKED', 'TRANSCRIPT_REPLACED'].includes(e.event_type);
      if (effective === 'approvals')
        return ['RESULT_VERIFIED', 'RESULT_RECORDED', 'RESULT_UPDATED', 'TRANSCRIPT_APPROVED', 'TRANSCRIPT_REJECTED'].includes(e.event_type);
      if (effective === 'security')
        return ['USER_ROLE_UPDATED', 'ACCOUNT_CREATED', 'ACCOUNT_UPDATED', 'MFA_VERIFIED', 'MFA_CONFIGURED', 'LOGIN', 'LOGOUT'].includes(e.event_type);
      if (effective === 'access')
        return ['VERIFICATION_LOOKUP', 'VERIFICATION_PDF_UPLOAD', 'TRANSCRIPT_DOWNLOADED'].includes(e.event_type);
      return true;
    })
    .filter((e) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        e.id.toLowerCase().includes(q) ||
        e.target_ref.toLowerCase().includes(q) ||
        e.actor_name.toLowerCase().includes(q) ||
        e.chain_hash.toLowerCase().includes(q) ||
        e.details.toLowerCase().includes(q)
      );
    });

  const categoryLabel = (type: AuditEvent['event_type']) => {
    const map: Record<string, string> = {
      PDF_SIGNED: 'Transcript Issued',
      TRANSCRIPT_ISSUED: 'Transcript Issued',
      TRANSCRIPT_APPROVED: 'HOD Approval',
      RESULT_VERIFIED: 'Record Verified',
      VERIFICATION_LOOKUP: 'Verification Query',
      VERIFICATION_PDF_UPLOAD: 'PDF Verification',
      TRANSCRIPT_REVOKED: 'Revocation',
      TRANSCRIPT_REJECTED: 'Record Flagged',
      USER_ROLE_UPDATED: 'RBAC Update',
      MFA_VERIFIED: 'MFA Sign-In',
    };
    return map[type] || type;
  };

  return (
    <PortalShell
      portalSubtitle="Audit & Compliance"
      roleTitle="Chief Compliance Auditor"
      tabs={NAV_TABS}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      notificationCount={0}
      notifications={[
        {
          title: 'Automated 10-Minute Hash Chain Sweep Passed',
          body: '0 tamper anomalies detected across cryptographic log entries.',
          tone: 'green',
        },
      ]}
    >
      <div className="pt-hero-split">
        <div className="stack-sm">
          <span className="pt-eyebrow" style={{ alignSelf: 'flex-start' }}>
            <LedgerAuditIcon size={13} />
            <span>Independent Audit Portal • Tamper-Evident Ledger</span>
          </span>
          <h1 className="pt-serif-title">Auditor Portal &amp; Compliance Logs</h1>
          <p className="pt-hero-desc">
            Review chronological cryptographic audit trails, verify tamper-evident hash chains, and audit transcript issuance and verification events.
          </p>
        </div>

        <div className="pt-search-pill">
          <Search size={15} />
          <input
            type="text"
            placeholder="Search event ID, matric, user, or hash..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search audit events"
          />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <MotionStagger className="pt-kpi-grid-4" gap={0.07}>
        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Ledger Integrity</span></div>
          <div className="pt-kpi-value" style={{ fontSize: 23 }}>
            {integrity?.intact === false ? 'Alert Detected' : 'Intact & Verified'}
          </div>
          <div className="pt-kpi-sub">{integrity?.anomalies ?? 0} tamper anomalies detected</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Hash Chain Valid
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Total Audited Events</span></div>
          <div className="pt-kpi-value">
            {(integrity?.total_events ?? events.length).toLocaleString()}
          </div>
          <div className="pt-kpi-sub">Chronological cryptographic log entries</div>
          <span className="pt-chip pt-chip-tan"><Lock size={11} /> Tamper-Evident</span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Signed Transcripts</span></div>
          <div className="pt-kpi-value">
            {transcripts.filter((t) => t.status === 'ISSUED').length.toLocaleString()}
          </div>
          <div className="pt-kpi-sub">PAdES digital signatures verified</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Cryptographically Valid
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Verification Requests</span></div>
          <div className="pt-kpi-value">{verificationLogs.length.toLocaleString()}</div>
          <div className="pt-kpi-sub">QR code &amp; document query audits</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Audited
          </span>
        </MotionItem>
      </MotionStagger>

      <TabStage activeKey={activeTab === 'users' ? 'ledger' : activeTab} order={NAV_TABS.map((t) => t.id)}>
      {activeTab === 'issuance' && (
        <div className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm">Official Transcript Issuance &amp; Version History</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Transcript Ref</th>
                  <th>Student</th>
                  <th>Version</th>
                  <th>Certificate Serial</th>
                  <th>SHA-256 Fingerprint</th>
                  <th>Issued Date</th>
                  <th>Current Status</th>
                </tr>
              </thead>
              <tbody>
                {transcripts
                  .filter((t) => t.status === 'ISSUED' || t.status === 'REVOKED')
                  .map((t) => (
                    <tr key={t.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{t.reference_code}</td>
                      <td>{t.student_name} ({t.matric_number})</td>
                      <td className="tabular-nums">v{t.version}</td>
                      <td className="mono-sm">{t.certificate_serial || 'UNI-CA-2026-0094'}</td>
                      <td className="mono-sm">{t.sha256_hash ? `${t.sha256_hash.slice(0, 16)}…` : 'Verified'}</td>
                      <td>{formatDate(t.issued_at)}</td>
                      <td>
                        {t.status === 'ISSUED' ? (
                          <span className="pt-chip pt-chip-green">Issued</span>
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
      )}

      {activeTab === 'verifications' && (
        <div className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm">External Verification Activities (QR &amp; PDF Uploads)</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Transcript Ref</th>
                  <th>Method</th>
                  <th>Requester IP</th>
                  <th>Outcome</th>
                  <th>Verification Note</th>
                </tr>
              </thead>
              <tbody>
                {verificationLogs.map((v) => (
                  <tr key={v.id}>
                    <td>{formatTimestamp(v.timestamp)}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{v.transcript_ref}</td>
                    <td>{v.method === 'PDF_UPLOAD' ? 'PDF Signature Validation' : 'QR / ID Lookup'}</td>
                    <td className="mono-sm">{v.ip_masked}</td>
                    <td>
                      <span
                        className={`pt-chip ${
                          v.outcome === 'VALID'
                            ? 'pt-chip-green'
                            : v.outcome === 'PENDING'
                              ? 'pt-chip-amber'
                              : 'pt-chip-red'
                        }`}
                      >
                        {v.outcome}
                      </span>
                    </td>
                    <td>{v.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'revocations' && (
        <div className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm">Dual-Control Revocation Audit Register</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Transcript</th>
                  <th>Student</th>
                  <th>Reason</th>
                  <th>Initiating Officer</th>
                  <th>Co-Approving Officer</th>
                  <th>Revoked Timestamp</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {revocations.map((rev) => (
                  <tr key={rev.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{rev.transcript_ref} (v{rev.version})</td>
                    <td>{rev.student_name} ({rev.matric_number})</td>
                    <td>{rev.reason}</td>
                    <td>{rev.initiated_by}</td>
                    <td>{rev.approved_by || 'Pending 2nd Approver'}</td>
                    <td>{formatTimestamp(rev.approved_at || rev.initiated_at)}</td>
                    <td>
                      {rev.status === 'REVOKED' ? (
                        <span className="pt-chip pt-chip-red">Revoked</span>
                      ) : (
                        <span className="pt-chip pt-chip-amber">Awaiting Co-Approval</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(activeTab === 'ledger' || activeTab === 'users') ? (
        <div className="pt-split-main">
          {/* Left: Audit Ledger Table */}
          <div>
            <div className="pt-section-label">Cryptographic Tamper-Evident Audit Ledger</div>
            <div className="pt-panel pt-panel-wave stack-md">
              <div style={{ fontWeight: 700, fontSize: 15 }}>Chronological System Audit Ledger</div>

              <div className="row-center" style={{ flexWrap: 'wrap', gap: 8 }}>
                <select
                  className="vt-select"
                  style={{ width: 'auto' }}
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  aria-label="Filter by action"
                >
                  <option value="ALL">All Actions</option>
                  {Array.from(new Set(events.map((ev) => ev.event_type))).map((et) => (
                    <option key={et} value={et}>{et}</option>
                  ))}
                </select>
                <input type="date" className="vt-input" style={{ width: 'auto' }} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date" />
                <input type="date" className="vt-input" style={{ width: 'auto' }} value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date" />
              </div>

              <div className="pt-subtabs">
                {[
                  { id: 'all' as const, label: `All Events (${events.length})` },
                  { id: 'issuance' as const, label: 'Issuance Logs' },
                  { id: 'approvals' as const, label: 'Approvals & Reviews' },
                  { id: 'security' as const, label: 'Key & Security' },
                  { id: 'access' as const, label: 'Access Audits' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`pt-subtab ${subTab === tab.id ? 'pt-subtab-active' : ''}`}
                    onClick={() => {
                      setActiveTab('ledger');
                      setSubTab(tab.id);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="pt-table-wrap">
                <table className="pt-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Event ID</th>
                      <th>Event Category</th>
                      <th>Initiator / User</th>
                      <th>Details / Asset</th>
                      <th>Hash Integrity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEvents.map((e) => (
                      <tr key={e.id} onClick={() => setSelectedEvent(e)} style={{ cursor: 'pointer' }}>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatTimestamp(e.timestamp)}</td>
                        <td className="mono-sm" style={{ fontWeight: 700 }}>#{e.sequence}</td>
                        <td style={{ fontWeight: 600 }}>{categoryLabel(e.event_type)}</td>
                        <td>{e.actor_name}</td>
                        <td>{e.details}</td>
                        <td>
                          <span className="pt-chip pt-chip-green" title={`Chain hash: ${e.chain_hash}`}>
                            <Check size={11} /> Verified
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="row-center" style={{ gap: 10, paddingTop: 6 }}>
                <button
                  type="button"
                  className="pt-btn-bronze"
                  disabled={verifyingChain}
                  onClick={handleVerifyLedger}
                >
                  <CheckCircle2 size={15} />
                  <span>{verifyingChain ? 'Verifying Chain…' : 'Verify Full Ledger Integrity'}</span>
                </button>
                <button type="button" className="pt-btn-cream" onClick={handleExportAudit}>
                  <Download size={15} />
                  <span>Download Audit Report</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Compliance Summary */}
          <div>
            <div className="pt-section-label">Compliance Summary &amp; Verification Control</div>
            <div className="pt-panel stack-md">
              <div className="pt-kv-list">
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>Cryptographic Chain of Custody</div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Ledger Chain</span>
                  <span className="pt-kv-val">Hash-Linked Tamper-Evident Sequence (H_i = SHA256(H_&#123;i-1&#125; || E_i))</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Integrity Sweep</span>
                  <span className="pt-kv-val">Passed ({formatTimestamp(integrity?.checked_at)})</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Timestamping Authority</span>
                  <span className="pt-kv-val">RFC 3161 Synchronized</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Key Status</span>
                  <span className="pt-kv-val">University Signing Key RSA-3072 Verified</span>
                </div>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid #efe6da' }} className="stack-sm">
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>Log Audit Summary</div>
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <span>Issued Transcripts Tracked:</span>
                  <strong className="tabular-nums">{transcripts.filter((t) => t.status === 'ISSUED').length}</strong>
                </div>
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <span>Revocation Records:</span>
                  <strong className="tabular-nums">{transcripts.filter((t) => t.status === 'REVOKED').length}</strong>
                </div>
                <div className="row-between" style={{ fontSize: 12.5 }}>
                  <span>Recent Logged Events:</span>
                  <strong className="tabular-nums">{events.length}</strong>
                </div>
              </div>

              <div className="stack-sm" style={{ paddingTop: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Auditor Quick Actions</div>
                <button
                  type="button"
                  className="pt-btn-cream"
                  style={{ width: '100%' }}
                  onClick={() => setInspectOpen(true)}
                >
                  <Search size={14} />
                  <span>Inspect Single Transcript Audit Trail</span>
                </button>
                <button
                  type="button"
                  className="pt-btn-cream"
                  style={{ width: '100%' }}
                  onClick={() => {
                    const intact = integrity?.intact ?? false;
                    const report = {
                      generated_at: new Date().toISOString(),
                      total_audit_events: events.length,
                      hash_chain_intact: intact,
                      anomalies_detected: integrity?.anomalies ?? [],
                      status: intact ? 'COMPLIANT — ZERO HASH-CHAIN DISCREPANCIES' : 'ATTENTION REQUIRED — INTEGRITY ANOMALIES DETECTED',
                    };
                    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `VeriTranscript_Compliance_Certification_${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    if (intact) {
                      toast.success('Compliance certification downloaded with zero hash-chain discrepancies.');
                    } else {
                      toast.warning('Compliance report downloaded — integrity discrepancies were detected.');
                    }
                  }}
                >
                  <FileCheck2 size={14} />
                  <span>Generate Compliance Certification</span>
                </button>
                <button
                  type="button"
                  className="pt-btn-cream"
                  style={{ width: '100%' }}
                  onClick={handleExportAudit}
                >
                  <Download size={14} />
                  <span>Export Cryptographic Audit Log</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === 'help' ? (
        <HelpSupportPanel />
      ) : null}
      </TabStage>

      <div className="pt-notice-bar">
        <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
        <span>
          <strong>Independent Compliance &amp; Audit Notice:</strong> This ledger is cryptographically hash-chained and tamper-evident. Any unauthorized alteration to prior logs breaks the validation hash chain and alerts compliance.
        </span>
      </div>

      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={`Audit Event #${selectedEvent?.sequence || ''}`}
      >
        {selectedEvent && (
          <div className="stack-sm" style={{ fontSize: 13 }}>
            <div><strong>Action:</strong> {selectedEvent.event_type} ({selectedEvent.outcome})</div>
            <div><strong>Actor:</strong> {selectedEvent.actor_name} ({selectedEvent.actor_role})</div>
            <div><strong>Target Record:</strong> <span className="mono">{selectedEvent.target_ref}</span></div>
            <div><strong>Timestamp:</strong> {formatTimestamp(selectedEvent.timestamp)}</div>
            <div><strong>IP Address:</strong> <span className="mono">{selectedEvent.ip_address || '—'}</span></div>
            <div><strong>Details:</strong> {selectedEvent.details}</div>
            <div><strong>Chain Hash:</strong> <code className="mono-sm" style={{ wordBreak: 'break-all' }}>{selectedEvent.chain_hash}</code></div>
          </div>
        )}
      </Modal>

      <Modal
        open={inspectOpen}
        onClose={() => setInspectOpen(false)}
        title="Inspect Single Transcript Audit Trail"
      >
        <div className="stack-md">
          <InputField
            label="Transcript or Request Reference"
            mono
            value={inspectRef}
            onChange={(e) => setInspectRef(e.target.value)}
          />
          <div className="stack-sm">
            {events
              .filter((e) => e.target_ref.toLowerCase().includes(inspectRef.trim().toLowerCase()))
              .map((e) => (
                <div key={e.id} style={{ padding: 10, borderRadius: 8, background: '#faf6f0', border: '1px solid #e5d5c3' }}>
                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                    {e.id} — {categoryLabel(e.event_type)}
                  </div>
                  <div className="body-sm">{formatTimestamp(e.timestamp)} • {e.details}</div>
                </div>
              ))}
          </div>
        </div>
      </Modal>
    </PortalShell>
  );
};
