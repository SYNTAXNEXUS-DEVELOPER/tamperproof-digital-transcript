import React, { useState } from 'react';
import { Copy, Download, Printer, ShieldCheck } from 'lucide-react';
import { triggerBlobDownload } from '../api/client';
import { transcriptService } from '../api/services';
import { useToast } from '../context/ToastContext';
import type { StudentResult, TranscriptRequest } from '../types';
import { formatDate, formatGpa, formatTimestamp, formatTranscriptStatus, getTranscriptStatusTone } from '../utils/format';
import { TranscriptQRCode } from './TranscriptQRCode';
import { Button, Modal, StatusPill } from './ui';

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
  const hasPdf = ['GENERATED', 'DIGITALLY_SIGNED', 'ISSUED', 'REVOKED'].includes(transcript.status);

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
    setBusyPdf(true);
    try {
      const blob = await transcriptService.downloadPdf(transcript.id);
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener');
      if (win) {
        win.addEventListener('load', () => win.print());
      } else {
        window.print();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      window.print();
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Transcript Preview — ${transcript.reference_code}`} size="lg">
      <div className="stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="body-sm" style={{ color: '#6b5d52' }}>
            Version {transcript.version}
            {transcript.supersedes_ref ? ` (Supersedes ${transcript.supersedes_ref})` : ''}
          </div>
          <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button type="button" variant="outline" size="sm" onClick={handlePrintPdf} disabled={busyPdf}>
              <Printer size={14} />
              <span>Print PDF</span>
            </Button>
            {hasPdf && (
              <Button type="button" variant="primary" size="sm" onClick={handleDownloadPdf} loading={busyPdf}>
                <Download size={14} />
                <span>Download Signed PDF</span>
              </Button>
            )}
          </div>
        </div>

        <div
          style={{
            border: '1px solid var(--color-outline-variant)',
            borderRadius: 'var(--radius-default)',
            padding: 'clamp(14px, 3vw, 24px)',
            backgroundColor: 'var(--color-surface-lowest)',
          }}
        >
          <div
            className="row-between"
            style={{
              paddingBottom: 'var(--space-4)',
              borderBottom: '2px solid var(--color-primary)',
              marginBottom: 'var(--space-5)',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div>
              <div className="headline-sm" style={{ color: 'var(--color-primary)' }}>
                UNIVERSITY ACADEMIC REGISTRY
              </div>
              <div className="label-md" style={{ color: 'var(--color-on-surface-variant)' }}>
                Official Academic Transcript (Version {transcript.version})
              </div>
            </div>
            <StatusPill tone={getTranscriptStatusTone(transcript.status)}>
              {formatTranscriptStatus(transcript.status)}
            </StatusPill>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 'var(--space-4)',
              marginBottom: 'var(--space-6)',
            }}
          >
            <div className="stack-sm">
              <div>
                <span className="body-sm">Student Name: </span>
                <strong>{transcript.student_name}</strong>
              </div>
              <div>
                <span className="body-sm">Matriculation Number: </span>
                <span className="mono">{transcript.matric_number}</span>
              </div>
              <div>
                <span className="body-sm">Department: </span>
                <span>{transcript.department}</span>
              </div>
              <div>
                <span className="body-sm">Programme: </span>
                <span>{transcript.programme}</span>
              </div>
            </div>
            <div className="stack-sm">
              <div>
                <span className="body-sm">Recipient: </span>
                <span>{transcript.recipient_name} — {transcript.recipient_organization}</span>
              </div>
              <div>
                <span className="body-sm">Issued Date: </span>
                <span>{formatDate(transcript.issued_at)}</span>
              </div>
              <div>
                <span className="body-sm">CGPA: </span>
                <strong className="tabular-nums">
                  {formatGpa(transcript.cgpa, transcript.gpa_scale)}
                </strong>
                {transcript.award_class ? ` (${transcript.award_class})` : ''}
              </div>
            </div>
          </div>

          <div className="vt-table-wrap" style={{ marginBottom: 'var(--space-5)' }}>
            <table className="vt-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Course Code</th>
                  <th>Course Title</th>
                  <th style={{ textAlign: 'right' }}>Units</th>
                  <th style={{ textAlign: 'right' }}>Score</th>
                  <th style={{ textAlign: 'right' }}>Grade</th>
                </tr>
              </thead>
              <tbody>
                {studentResults.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
                      No approved course results recorded for this student.
                    </td>
                  </tr>
                ) : (
                  studentResults.map((r) => (
                    <tr key={r.id}>
                      <td>{r.session_name} ({r.semester})</td>
                      <td className="mono">{r.course_code}</td>
                      <td>{r.course_title}</td>
                      <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.credit_unit}</td>
                      <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.score}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{r.grade}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {transcript.approval_records && transcript.approval_records.length > 0 && (
            <div style={{ marginBottom: 'var(--space-5)', fontSize: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Approval &amp; Review Audit Trail</div>
              {transcript.approval_records.map((ar) => (
                <div key={ar.id} style={{ color: '#4b3f36', marginBottom: 2 }}>
                  • <strong>{ar.decision}</strong> by {ar.reviewer_name} ({ar.reviewer_role}) on {formatTimestamp(ar.decided_at)} — {ar.notes}
                </div>
              ))}
            </div>
          )}

          <div
            className="row-between"
            style={{
              paddingTop: 'var(--space-4)',
              borderTop: '1px solid var(--color-outline-variant)',
              flexWrap: 'wrap',
              gap: 14,
            }}
          >
            <div className="row-center" style={{ flex: '1 1 240px' }}>
              <ShieldCheck size={20} style={{ color: 'var(--color-tertiary)', flexShrink: 0 }} />
              <div className="stack-sm" style={{ gap: 2 }}>
                <span className="label-md" style={{ color: 'var(--color-tertiary)' }}>
                  PAdES Cryptographic Signature &amp; Verification
                </span>
                <span className="mono-sm" style={{ color: 'var(--color-on-surface-variant)', display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {transcript.verification_id
                    ? (
                      <>
                        <span>Verification Code: <strong>{transcript.verification_id}</strong></span>
                        <button
                          type="button"
                          className="vt-btn vt-btn-ghost vt-btn-sm"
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
                      </>
                    )
                    : 'Verification code assigned upon signing and issuance'}
                </span>
                {transcript.sha256_hash && (
                  <span className="mono-sm" style={{ color: 'var(--color-on-surface-variant)', wordBreak: 'break-all' }}>
                    SHA-256: {transcript.sha256_hash.slice(0, 24)}…
                  </span>
                )}
              </div>
            </div>
            <div
              style={{
                padding: 10,
                border: '1px solid var(--color-outline-variant)',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#ffffff',
              }}
            >
              <TranscriptQRCode
                value={`${window.location.origin}/transcript/${transcript.verification_id || transcript.reference_code}`}
                size={108}
                label={`QR Code for ${transcript.reference_code}`}
              />
              <span className="label-sm" style={{ fontWeight: 700 }}>SCAN TO VERIFY</span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
