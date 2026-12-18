import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { StudentResult, TranscriptRequest } from '../types';
import { formatDate, formatGpa, formatTranscriptStatus, getTranscriptStatusTone } from '../utils/format';
import { TranscriptQRCode } from './TranscriptQRCode';
import { Modal, StatusPill } from './ui';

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
  if (!transcript) return null;

  const studentResults = results.filter((r) => r.student_id === transcript.student_id && r.approved);

  return (
    <Modal open={open} onClose={onClose} title={`Transcript Preview — ${transcript.reference_code}`} size="lg">
      <div
        style={{
          border: '1px solid var(--color-outline-variant)',
          borderRadius: 'var(--radius-default)',
          padding: 'var(--space-6)',
          backgroundColor: 'var(--color-surface-lowest)',
        }}
      >
        <div
          className="row-between"
          style={{
            paddingBottom: 'var(--space-4)',
            borderBottom: '2px solid var(--color-primary)',
            marginBottom: 'var(--space-5)',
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

        <div className="grid-12" style={{ gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
          <div className="col-span-6 stack-sm">
            <div>
              <span className="body-sm">Student Name: </span>
              <strong>{transcript.student_name}</strong>
            </div>
            <div>
              <span className="body-sm">Matriculation Number: </span>
              <span className="mono">{transcript.matric_number}</span>
            </div>
            <div>
              <span className="body-sm">Programme: </span>
              <span>{transcript.programme}</span>
            </div>
          </div>
          <div className="col-span-6 stack-sm">
            <div>
              <span className="body-sm">Recipient: </span>
              <span>{transcript.recipient_organization}</span>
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
            </div>
          </div>
        </div>

        <div className="vt-table-wrap" style={{ marginBottom: 'var(--space-5)' }}>
          <table className="vt-table">
            <thead>
              <tr>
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
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
                    No approved course results loaded for this student.
                  </td>
                </tr>
              ) : (
                studentResults.map((r) => (
                  <tr key={r.id}>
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

        <div
          className="row-between"
          style={{
            paddingTop: 'var(--space-4)',
            borderTop: '1px solid var(--color-outline-variant)',
          }}
        >
          <div className="row-center">
            <ShieldCheck size={18} style={{ color: 'var(--color-tertiary)' }} />
            <div className="stack-sm" style={{ gap: 2 }}>
              <span className="label-md" style={{ color: 'var(--color-tertiary)' }}>
                PAdES Cryptographic Signature Area
              </span>
              <span className="mono-sm" style={{ color: 'var(--color-on-surface-variant)' }}>
                {transcript.verification_id
                  ? `Verification ID: ${transcript.verification_id}`
                  : 'Verification ID assigned upon signing and issuance'}
              </span>
            </div>
          </div>
          <div
            style={{
              padding: 8,
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <TranscriptQRCode
              value={`${window.location.origin}/transcript/${transcript.verification_id || transcript.reference_code}`}
              size={58}
              label={`QR Code for ${transcript.reference_code}`}
            />
            <span className="label-sm">SCAN TO VERIFY</span>
          </div>
        </div>
      </div>
    </Modal>
  );
};
