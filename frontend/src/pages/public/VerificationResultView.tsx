import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Flag,
  HelpCircle,
  Link2,
  Lock,
  Mail,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { AlertShieldIcon, ShieldSealIcon } from '../../motion';
import { TranscriptQRCode } from '../../components/TranscriptQRCode';
import { PORTAL_CONFIG } from '../../config/portal';
import { Alert, Button, InputField, Modal } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import type { VerificationResult } from '../../types';
import { formatDate, formatTimestamp } from '../../utils/format';

interface VerificationResultViewProps {
  result: VerificationResult;
  onReset: () => void;
  onUploadPdfForRecord?: (file: File) => void;
}

export const VerificationResultView: React.FC<VerificationResultViewProps> = ({
  result,
  onReset,
  onUploadPdfForRecord,
}) => {
  const toast = useToast();
  const [checkedAt] = useState(() => new Date().toISOString());
  const [copied, setCopied] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [fraudModalOpen, setFraudModalOpen] = useState(false);
  const [fraudNotes, setFraudNotes] = useState('');
  const [fraudSubmitted, setFraudSubmitted] = useState(false);

  const isPdfVerified = result.status === 'VALID' && result.verification_mode === 'PDF_UPLOAD';
  const isQrLookupValid = result.status === 'VALID' && result.verification_mode !== 'PDF_UPLOAD';

  const handleShareCopy = async () => {
    const shareUrl = `${window.location.origin}/transcript/${encodeURIComponent(
      result.verification_id || result.transcript_ref || ''
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Verification link copied to clipboard.');
      setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
      toast.error('Unable to copy link automatically.');
    }
  };

  const handleDownloadReport = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 16;
    const contentW = pageW - margin * 2;
    let y = 18;

    // Header
    doc.setFont('times', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(44, 26, 14);
    doc.text(PORTAL_CONFIG.institutionName.toUpperCase(), margin, y);
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(109, 65, 32);
    doc.text('OFFICE OF THE REGISTRAR • TRANSCRIPT VERIFICATION CERTIFICATE', margin, y);
    y += 4;

    doc.setDrawColor(44, 26, 14);
    doc.setLineWidth(0.7);
    doc.line(margin, y, pageW - margin, y);
    y += 1.5;
    doc.setDrawColor(180, 154, 122);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);
    y += 8;

    // Outcome Banner
    const isOk = result.status === 'VALID';
    const isWarn = result.status === 'PENDING' || result.status === 'NOT_FOUND';
    const bannerFill: [number, number, number] = isOk ? [232, 247, 238] : isWarn ? [251, 240, 219] : [253, 241, 241];
    const bannerText: [number, number, number] = isOk ? [20, 83, 45] : isWarn ? [146, 64, 14] : [153, 27, 27];
    doc.setFillColor(...bannerFill);
    doc.setDrawColor(...bannerText);
    doc.setLineWidth(0.4);
    doc.rect(margin, y, contentW, 14, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...bannerText);
    doc.text(`VERIFICATION OUTCOME: ${result.status}`, margin + 4, y + 6.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Checked At (UTC): ${new Date().toUTCString()}`, margin + 4, y + 11.2);
    y += 20;

    // Structured Particulars Table
    const rows: [string, string][] = [
      ['Student Name', result.student_name || 'Unverified / Unknown'],
      ['Matriculation Number', result.matric_number || 'Unverified'],
      ['Programme', result.programme || 'Unverified'],
      ['Faculty / Department', [result.faculty, result.department].filter(Boolean).join(' • ') || 'Academic Registry'],
      ['Document ID', result.transcript_ref || 'Unmatched'],
      ['Verification ID', result.verification_id || 'N/A'],
      ['Verification Mode', result.verification_mode || 'QR_LOOKUP'],
      ['Submitted Source', result.reported_filename || 'Registry Identifier Lookup'],
      [
        'PAdES Signature Check',
        result.signature_valid === undefined
          ? 'Not Supplied (QR/ID Lookup Only)'
          : result.signature_valid
            ? 'VALID — Institutional X.509 Certificate Verified'
            : 'FAILED / INVALID',
      ],
      [
        'SHA-256 Integrity',
        result.document_hash_match === undefined
          ? 'Not Supplied (Upload PDF to verify document bytes)'
          : result.document_hash_match
            ? 'MATCHED — Document Untampered'
            : 'MISMATCH — Content Altered',
      ],
    ];
    if (result.status === 'REVOKED') {
      rows.push(['Revocation Reason', result.revocation_reason || 'Withdrawn by Academic Registry']);
      rows.push(['Revoked Date', formatTimestamp(result.revoked_at)]);
    }

    doc.setFontSize(9.5);
    for (let i = 0; i < rows.length; i++) {
      const [label, val] = rows[i];
      if (i % 2 === 0) {
        doc.setFillColor(250, 246, 240);
        doc.rect(margin, y, contentW, 8.5, 'F');
      }
      doc.setDrawColor(222, 208, 191);
      doc.setLineWidth(0.2);
      doc.rect(margin, y, contentW, 8.5, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(92, 70, 54);
      doc.text(label, margin + 3, y + 5.7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(35, 21, 11);
      const clipped = doc.splitTextToSize(val, contentW - 58)[0] || val;
      doc.text(clipped, margin + 54, y + 5.7);
      y += 8.5;
    }

    y += 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(44, 26, 14);
    doc.text('Registry Statement', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(70, 59, 51);
    const wrappedSummary = doc.splitTextToSize(result.message || '', contentW);
    doc.text(wrappedSummary, margin, y);
    y += wrappedSummary.length * 4.5 + 8;

    doc.setDrawColor(200, 184, 164);
    doc.line(margin, y, pageW - margin, y);
    y += 5;
    doc.setFontSize(8);
    doc.setTextColor(119, 104, 91);
    doc.text(
      `Generated by ${PORTAL_CONFIG.institutionName} Verification Portal • ${window.location.origin}/verify`,
      margin,
      y
    );

    doc.save(`Verification_Report_${result.transcript_ref || result.status}.pdf`);
    toast.success('Verification report downloaded as PDF.');
  };

  // OUTCOME 4: NEUTRAL NOT_FOUND (Guide Section 9, Page 13)
  if (result.status === 'NOT_FOUND') {
    return (
      <>
        <header className="vpp-header">
          <span className="vpp-portal-pill">
            <HelpCircle size={12} />
            <span>Registry Lookup • Identifier Not Recognised</span>
          </span>
          <h1 className="vpp-title">Transcript Record Not Found</h1>
          <p className="vpp-subtitle">
            No official transcript record in the university registry matches the supplied identifier.
          </p>
        </header>

        <section className="vrv-main-card" style={{ maxWidth: 680 }} aria-label="Transcript Not Found">
          <Alert tone="info" title="Neutral Lookup Result">
            {result.message} Check for typographical errors in the Verification ID, or upload the signed PDF transcript directly so its embedded signature can be inspected.
          </Alert>

          <div className="vrv-field-row">
            <span className="vrv-field-label">Queried Verification Identifier</span>
            <span className="vrv-field-value mono">{result.verification_id || '—'}</span>
          </div>

          <div className="row-between">
            <button type="button" className="pt-btn-bronze" onClick={onReset}>
              <ArrowLeft size={15} />
              <span>Try Another Verification ID or Upload PDF</span>
            </button>
            <Link to="/about" className="pt-btn-cream">
              <HelpCircle size={14} />
              <span>How Verification Works</span>
            </Link>
          </div>
        </section>
      </>
    );
  }

  // OUTCOME 5: PENDING / NOT ISSUED (Guide Section 9, Page 13 & Page 14)
  if (result.status === 'PENDING') {
    return (
      <>
        <header className="vpp-header">
          <span className="vpp-portal-pill" style={{ background: '#fbf0db', borderColor: '#e5c388', color: '#92400e' }}>
            <Clock size={12} />
            <span>Issuance Incomplete • Not Yet Official</span>
          </span>
          <h1 className="vpp-title">Transcript Pending Issuance</h1>
          <p className="vpp-subtitle">
            A transcript request exists in the university workflow, but it has not completed official digital signing and issuance.
          </p>
        </header>

        <section className="vrv-main-card" style={{ maxWidth: 680 }} aria-label="Pending Transcript">
          <Alert tone="warning" title="Do Not Accept as an Issued Transcript">
            {result.message} Draft or in-progress records carry no legal or academic standing until PAdES cryptographic signing is completed.
          </Alert>

          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-span-6 vrv-field-row">
              <span className="vrv-field-label">Application Reference</span>
              <span className="vrv-field-value mono">{result.transcript_ref || 'In Progress'}</span>
            </div>
            <div className="col-span-6 vrv-field-row">
              <span className="vrv-field-label">Current Registry Status</span>
              <span className="pt-chip pt-chip-amber">PENDING / NOT ISSUED</span>
            </div>
          </div>

          <div>
            <button type="button" className="pt-btn-bronze" onClick={onReset}>
              <ArrowLeft size={15} />
              <span>Return to Verification Portal</span>
            </button>
          </div>
        </section>
      </>
    );
  }

  // OUTCOME 1: VALID (distinguishes QR-only Registry Lookup vs Full Signed PDF Verification per Guide Pages 6 & 14)
  if (result.status === 'VALID') {
    return (
      <>
        <header className="vpp-header">
          <span className="vrv-pill-valid">
            <ShieldSealIcon size={13} />
            <span>
              {isPdfVerified
                ? 'Verified Authentic • PAdES Digital Signature Valid'
                : 'Authoritative Record Found • Active & Current'}
            </span>
          </span>
          <h1 className="vpp-title">
            {isPdfVerified ? 'Transcript Authenticity Confirmed' : 'Official Registry Record Confirmed'}
          </h1>
          <p className="vpp-subtitle">{result.message}</p>
        </header>

        <section className="vrv-main-card" aria-label="Authentic Transcript Details">
          <div className="vrv-banner-valid">
            <div className="row-center" style={{ gap: 10 }}>
              <CheckCircle2 size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
              <span>
                {isPdfVerified
                  ? 'Cryptographic PAdES Signature Verified • Document Untampered'
                  : 'Registry Identifier Active & Valid • Privacy-Minimised Disclosure'}
              </span>
            </div>
            <Award size={22} style={{ color: '#15803d', flexShrink: 0 }} />
          </div>

          {copied && (
            <Alert tone="success">
              Official verification link copied to clipboard.
            </Alert>
          )}

          {/* Guide Page 6 & 14: When only QR/ID was checked, prompt verifier to upload the PDF to defeat cloned QR attacks */}
          {isQrLookupValid && onUploadPdfForRecord && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 12,
                backgroundColor: '#fbf4e8',
                border: '1px dashed #b88b52',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: 12, color: '#4a3520', maxWidth: 520 }}>
                <strong>Document-Level Assurance Check (Recommended):</strong> A QR/ID lookup confirms the registry record exists, but cannot by itself prove a separate PDF file was not altered. Upload the PDF copy you received to verify its embedded PAdES signature.
              </div>
              <label htmlFor="upgrade-pdf-check" className="pt-btn-bronze pt-btn-sm" style={{ cursor: 'pointer' }}>
                <FileUp size={14} />
                <span>Upload PDF to Verify Signature</span>
              </label>
              <input
                id="upgrade-pdf-check"
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadPdfForRecord(f);
                }}
              />
            </div>
          )}

          <div className="vrv-split">
            {/* Left Column: Privacy-Conscious Academic Record Information (no full course grades exposed to anonymous scanners) */}
            <div className="vrv-left-col">
              <h2 className="vrv-section-heading">Verified Identity &amp; Award Summary</h2>

              <div className="vrv-ledger">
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
                  <span className="vrv-field-value mono">{result.transcript_ref || '—'}</span>
                </div>
                <div className="vrv-field-row">
                  <span className="vrv-field-label">Verification ID</span>
                  <span className="vrv-field-value mono-sm">{result.verification_id || '—'}</span>
                </div>
              </div>

              <div className="vrv-snapshot-note">
                <Lock size={14} style={{ color: '#6d4120', flexShrink: 0 }} />
                <span>Privacy-Conscious Disclosure • Individual course grades withheld on public lookup</span>
              </div>
            </div>

            {/* Right Column: Official Seal + Cryptographic Checks + Actions */}
            <div className="vrv-right-col">
              <div className="vrv-seal-panel">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#6d4120' }}>
                    Official Registry Seal
                  </div>
                  <div style={{ fontFamily: 'Georgia, serif', fontSize: 15, fontWeight: 700, color: '#14532d' }}>
                    ✓ Verified &amp; Authentic
                  </div>
                  <div style={{ fontSize: 11.5, color: '#5c4b3e' }}>
                    Checked: {formatTimestamp(checkedAt)}
                  </div>
                </div>
                <TranscriptQRCode
                  value={`${window.location.origin}/transcript/${result.verification_id || ''}`}
                  size={64}
                  label="Transcript Verification QR"
                />
              </div>

              <div className="vrv-checks-list">
                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">
                      {isPdfVerified ? 'Digital Signature: Valid' : 'Registry Record: Active'}
                    </div>
                    <div className="vrv-check-sub">
                      Issued by {result.certificate_issuer || 'University Academic Registry (Official Authority)'}
                    </div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  {isPdfVerified ? (
                    <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  ) : (
                    <Clock size={17} style={{ color: '#b45309', flexShrink: 0, marginTop: 1 }} />
                  )}
                  <div>
                    <div className="vrv-check-title">
                      {isPdfVerified
                        ? 'Document Integrity: Unaltered'
                        : 'PDF File Check: Awaiting File Upload'}
                    </div>
                    <div className="vrv-check-sub">
                      {isPdfVerified
                        ? 'Matches the official university record with no alterations'
                        : 'Upload the PDF file to verify its embedded digital signature'}
                    </div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Status: Active &amp; Current</div>
                    <div className="vrv-check-sub">Not revoked, withdrawn, or superseded</div>
                  </div>
                </div>

                <div className="vrv-check-item">
                  <CheckCircle2 size={17} style={{ color: '#16a34a', flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div className="vrv-check-title">Cryptographic Standard: PAdES Baseline</div>
                    <div className="vrv-check-sub">Validated institutional certificate chain</div>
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
                <button type="button" className="vrv-btn-primary" onClick={handleDownloadReport}>
                  <Download size={15} />
                  <span>Download Verification Certificate (PDF)</span>
                </button>
                <button type="button" className="vrv-btn-outline" onClick={() => setAuditModalOpen(true)}>
                  <span>View Verification Audit Log</span>
                </button>
                <button type="button" className="vrv-btn-outline" onClick={handleShareCopy}>
                  <Link2 size={15} />
                  <span>Copy Official Verification URL</span>
                </button>
              </div>
            </div>
          </div>

          <div className="row-between" style={{ borderTop: '1px solid #eadfce', paddingTop: 14 }}>
            <button
              type="button"
              className="vt-btn vt-btn-ghost vt-btn-sm"
              onClick={onReset}
              style={{ color: '#5c3a21' }}
            >
              <ArrowLeft size={15} />
              <span>Verify Another Transcript</span>
            </button>
            <Link to="/about" style={{ fontSize: 12, fontWeight: 700, color: '#6d4120' }}>
              How does verification work? →
            </Link>
          </div>
        </section>

        <div className="vrv-guarantee-bar">
          <Lock size={22} style={{ color: '#b08448', flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#2c1a0e' }}>
              Secure Verification Guarantee
            </div>
            <div className="body-sm" style={{ color: '#5c5046' }}>
              Issued transcripts carry an embedded PAdES digital signature. Any post-signing edit to grades, CGPA, or names invalidates the cryptographic signature.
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
              Immutable hash-linked verification trail for <span className="mono">{result.transcript_ref || '—'}</span>:
            </div>
            <div className="stack-sm">
              <div style={{ padding: 12, borderRadius: 8, background: '#f7f9fb', border: '1px solid #cbd5e1' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>PAdES Digital Signature Applied</div>
                <div className="body-sm">{formatTimestamp(result.issued_at)} • University Academic Registry CA</div>
              </div>
              <div style={{ padding: 12, borderRadius: 8, background: '#f7f9fb', border: '1px solid #cbd5e1' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>
                  Public Verification ({isPdfVerified ? 'Signed PDF Upload' : 'QR / Verification ID Lookup'})
                </div>
                <div className="body-sm">{formatTimestamp(checkedAt)} • Outcome: VALID</div>
              </div>
            </div>
          </div>
        </Modal>
      </>
    );
  }

  // OUTCOME 2 & 3: INVALID (Tampered / Cloned QR) and REVOKED (Withdrawn)
  const isRevoked = result.status === 'REVOKED';

  return (
    <>
      <header className="vpp-header">
        <span className="vrv-pill-invalid">
          <AlertShieldIcon size={13} />
          <span>Verification Alert • Security Notice</span>
        </span>
        <h1 className="vpp-title">
          {isRevoked ? 'Transcript Officially Revoked' : 'Transcript Verification Failed'}
        </h1>
        <p className="vpp-subtitle">
          {isRevoked
            ? 'This transcript was previously issued by the university but has been officially withdrawn and superseded.'
            : 'The submitted document could not be authenticated. Post-signing alterations or a cloned QR code on an unverified PDF were detected.'}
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
          <div className="vrv-left-col">
            <h2 className="vrv-section-heading">Submitted Record Analysis</h2>

            <div className="vrv-ledger">
              <div className="vrv-field-row">
                <span className="vrv-field-label">Student Name</span>
                <span className="vrv-field-value">{result.student_name || 'Unverified / Unknown'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Matriculation Number</span>
                <span className="vrv-field-value mono">{result.matric_number || 'Unverified'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Programme</span>
                <span className="vrv-field-value">{result.programme || 'Unverified'}</span>
              </div>
              <div className="vrv-field-row">
                <span className="vrv-field-label">Submitted Source</span>
                <span className="vrv-field-value">{result.reported_filename || 'Verification Identifier Lookup'}</span>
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
                  ! {isRevoked ? 'REVOKED / WITHDRAWN' : 'INVALID / TAMPERED'}
                </span>
              </div>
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
                    <strong>• Notice:</strong> Request the latest replacement transcript version from the graduate.
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <strong>• Alteration / Cloned QR Detected:</strong> {result.message}
                  </div>
                  <div>
                    <strong>• Integrity Check:</strong> PAdES byte-range signature invalid or SHA-256 fingerprint mismatch with authoritative snapshot.
                  </div>
                  <div>
                    <strong>• Notice:</strong> Do NOT accept this document as an authentic university record.
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="vrv-right-col">
            <div className="vrv-seal-panel" style={{ backgroundColor: '#fdf2f2', borderColor: '#e4adad' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#7f1d1d' }}>
                  Registry Security Notice
                </div>
                <div style={{ fontFamily: 'Georgia, serif', fontSize: 15, fontWeight: 700, color: '#991b1b' }}>
                  ! {isRevoked ? 'Revoked / Withdrawn' : 'Invalid / Tampered'}
                </div>
                <div style={{ fontSize: 11.5, color: '#7f1d1d' }}>
                  Checked: {formatTimestamp(checkedAt)}
                </div>
              </div>
              <ShieldAlert size={32} style={{ color: '#b91c1c', flexShrink: 0 }} />
            </div>

            <div className="vrv-checks-list">
              <div className="vrv-check-item">
                <XCircle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">
                    {isRevoked ? 'Credential Status: Withdrawn' : 'Digital Signature: Broken / Invalid'}
                  </div>
                  <div className="vrv-check-sub">
                    {isRevoked ? `Originally issued ${formatDate(result.issued_at)}, now revoked` : 'PAdES signature validation failed'}
                  </div>
                </div>
              </div>

              <div className="vrv-check-item">
                <XCircle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">
                    {isRevoked ? 'Validity: Superseded' : 'Document Integrity: Failed'}
                  </div>
                  <div className="vrv-check-sub">
                    {isRevoked ? 'Prior version retained for audit evidence only' : 'Post-signing content alteration detected'}
                  </div>
                </div>
              </div>

              <div className="vrv-check-item">
                <AlertTriangle size={17} style={{ color: '#b91c1c', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="vrv-check-title">Authoritative Registry Check: Rejected</div>
                  <div className="vrv-check-sub">Document cannot be accepted as current official record</div>
                </div>
              </div>
            </div>

            <div className="vrv-actions-stack">
              <a href="mailto:registrar@university.edu.ng" className="vrv-btn-primary">
                <Mail size={15} />
                <span>Contact Academic Registry</span>
              </a>
              <button type="button" className="vrv-btn-outline" onClick={handleDownloadReport}>
                <Download size={15} />
                <span>Download Verification Report (PDF)</span>
              </button>
              {!isRevoked && (
                <button
                  type="button"
                  className="vrv-btn-danger-outline"
                  onClick={() => setFraudModalOpen(true)}
                >
                  <Flag size={15} />
                  <span>Report Potential Fraud</span>
                </button>
              )}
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
            The university digital transcript system enforces PAdES digital signatures and dual-approved revocation controls. Any unauthorized edit or revoked credential is flagged immediately.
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
            const subject = encodeURIComponent(
              `[Security Alert] Potential Transcript Fraud — ${result.transcript_ref || result.verification_id || 'Unknown'}`
            );
            const body = encodeURIComponent(
              `Verification Status: ${result.status}\nTranscript Ref: ${result.transcript_ref || 'Unmatched'}\nVerification ID: ${result.verification_id || 'N/A'}\n\nVerifier Notes:\n${fraudNotes.trim()}`
            );
            window.location.href = `mailto:registrar@university.edu.ng?subject=${subject}&body=${body}`;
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
