import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Plus,
  QrCode,
  Share2,
} from 'lucide-react';
import { DocumentScanIcon } from '../../motion';
import { Button, InputField, Modal } from '../../components/ui';
import type { TranscriptRequest, TranscriptShare, VerificationAccessEvent } from '../../types';
import { formatDate, formatTimestamp } from '../../utils/format';

interface StudentApplicationsHubProps {
  requests: TranscriptRequest[];
  shares: TranscriptShare[];
  accessEvents: VerificationAccessEvent[];
  onDownload: (trx: TranscriptRequest) => void;
  onViewDocument: (trx: TranscriptRequest) => void;
  onViewQr: (trx: TranscriptRequest) => void;
  onCreateShare: (recipientName: string, recipientEmail: string, expiresAt?: string) => Promise<void>;
  onRevokeShare: (shareId: string) => Promise<void>;
}

export const StudentApplicationsHub: React.FC<StudentApplicationsHubProps> = ({
  requests,
  shares,
  accessEvents,
  onDownload,
  onViewDocument,
  onViewQr,
  onCreateShare,
  onRevokeShare,
}) => {
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [expires, setExpires] = useState('2027-03-31');
  const [busy, setBusy] = useState(false);

  const issued = requests.filter((r) => r.status === 'ISSUED');
  const pending = requests.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED'].includes(
      r.status
    )
  );
  const activeShares = shares.filter((s) => s.status !== 'REVOKED');
  const totalViews = shares.reduce((sum, s) => sum + s.view_count, 0);
  const primaryIssued = issued[0] || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreateShare(orgName, orgEmail, expires ? `${expires}T00:00:00Z` : undefined);
      setShareModalOpen(false);
      setOrgName('');
      setOrgEmail('');
    } catch {
      // Parent handler surfaces toast notification
    } finally {
      setBusy(false);
    }
  };

  const methodLabel: Record<VerificationAccessEvent['method'], string> = {
    SHARED_LINK: 'Direct Shared Link',
    SECURE_DISPATCH: 'Direct Secure Dispatch',
    QR_SCAN: 'Camera Scan on Transcript QR',
    PDF_UPLOAD: 'Uploaded Signed PDF Check',
    ISSUANCE: 'Digitally Signed by University Academic Registry',
  };

  return (
    <div className="stack-lg">
      {/* Header */}
      <div className="pt-hero-split">
        <div className="stack-sm">
          <span className="pt-eyebrow" style={{ alignSelf: 'flex-start' }}>
            <DocumentScanIcon size={13} />
            <span>Student Portal • Applications &amp; Secure Sharing Hub</span>
          </span>
          <h1 className="pt-serif-title">My Applications &amp; Sharing Hub</h1>
          <p className="pt-hero-desc">
            Track your transcript applications, manage secure digital shares with universities and employers, and view verification access history.
          </p>
        </div>

        <button
          type="button"
          className="pt-btn-bronze"
          onClick={() => setShareModalOpen(true)}
          disabled={!primaryIssued}
        >
          <Plus size={15} />
          <span>Share Transcript with Institution</span>
        </button>
      </div>

      {/* 3 KPI Cards */}
      <div className="pt-kpi-grid-3">
        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Total Transcript Requests</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{requests.length}</div>
          <div className="pt-kpi-sub">
            {issued.length} Issued • {pending.length} In Progress
          </div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Active
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Active Digital Shares</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{activeShares.length}</div>
          <div className="pt-kpi-sub">Authorized institutional links active</div>
          <span className="pt-chip pt-chip-tan">
            <Lock size={11} /> Securely Shared
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Verification Views</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{totalViews}</div>
          <div className="pt-kpi-sub">Total queries by verified recipients</div>
          <span className="pt-chip pt-chip-blue">● Tracked</span>
        </div>
      </div>

      {/* 2-Column Split */}
      <div className="pt-split-main">
        {/* Left: Issued Shares + Pending Requests */}
        <div>
          <div className="pt-section-label">Active Shares &amp; Application Tracking</div>
          <div className="pt-panel pt-panel-wave stack-lg">
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
                Issued Digital Transcripts &amp; Institutional Shares
              </div>

              {primaryIssued ? (
                <div
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.92)',
                    border: '1px solid #eadfce',
                    borderRadius: 14,
                    padding: 18,
                  }}
                  className="stack-md"
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '104px 1fr', gap: 16 }}>
                    <div
                      className="vrv-mini-doc"
                      style={{ width: 100, height: 132, cursor: 'pointer' }}
                      onClick={() => onViewDocument(primaryIssued)}
                    >
                      <div className="vrv-mini-doc-header">ACADEMIC TRANSCRIPT</div>
                      <div className="vrv-mini-lines">
                        <div className="vrv-mini-line" style={{ width: '90%' }} />
                        <div className="vrv-mini-line" style={{ width: '75%' }} />
                        <div className="vrv-mini-line" style={{ width: '85%' }} />
                      </div>
                      <div className="vrv-stamp vrv-stamp-valid" style={{ fontSize: 7.5 }}>
                        ✓ VERIFIED
                      </div>
                      <div className="vrv-mini-footer">
                        <div className="vrv-mini-seal-valid" style={{ width: 22, height: 22 }}>
                          <CheckCircle2 size={12} />
                        </div>
                        <QrCode size={20} style={{ color: '#3b210e' }} />
                      </div>
                    </div>

                    <div className="stack-sm">
                      <div className="row-between">
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 15 }}>Official Undergraduate Transcript</div>
                          <div className="body-sm">({primaryIssued.programme})</div>
                        </div>
                        <span className="body-sm">Issued: {formatDate(primaryIssued.issued_at)}</span>
                      </div>

                      <div style={{ fontWeight: 700, fontSize: 12.5, marginTop: 4 }}>
                        Active Recipient Shares:
                      </div>

                      <div className="stack-sm" style={{ gap: 10 }}>
                        {shares.map((shr) => (
                          <div
                            key={shr.id}
                            style={{
                              paddingBottom: 10,
                              borderBottom: '1px solid #efe6da',
                              fontSize: 12.5,
                            }}
                          >
                            <div style={{ fontWeight: 700 }}>{shr.recipient_name}</div>
                            <div className="row-center" style={{ gap: 8, marginTop: 4 }}>
                              {shr.status === 'REVOKED' ? (
                                <span className="pt-chip pt-chip-red">Revoked</span>
                              ) : shr.kind === 'PUBLIC' ? (
                                <span className="pt-chip pt-chip-blue">● Active &amp; Publicly Verifiable</span>
                              ) : (
                                <span className="pt-chip pt-chip-green">
                                  <Check size={11} /> Delivered &amp; Accessed
                                </span>
                              )}
                              <span className="body-sm">
                                • {shr.view_count} {shr.view_count === 1 ? 'View' : 'Views'} •{' '}
                                {shr.expires_at ? `Expires: ${formatDate(shr.expires_at)}` : 'Indefinite'}
                              </span>
                            </div>
                            <div className="row-center" style={{ gap: 10, marginTop: 5, fontSize: 11.5 }}>
                              {shr.kind === 'PUBLIC' ? (
                                <button
                                  type="button"
                                  onClick={() => onViewQr(primaryIssued)}
                                  style={{ background: 'none', border: 'none', padding: 0, color: '#6d4120', fontWeight: 700, cursor: 'pointer' }}
                                >
                                  View QR Code
                                </button>
                              ) : (
                                shr.status !== 'REVOKED' && (
                                  <button
                                    type="button"
                                    onClick={() => onRevokeShare(shr.id)}
                                    style={{ background: 'none', border: 'none', padding: 0, color: '#991b1b', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    Revoke Share
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="row-center" style={{ gap: 10 }}>
                    <button
                      type="button"
                      className="pt-btn-bronze pt-btn-sm"
                      onClick={() => onDownload(primaryIssued)}
                    >
                      <Download size={14} />
                      <span>Download Signed PDF</span>
                    </button>
                    <button
                      type="button"
                      className="pt-btn-cream pt-btn-sm"
                      onClick={() => setShareModalOpen(true)}
                    >
                      <Share2 size={14} />
                      <span>Share with New Institution</span>
                    </button>
                    <button
                      type="button"
                      className="pt-btn-cream pt-btn-sm"
                      onClick={() => onViewDocument(primaryIssued)}
                    >
                      <span>View Official Document</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="body-sm">No issued digital transcripts available yet.</p>
              )}
            </div>

            {/* Pending Requests */}
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
                Pending Transcript Requests
              </div>
              {pending.length === 0 ? (
                <p className="body-sm">No pending transcript requests.</p>
              ) : (
                <div className="stack-sm">
                  {pending.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: 12,
                        backgroundColor: 'rgba(255,255,255,0.92)',
                        border: '1px solid #eadfce',
                      }}
                    >
                      <div className="row-between">
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
                          {req.programme} Transcript (Official Copy)
                        </div>
                        <span className="mono-sm" style={{ fontWeight: 700 }}>
                          #{req.reference_code}
                        </span>
                      </div>
                      <div className="body-sm" style={{ marginTop: 2 }}>
                        {req.recipient_organization} ({req.recipient_name}) • Submitted: {formatDate(req.submitted_at)}
                      </div>
                      <div className="row-center" style={{ gap: 8, marginTop: 10, fontSize: 12, flexWrap: 'wrap' }}>
                        <span style={{ color: '#166534', fontWeight: 700 }}>✓ Submitted</span>
                        <span>→</span>
                        {['ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED'].includes(req.status) ? (
                          <span style={{ color: '#166534', fontWeight: 700 }}>✓ Verified</span>
                        ) : (
                          <span style={{ color: '#92400e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={13} /> {req.status === 'UNDER_REVIEW' ? 'Under Registry Review' : 'Awaiting Registry Review'}
                          </span>
                        )}
                        {['ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED'].includes(req.status) && (
                          <>
                            <span>→</span>
                            <span style={{ color: '#92400e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={13} />{' '}
                              {req.status === 'ACADEMIC_VERIFICATION'
                                ? 'HOD / Approver Sign-off Pending'
                                : 'Approved • Awaiting Digital Signing'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Version History & Prior/Revoked Versions (Guide Section 10 & 17) */}
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
                Transcript Version History &amp; Prior Releases
              </div>
              <div className="pt-table-wrap" style={{ border: '1px solid #e5d5c3', borderRadius: 10 }}>
                <table className="pt-table">
                  <thead>
                    <tr>
                      <th>Transcript Ref</th>
                      <th>Version</th>
                      <th>Status</th>
                      <th>Issued / Revoked</th>
                      <th>Verification Status / Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests
                      .filter((r) => r.status === 'ISSUED' || r.status === 'REVOKED')
                      .map((ver) => (
                        <tr key={ver.id}>
                          <td className="mono-sm" style={{ fontWeight: 700 }}>{ver.reference_code}</td>
                          <td className="tabular-nums">v{ver.version}</td>
                          <td>
                            {ver.status === 'ISSUED' ? (
                              <span className="pt-chip pt-chip-green">Current Official</span>
                            ) : (
                              <span className="pt-chip pt-chip-red">Superseded / Revoked</span>
                            )}
                          </td>
                          <td>
                            {ver.status === 'REVOKED'
                              ? `Revoked ${formatDate(ver.revoked_at)}`
                              : `Issued ${formatDate(ver.issued_at)}`}
                          </td>
                          <td style={{ fontSize: 11.5 }}>
                            {ver.revocation_reason || (
                              <span className="mono-sm">
                                Document Seal: {(ver.sha256_hash || '').slice(0, 16)}…
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Verification Access Audit Log */}
        <div>
          <div className="pt-section-label">Verification Access Audit Log</div>
          <div className="pt-panel stack-md">
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Recent Verification Activity</div>
              <div className="body-sm">
                Chronological log of verifiers who accessed your digital transcript.
              </div>
            </div>

            <div className="stack-md">
              {accessEvents.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    paddingBottom: 12,
                    borderBottom: '1px solid #efe6da',
                    display: 'flex',
                    gap: 10,
                  }}
                >
                  <CheckCircle2 size={16} style={{ color: '#9c6631', flexShrink: 0, marginTop: 2 }} />
                  <div className="stack-sm" style={{ gap: 3 }}>
                    <div className="body-sm" style={{ fontWeight: 700, color: '#5c4b3e' }}>
                      {formatTimestamp(ev.timestamp)}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {ev.method === 'ISSUANCE' ? 'Generated & Certified' : `Accessed by: ${ev.accessor}`}
                    </div>
                    <div className="body-sm">
                      Method: {methodLabel[ev.method]} • <span className="mono-sm">{ev.transcript_ref}</span>
                    </div>
                    {ev.outcome === 'VALID' && (
                      <div>
                        <span className="pt-chip pt-chip-green">
                          <Check size={10} /> Authenticity Verified
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="row-center" style={{ alignItems: 'flex-start', gap: 8, fontSize: 11.5, color: '#5c5046' }}>
              <Lock size={14} style={{ color: '#8b572a', flexShrink: 0, marginTop: 2 }} />
              <span>
                <strong>Privacy &amp; Security:</strong> You retain visibility over institutional shares and can revoke direct access links anytime.
              </span>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title="Share Transcript with Institution"
      >
        <form onSubmit={handleCreate} className="stack-md">
          <InputField
            label="Recipient Institution & Office"
            required
            placeholder="e.g. University of Edinburgh (Postgraduate Admissions)"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
          />
          <InputField
            label="Official Recipient Email"
            type="email"
            required
            placeholder="admissions.postgrad@ed.ac.uk"
            value={orgEmail}
            onChange={(e) => setOrgEmail(e.target.value)}
          />
          <InputField
            label="Access Link Expiry Date"
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setShareModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              Create Authorized Share
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
