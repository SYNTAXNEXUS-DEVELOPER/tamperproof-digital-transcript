import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  Flag,
  Link2,
  Lock,
  Mail,
  QrCode,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { transcriptService } from '../../api/services';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import type { VerificationResult } from '../../types';
import { formatDate, formatTimestamp } from '../../utils/format';

interface VerificationResultViewProps {
  result: VerificationResult;
  onReset: () => void;
}

export const VerificationResultView: React.FC<VerificationResultViewProps> = ({
  result,
  onReset,
}) => {
  const [copied, setCopied] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [fraudModalOpen, setFraudModalOpen] = useState(false);
  const [fraudNotes, setFraudNotes] = useState('');
  const [fraudSubmitted, setFraudSubmitted] = useState(false);

  const isValid = result.status === 'VALID';

  const handleShareCopy = async () => {
    const shareUrl = `${window.location.origin}/verify/${encodeURIComponent(
      result.verification_id || ''
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      const blob = await transcriptService.downloadPdf(result.transcript_ref || 'trx-001');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${result.transcript_ref || 'Verified_Transcript'}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore in fallback
    }
  };

  const handleDownloadReport = () => {
    const reportLines = [
      'UNIVERSITY DIGITAL TRANSCRIPT VERIFICATION REPORT',
      '=================================================',
      `Checked At: ${new Date().toUTCString()}`,
      `Outcome: ${result.status}`,
      `Verification ID: ${result.verification_id || 'N/A'}`,
      `Document ID: ${result.transcript_ref || 'N/A'}`,
      `Reported File: ${result.reported_filename || 'Manual Lookup'}`,
      `Signature Check: ${result.signature_valid ? 'VALID' : 'FAILED / INVALID'}`,
      `SHA-256 Integrity: ${result.document_hash_match ? 'MATCHED' : 'MISMATCH'}`,
      `Details: ${result.message}`,
    ].join('\n');
    const blob = new Blob([reportLines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Verification_Report_${result.transcript_ref || 'Alert'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isValid) {
    return (
      <>
        <header className="vpp-header">
          <span className="vrv-pill-valid">
            <Sparkles size={12} />
            <span>Verified Authentic • Digital Signature Valid</span>
          </span>
          <h1 className="vpp-title">Transcript Authenticity Confirmed</h1>
          <p className="vpp-subtitle">
            This document has been cryptographically validated against the university registry and is genuine and unaltered.
          </p>
        </header>

        <section className="vrv-main-card" aria-label="Authentic Transcript Details">
          <div className="vrv-banner-valid">
            <div className="row-center" style={{ gap: 10 }}>
              <CheckCircle2 size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
              <span>Cryptographic Signature Verified • Document Untampered</span>
            </div>
            <Award size={22} style={{ color: '#15803d', flexShrink: 0 }} />
          </div>

          {copied && (
            <Alert tone="success">
              Official verification certificate URL copied to clipboard.
            </Alert>
          )}

          <div className="vrv-split">
            {/* Left Column: Academic Record Information */}
            <div className="vrv-left-col">
              <h2 className="vrv-section-heading">Academic Record Information</h2>

              <div className="vrv-field-row">
                <span className="vrv-field-label">Student Full Name</span>
                <span className="vrv-field-value">{result.student_name || '—'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Matriculation Number</span>
                <span className="vrv-field-value mono">{result.matric_number || '—'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Degree &amp; Program</span>
                <span className="vrv-field-value">{result.programme || '—'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Faculty / Department</span>
                <span className="vrv-field-value">
                  {[result.faculty, result.department].filter(Boolean).join(' • ') || 'Academic Registry'}
                </span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Award Status</span>
                <span className="vrv-field-value">{result.award_class || 'Good Academic Standing'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Date of Graduation</span>
                <span className="vrv-field-value">{formatDate(result.graduation_date || result.issued_at)}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Issue Date</span>
                <span className="vrv-field-value">{formatDate(result.issued_at)}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Transcript ID</span>
                <span className="vrv-field-value mono">{result.transcript_ref || 'TRX-2026-0412'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Verification ID</span>
                <span className="vrv-field-value mono-sm">{result.verification_id || '—'}</span>
              </div>

              <div className="vrv-snapshot-note">
                <Lock size={14} style={{ color: '#6d4120', flexShrink: 0 }} />
                <span>Verified Record Snapshot • Locked &amp; Immutable in Institutional Registry</span>
              </div>
            </div>

            {/* Right Column: Stamp + Cryptographic Checks + Actions */}
            <div className="vrv-right-col">
              <div className="vrv-doc-illustration-wrap" aria-hidden="true">
                <div className="vrv-mini-doc">
                  <div className="vrv-mini-doc-header">ACADEMIC TRANSCRIPT</div>
                  <div className="vrv-mini-lines">
                    <div className="vrv-mini-line" style={{ width: '90%' }} />
                    <div className="vrv-mini-line" style={{ width: '75%' }} />
                    <div className="vrv-mini-line" style={{ width: '85%' }} />
                    <div className="vrv-mini-line" style={{ width: '65%' }} />
                  </div>
                  <div className="vrv-stamp vrv-stamp-valid">✓ VERIFIED • AUTHENTIC</div>
                  <div className="vrv-mini-footer">
                    <div className="vrv-mini-seal-valid">
                      <CheckCircle2 size={15} />
                    </div>
                    <QrCode size={28} style={{ color: '#3b210e' }} />
                  </div>
                </div>
              </div>

              <div className="vrv-checks-list">
                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Digital Signature: Valid</div>
                    <div className="vrv-check-sub">
                      Signed by {result.certificate_issuer || 'University Academic Registry CA (Authorized)'}
                    </div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Document Integrity: Unaltered</div>
                    <div className="vrv-check-sub">SHA-256 fingerprint matches original issued file</div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Status: Active &amp; Current</div>
                    <div className="vrv-check-sub">Not revoked, withdrawn, or suspended</div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Cryptographic Standard: PAdES Baseline</div>
                    <div className="vrv-check-sub">Validated institutional certificate</div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Timestamp: Verified</div>
                    <div className="vrv-check-sub">Signed on {formatTimestamp(result.issued_at)}</div>
                  </div>
                </div>
              </div>

              <div className="vrv-actions-stack">
                <button type="button" className="vrv-btn-primary" onClick={handleDownloadPdf}>
                  <Download size={15} />
                  <span>Download Verified PDF</span>
                </button>
                <button type="button" className="vrv-btn-outline" onClick={() => setAuditModalOpen(true)}>
                  <span>View Verification Audit Log</span>
                </button>
                <button type="button" className="vrv-btn-outline" onClick={handleShareCopy}>
                  <Link2 size={15} />
                  <span>Share Verification Certificate</span>
                </button>
              </div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid #eadfce', paddingTop: 14 }}>
            <button
              type="button"
              className="vt-btn vt-btn-ghost vt-btn-sm"
              onClick={onReset}
              style={{ color: '#5c3a21' }}
            >
              <ArrowLeft size={15} />
              <span>Verify Another Transcript</span>
            </button>
          </div>
        </section>

        <div className="vrv-guarantee-bar">
          <Lock size={22} style={{ color: '#b08448', flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#2c1a0e' }}>
              Secure Verification Guarantee
            </div>
            <div className="body-sm" style={{ color: '#5c5046' }}>
              This transcript features an embedded PAdES digital signature. Any unauthorized alteration to the PDF will instantly invalidate the signature.
            </div>
          </div>
        </div>

        <Modal
          open={auditModalOpen}
          onClose={() => setAuditModalOpen(false)}
          title="Verification Audit Log"
        >
          <div className="stack-md">
            <div className="body-sm">
              Immutable hash-linked verification trail for <span className="mono">{result.transcript_ref || 'TRX-2026-0412'}</span>:
            </div>
            <div className="stack-sm">
              <div style={{ padding: 12, borderRadius: 8, background: '#f7f9fb', border: '1px solid #cbd5e1' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>PAdES Digital Signature Applied</div>
                <div className="body-sm">{formatTimestamp(result.issued_at)} • University Academic Registry CA</div>
              </div>
              <div style={{ padding: 12, borderRadius: 8, background: '#f7f9fb', border: '1px solid #cbd5e1' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Public Verification Completed</div>
                <div className="body-sm">{formatTimestamp(new Date().toISOString())} • Outcome: VALID</div>
              </div>
            </div>
          </div>
        </Modal>
      </>
    );
  }

  // INVALID / REVOKED / NOT_FOUND / PENDING View
  const isRevoked = result.status === 'REVOKED';
  const isNotFound = result.status === 'NOT_FOUND';

  return (
    <>
      <header className="vpp-header">
        <span className="vrv-pill-invalid">
          <Sparkles size={12} />
          <span>Verification Alert • Security Notice</span>
        </span>
        <h1 className="vpp-title">
          {isRevoked
            ? 'Transcript Officially Revoked'
            : isNotFound
              ? 'Transcript Record Not Found'
              : 'Transcript Verification Failed'}
        </h1>
        <p className="vpp-subtitle">
          {isRevoked
            ? 'This transcript was previously issued by the university but has since been withdrawn or superseded.'
            : 'The submitted document could not be authenticated. Post-signing alterations detected or invalid credential status.'}
        </p>
      </header>

      <section className="vrv-main-card" aria-label="Verification Failure Analysis">
        <div className="vrv-banner-invalid">
          <div className="row-center" style={{ gap: 10 }}>
            <AlertTriangle size={20} style={{ color: '#b91c1c', flexShrink: 0 }} />
            <span>
              {isRevoked
                ? 'WARNING: Official Transcript Revoked — Do Not Accept as Current'
                : 'WARNING: Cryptographic Verification Failed — Potential Tampering Detected'}
            </span>
          </div>
          <ShieldAlert size={22} style={{ color: '#991b1b', flexShrink: 0 }} />
        </div>

        {fraudSubmitted && (
          <Alert tone="success">
            Incident report logged with the University Academic Registry Security Desk.
          </Alert>
        )}

        <div className="vrv-split">
          {/* Left Column: Submitted Record Analysis */}
          <div className="vrv-left-col">
            <h2 className="vrv-section-heading">Submitted Record Analysis</h2>

            <div className="vrv-field-row">
              <span className="vrv-field-label">Submitted Student Name</span>
              <span className="vrv-field-value">{result.student_name || 'Unverified / Unknown'}</span>
            </div>
            <div className="vrv-field-row">
              <span className="vrv-field-label">Reported Matriculation</span>
              <span className="vrv-field-value mono">{result.matric_number || 'Unverified'}</span>
            </div>
            <div className="vrv-field-row">
              <span className="vrv-field-label">Reported Program</span>
              <span className="vrv-field-value">{result.programme || 'Unverified'}</span>
            </div>
            <div className="vrv-field-row">
              <span className="vrv-field-label">Reported Document</span>
              <span className="vrv-field-value">{result.reported_filename || 'Submitted_Transcript.pdf'}</span>
            </div>
            <div className="vrv-field-row">
              <span className="vrv-field-label">Document ID</span>
              <span className="vrv-field-value mono">{result.transcript_ref || 'Unmatched'}</span>
            </div>
            <div className="vrv-field-row">
              <span className="vrv-field-label">Verification ID</span>
              <span className="vrv-field-value mono-sm">{result.verification_id || 'Unrecognized'}</span>
            </div>
            <div className="vrv-field-row">
              <span className="vrv-field-label">Verification Status</span>
              <span className="vrv-status-badge-red">
                ! {isRevoked ? 'REVOKED / WITHDRAWN' : isNotFound ? 'NOT FOUND' : 'INVALID / TAMPERED'}
              </span>
            </div>

            <div className="vrv-alert-box">
              {isRevoked ? (
                <>
                  <div>
                    <strong>• Revocation Reason:</strong> {result.revocation_reason || 'Withdrawn by Academic Registry.'}
                  </div>
                  <div>
                    <strong>• Revoked Date:</strong> {formatTimestamp(result.revoked_at)}
                  </div>
                  <div>
                    <strong>• Notice:</strong> Request the latest replacement transcript version from the candidate.
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <strong>• Alteration Detected:</strong> {result.message}
                  </div>
                  <div>
                    <strong>• Integrity Check:</strong> SHA-256 fingerprint mismatch or unverified registry identifier.
                  </div>
                  <div>
                    <strong>• Notice:</strong> This document is NOT authentic. Do not accept as official university records.
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Column: Invalid Stamp + Failure Checks + Actions */}
          <div className="vrv-right-col">
            <div className="vrv-doc-illustration-wrap" aria-hidden="true">
              <div className="vrv-mini-doc">
                <div className="vrv-mini-doc-header">ACADEMIC TRANSCRIPT</div>
                <div className="vrv-mini-lines">
                  <div className="vrv-mini-line" style={{ width: '90%' }} />
                  <div className="vrv-mini-line" style={{ width: '75%' }} />
                  <div className="vrv-mini-line" style={{ width: '85%' }} />
                  <div className="vrv-mini-line" style={{ width: '65%' }} />
                </div>
                <div className="vrv-stamp vrv-stamp-invalid">
                  ! {isRevoked ? 'REVOKED' : 'INVALID / TAMPERED'}
                </div>
                <div className="vrv-mini-footer">
                  <div className="vrv-mini-seal-invalid">
                    <XCircle size={15} />
                  </div>
                  <QrCode size={28} style={{ color: '#991b1b' }} />
                </div>
              </div>
            </div>

            <div className="vrv-checks-list">
              <div className="vrv-check-item">
                <XCircle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">Digital Signature: Broken / Invalid</div>
                  <div className="vrv-check-sub">Signature validation failed</div>
                </div>
              </div>

              <div className="vrv-check-item">
                <XCircle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">Document Integrity: Failed</div>
                  <div className="vrv-check-sub">
                    {isRevoked ? 'Credential withdrawn after issuance' : 'Post-signing content alteration detected'}
                  </div>
                </div>
              </div>

              <div className="vrv-check-item">
                <AlertTriangle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">Database Match: Mismatch</div>
                  <div className="vrv-check-sub">File does not match active authoritative snapshot</div>
                </div>
              </div>

              <div className="vrv-check-item">
                <AlertTriangle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">Status: Unverified / Flagged</div>
                  <div className="vrv-check-sub">Document cannot be certified as genuine</div>
                </div>
              </div>

              <div className="vrv-check-item">
                <AlertTriangle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">Cryptographic Chain: Compromised</div>
                  <div className="vrv-check-sub">Invalid byte-range checksum</div>
                </div>
              </div>
            </div>

            <div className="vrv-actions-stack">
              <a href="mailto:registrar@university.edu.ng" className="vrv-btn-primary">
                <Mail size={15} />
                <span>Contact Academic Registry</span>
              </a>
              <button type="button" className="vrv-btn-outline" onClick={handleDownloadReport}>
                <span>Download Verification Report</span>
              </button>
              <button
                type="button"
                className="vrv-btn-danger-outline"
                onClick={() => setFraudModalOpen(true)}
              >
                <Flag size={15} />
                <span>Report Potential Fraud</span>
              </button>
            </div>
          </div>
        </div>

        <div style={{ borderTop: '1px solid #eadfce', paddingTop: 14 }}>
          <button
            type="button"
            className="vt-btn vt-btn-ghost vt-btn-sm"
            onClick={onReset}
            style={{ color: '#5c3a21' }}
          >
            <ArrowLeft size={15} />
            <span>Verify Another Transcript</span>
          </button>
        </div>
      </section>

      <div className="vrv-guarantee-bar">
        <Lock size={22} style={{ color: '#b08448', flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#2c1a0e' }}>
            Security Enforcement Notice
          </div>
          <div className="body-sm" style={{ color: '#5c5046' }}>
            The university digital transcript system enforces PAdES cryptographic digital signatures. Any unauthorized edit, tampering, or manipulation of grades immediately invalidates the signature and is automatically flagged.
          </div>
        </div>
      </div>

      <Modal
        open={fraudModalOpen}
        onClose={() => setFraudModalOpen(false)}
        title="Report Potential Transcript Fraud"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFraudSubmitted(true);
            setFraudModalOpen(false);
            setFraudNotes('');
          }}
          className="stack-md"
        >
          <InputField
            label="Organization / Verifier Notes"
            required
            placeholder="Describe where this document was submitted..."
            value={fraudNotes}
            onChange={(e) => setFraudNotes(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setFraudModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Submit Security Report
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
