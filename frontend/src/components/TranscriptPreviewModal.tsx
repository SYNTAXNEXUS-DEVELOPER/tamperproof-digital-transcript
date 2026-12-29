import React, { useState } from 'react';
import { Copy, Download, Printer, ShieldCheck } from 'lucide-react';
import { triggerBlobDownload } from '../api/client';
import { transcriptService } from '../api/services';
import { useToast } from '../context/ToastContext';
import type { StudentResult, TranscriptRequest } from '../types';
import { formatDate, formatGpa, formatTimestamp, formatTranscriptStatus, getTranscriptStatusTone } from '../utils/format';
import { TranscriptQRCode } from './TranscriptQRCode';
import { Button, Modal, StatusPill } from './ui';
import './transcript-document.css';

interface TranscriptPreviewModalProps {
  open: boolean;
  onClose: () => void;
  transcript: TranscriptRequest | null;
  results: StudentResult[];
}

export const TranscriptPreviewModal: React.FC<TranscriptPreviewModalProps> = ({
  open,
  onClose,
  transcript,
  results,
}) => {
  const toast = useToast();
  const [busyPdf, setBusyPdf] = useState(false);

  if (!transcript) return null;

  const studentResults = results.filter((r) => r.student_id === transcript.student_id && r.approved);
  const totalCredits = studentResults.reduce((sum, r) => sum + (Number(r.credit_unit) || 0), 0);
  const hasPdf = ['GENERATED', 'DIGITALLY_SIGNED', 'ISSUED', 'REVOKED'].includes(transcript.status);
  const isIssued = transcript.status === 'ISSUED';
  const isDraft = !isIssued;
  // QR and verification code exist only once the transcript is issued.
  const showVerification = isIssued && Boolean(transcript.verification_id);
  const downloadLabel =
    transcript.status === 'ISSUED' || transcript.status === 'DIGITALLY_SIGNED'
      ? 'Download Signed PDF'
      : transcript.status === 'REVOKED'
        ? 'Download Draft PDF (Revoked)'
        : 'Download Draft PDF';

  const handleDownloadPdf = async () => {
    setBusyPdf(true);
    try {
      const blob = await transcriptService.downloadPdf(transcript.id);
      triggerBlobDownload(blob, `${transcript.reference_code}-v${transcript.version}.pdf`);
      toast.success(`Downloaded ${transcript.reference_code}-v${transcript.version}.pdf`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'PDF not yet generated for this transcript.');
    } finally {
      setBusyPdf(false);
    }
  };

  const handlePrintPdf = async () => {
    if (!hasPdf) {
      window.print();
      return;
    }
    setBusyPdf(true);
    try {
      const blob = await transcriptService.downloadPdf(transcript.id);
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (win) {
        win.addEventListener('load', () => {
          try {
            win.print();
          } catch {
            // Browser PDF viewer handles printing via toolbar
          }
        });
      } else {
        window.print();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      window.print();
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Transcript Preview — ${transcript.reference_code}`} size="lg">
      <div className="stack-md">
        <div className="row-between vt-no-print" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="body-sm" style={{ color: '#6b5d52' }}>
            Version {transcript.version}
            {transcript.supersedes_ref ? ` (Supersedes ${transcript.supersedes_ref})` : ''}
          </div>
          <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button type="button" variant="outline" size="sm" onClick={handlePrintPdf} disabled={busyPdf}>
              <Printer size={14} />
              <span>{isIssued ? 'Print Official Sheet' : 'Print Draft Sheet'}</span>
            </Button>
            {hasPdf && (
              <Button type="button" variant="primary" size="sm" onClick={handleDownloadPdf} loading={busyPdf}>
                <Download size={14} />
                <span>{downloadLabel}</span>
              </Button>
            )}
          </div>
        </div>

        <article className="vt-transcript-sheet" aria-label="Official Academic Transcript Document">
          {isDraft && (
            <div className="vt-transcript-watermark" aria-hidden="true">
              {transcript.status === 'REVOKED' ? 'REVOKED' : 'DRAFT • PENDING ISSUANCE'}
            </div>
          )}

          <div className="vt-transcript-inner">
            {/* Institutional Letterhead */}
            <header className="vt-ts-letterhead">
              <div className="vt-ts-brand">
                <svg className="vt-ts-crest" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                  <path
                    d="M24 4L8 10.5V22.5C8 33.1 14.8 42.6 24 45.5C33.2 42.6 40 33.1 40 22.5V10.5L24 4Z"
                    fill="#f8fafc"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  />
                  <path
                    d="M16 19.5L24 15.5L32 19.5L24 23.5L16 19.5Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path d="M19 21.5V27.5C19 29.2 21.2 30.5 24 30.5C26.8 30.5 29 29.2 29 27.5V21.5" stroke="currentColor" strokeWidth="1.8" />
                </svg>
                <div>
                  <div className="vt-ts-univ">Office of the Registrar • Academic Affairs</div>
                  <div className="vt-ts-doc-title">OFFICIAL ACADEMIC TRANSCRIPT</div>
                  <div className="vt-ts-doc-sub">Certified Institutional Academic Record (Version {transcript.version})</div>
                </div>
              </div>

              <div className="vt-ts-ref-box">
                <div className="vt-ts-ref-code">{transcript.reference_code}</div>
                <div style={{ marginTop: 4 }}>
                  <StatusPill tone={getTranscriptStatusTone(transcript.status)}>
                    {formatTranscriptStatus(transcript.status)}
                  </StatusPill>
                </div>
              </div>
            </header>
            <div className="vt-ts-rule" />

            {/* Student & Degree Ledger */}
            <section className="vt-ts-ledger" aria-label="Student and Degree Particulars">
              <div className="vt-ts-ledger-col">
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Student Name</span>
                  <span className="vt-ts-value">{transcript.student_name}</span>
                </div>
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Matriculation No.</span>
                  <span className="vt-ts-value mono">{transcript.matric_number}</span>
                </div>
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Department</span>
                  <span className="vt-ts-value">{transcript.department}</span>
                </div>
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Programme</span>
                  <span className="vt-ts-value">{transcript.programme}</span>
                </div>
              </div>

              <div className="vt-ts-ledger-col">
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Recipient</span>
                  <span className="vt-ts-value">{transcript.recipient_organization}</span>
                </div>
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Attention</span>
                  <span className="vt-ts-value">{transcript.recipient_name}</span>
                </div>
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Date Issued</span>
                  <span className="vt-ts-value">{formatDate(transcript.issued_at)}</span>
                </div>
                <div className="vt-ts-field">
                  <span className="vt-ts-label">Cumulative GPA</span>
                  <span className="vt-ts-value tabular-nums">
                    {formatGpa(transcript.cgpa, transcript.gpa_scale)}
                    {transcript.award_class ? ` • ${transcript.award_class}` : ''}
                  </span>
                </div>
              </div>
            </section>

            {/* Academic Record Table */}
            <div className="vt-ts-section-heading">Certified Academic Coursework</div>
            <div className="vt-ts-table-wrap">
              <table className="vt-ts-table">
                <thead>
                  <tr>
                    <th>Session / Term</th>
                    <th>Code</th>
                    <th>Course Title</th>
                    <th className="vt-ts-num">Units</th>
                    <th className="vt-ts-num">Score</th>
                    <th className="vt-ts-num">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {studentResults.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: '16px 10px' }}>
                        No approved course results recorded for this student yet.
                      </td>
                    </tr>
                  ) : (
                    studentResults.map((r) => (
                      <tr key={r.id}>
                        <td>{r.session_name} ({r.semester})</td>
                        <td className="mono">{r.course_code}</td>
                        <td>{r.course_title}</td>
                        <td className="vt-ts-num">{r.credit_unit}</td>
                        <td className="vt-ts-num">{r.score}</td>
                        <td className="vt-ts-num" style={{ fontWeight: 700 }}>{r.grade}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {studentResults.length > 0 && (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Cumulative Summary ({studentResults.length} Courses)</td>
                      <td className="vt-ts-num">{totalCredits}</td>
                      <td className="vt-ts-num" colSpan={2}>
                        CGPA: {formatGpa(transcript.cgpa, transcript.gpa_scale)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {transcript.approval_records && transcript.approval_records.length > 0 && (
              <div style={{ marginBottom: 14, fontSize: 11.5, color: '#334155' }}>
                <div className="vt-ts-section-heading" style={{ marginBottom: 4 }}>
                  Institutional Review &amp; Authorization Log
                </div>
                {transcript.approval_records.map((ar) => (
                  <div key={ar.id} style={{ marginBottom: 2 }}>
                    • <strong>{ar.decision}</strong> — {ar.reviewer_name} ({ar.reviewer_role}) on {formatTimestamp(ar.decided_at)}
                    {ar.notes ? `: ${ar.notes}` : ''}
                  </div>
                ))}
              </div>
            )}

            {/* Official Attestation & Cryptographic Seal */}
            <footer className="vt-ts-footer">
              <div className="vt-ts-attest">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#0f172a', fontWeight: 700 }}>
                  <ShieldCheck size={16} style={{ color: '#006a63', flexShrink: 0 }} />
                  <span>
                    {isIssued
                      ? 'PAdES-LTA Cryptographic Seal & Tamper-Evident Verification'
                      : transcript.status === 'REVOKED'
                        ? 'Revoked Transcript - No Longer Valid for Verification'
                        : 'Draft Preview - Not Signed or Issued'}
                  </span>
                </div>
                <div>
                  {showVerification ? (
                    <span className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>Verification ID: <strong>{transcript.verification_id}</strong></span>
                      <button
                        type="button"
                        className="vt-btn vt-btn-ghost vt-btn-sm vt-no-print"
                        style={{ padding: '2px 6px', minHeight: 'auto' }}
                        onClick={async () => {
                          try {
                            await navigator.clipboard?.writeText(transcript.verification_id || '');
                            toast.success('Verification code copied.');
                          } catch {
                            toast.error('Unable to copy code.');
                          }
                        }}
                        title="Copy verification code"
                      >
                        <Copy size={12} /> Copy
                      </button>
                    </span>
                  ) : (
                    <span>
                      {isIssued
                        ? 'Verification details are not available for this transcript yet.'
                        : 'Verification code and QR code are available only after issuance.'}
                    </span>
                  )}
                </div>
                {showVerification && transcript.sha256_hash && (
                  <div className="mono" style={{ fontSize: 10.5, color: '#475569', wordBreak: 'break-all' }}>
                    SHA-256: {transcript.sha256_hash}
                  </div>
                )}
                <div className="vt-ts-sig-line">
                  {isIssued ? 'Authorized Registrar / Digital Signing Seal' : 'Signature and seal are applied at issuance'}
                </div>
              </div>

              <div className="vt-ts-verify-box">
                {showVerification ? (
                  <TranscriptQRCode
                    value={`${window.location.origin}/transcript/${transcript.verification_id}`}
                    size={86}
                  />
                ) : (
                  <div
                    style={{
                      width: 86,
                      height: 86,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      border: '1px dashed #cbd5e1',
                      borderRadius: 8,
                      color: '#64748b',
                      fontSize: 10.5,
                      lineHeight: '14px',
                      padding: 6,
                      boxSizing: 'border-box',
                    }}
                  >
                    QR code available after issuance
                  </div>
                )}
              </div>
            </footer>
          </div>
        </article>
      </div>
    </Modal>
  );
};
