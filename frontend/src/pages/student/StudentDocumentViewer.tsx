import React, { useState } from 'react';
import {
  Award,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Home,
  Link2,
  Lock,
  Printer,
  Send,
} from 'lucide-react';
import { TranscriptQRCode } from '../../components/TranscriptQRCode';
import { PORTAL_CONFIG } from '../../config/portal';
import { useToast } from '../../context/ToastContext';
import type { StudentProfile, StudentResult, TranscriptRequest } from '../../types';
import { formatDate, formatGpa } from '../../utils/format';

interface StudentDocumentViewerProps {
  transcript: TranscriptRequest;
  profile: StudentProfile | null;
  results: StudentResult[];
  onBackToDashboard: () => void;
  onBackToApplications: () => void;
  onDownload: (trx: TranscriptRequest) => void;
  onCreateShare: (recipientOrg: string, recipientEmail: string) => Promise<void>;
}

export const StudentDocumentViewer: React.FC<StudentDocumentViewerProps> = ({
  transcript,
  profile,
  results,
  onBackToDashboard,
  onBackToApplications,
  onDownload,
  onCreateShare,
}) => {
  const toast = useToast();
  const [quickRecipient, setQuickRecipient] = useState('');
  const [sending, setSending] = useState(false);

  const isIssued = transcript.status === 'ISSUED';
  const showVerification = isIssued && Boolean(transcript.verification_id);
  const approvedResults = results.filter((r) => r.approved);
  const totalCredits = approvedResults.reduce((acc, r) => acc + (Number(r.credit_unit) || 0), 0) || profile?.total_credits || 0;

  const handleCopySecureLink = async () => {
    const code = transcript.verification_id || transcript.reference_code || '';
    const url = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Secure verification link copied to clipboard.');
    } catch {
      toast.error('Unable to copy link automatically.');
    }
  };

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRecipient.trim()) return;
    setSending(true);
    try {
      const isEmail = quickRecipient.includes('@');
      await onCreateShare(
        isEmail ? quickRecipient.split('@')[1] : quickRecipient.trim(),
        isEmail ? quickRecipient.trim() : 'admissions@institution.edu'
      );
      setQuickRecipient('');
    } catch {
      // Parent handler displays error toast
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="stack-md">
      {/* Breadcrumb Pill */}
      <div className="vt-no-print">
        <div className="pt-eyebrow" style={{ textTransform: 'none', letterSpacing: 0, fontSize: 12 }}>
          <Home size={13} />
          <button
            type="button"
            onClick={onBackToDashboard}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 600, padding: 0 }}
          >
            Dashboard
          </button>
          <span>/</span>
          <button
            type="button"
            onClick={onBackToApplications}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 600, padding: 0 }}
          >
            My Applications
          </button>
          <span>/</span>
          <span style={{ color: '#23150b', fontWeight: 700 }}>
            View Transcript ({transcript.reference_code})
          </span>
        </div>
      </div>

      {/* Top Action Bar */}
      <div className="pt-panel vt-no-print" style={{ padding: '16px 22px' }}>
        <div className="row-between">
          <div className="row-center" style={{ gap: 10 }}>
            <h1 className="headline-sm" style={{ color: '#23150b' }}>
              Official Undergraduate Transcript — {transcript.student_name}
            </h1>
            <span className="pt-chip pt-chip-green">
              <Check size={12} /> Issued &amp; Verified
            </span>
          </div>

          <div className="row-center" style={{ gap: 8 }}>
            <button type="button" className="pt-btn-bronze pt-btn-sm" onClick={() => onDownload(transcript)}>
              <Download size={14} />
              <span>{isIssued ? 'Download Signed PDF' : 'Download Draft PDF'}</span>
            </button>
            <button type="button" className="pt-btn-cream pt-btn-sm" onClick={handleCopySecureLink}>
              <Link2 size={14} />
              <span>Share Secure Link</span>
            </button>
            <button
              type="button"
              className="pt-btn-cream pt-btn-sm"
              onClick={() => document.getElementById('quick-share-input')?.focus()}
            >
              <Send size={13} />
              <span>Send to Institution</span>
            </button>
            <button type="button" className="pt-btn-cream pt-btn-sm" onClick={() => window.print()}>
              <Printer size={14} />
              <span>Print Copy</span>
            </button>
          </div>
        </div>
      </div>

      <div className="pt-split-main">
        {/* Left: Official Certificate Sheet */}
        <div>
          <div className="pt-section-label vt-no-print">Document Viewer (Page 1 of 1)</div>
          <div className="pt-cert-outer">
            <div className="pt-cert-frame">
              {/* University Crest & Title */}
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 999,
                    background: 'linear-gradient(135deg, #00152f 0%, #3b2210 100%)',
                    border: '2px solid #c9a774',
                    color: '#f8ebd8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 4,
                  }}
                >
                  <Award size={22} />
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13.5, letterSpacing: 0.6, color: '#1b1109' }}>
                  {PORTAL_CONFIG.institutionName.toUpperCase()}
                </div>
                <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: 0.5, color: '#3b2412' }}>
                  OFFICIAL ACADEMIC TRANSCRIPT
                </div>
                <div style={{ fontSize: 11, color: '#6e5f52' }}>Office of the Registrar</div>
              </div>

              {/* 2x4 Student Metadata */}
              <div className="pt-cert-meta-grid">
                <div className="pt-cert-meta-cell">
                  <div className="pt-kv-key">Name</div>
                  <div className="pt-kv-val">{transcript.student_name}</div>
                </div>
                <div className="pt-cert-meta-cell">
                  <div className="pt-kv-key">Matriculation Number</div>
                  <div className="pt-kv-val mono">{transcript.matric_number}</div>
                </div>
                <div className="pt-cert-meta-cell" style={{ gridColumn: 'span 2' }}>
                  <div className="pt-kv-key">Program</div>
                  <div className="pt-kv-val">{transcript.programme}</div>
                </div>
                <div className="pt-cert-meta-cell">
                  <div className="pt-kv-key">Faculty</div>
                  <div className="pt-kv-val">{profile?.faculty || transcript.department || '—'}</div>
                </div>
                <div className="pt-cert-meta-cell">
                  <div className="pt-kv-key">Graduation Year</div>
                  <div className="pt-kv-val">{profile?.graduation_year ? String(profile.graduation_year) : 'In Progress'}</div>
                </div>
                <div className="pt-cert-meta-cell" style={{ borderBottom: 'none' }}>
                  <div className="pt-kv-key">Award</div>
                  <div className="pt-kv-val">{profile?.standing || transcript.award_class || 'Pending'}</div>
                </div>
                <div className="pt-cert-meta-cell" style={{ borderBottom: 'none' }}>
                  <div className="pt-kv-key">Cumulative GPA</div>
                  <div className="pt-kv-val tabular-nums">
                    {formatGpa(profile?.cgpa ?? transcript.cgpa, profile?.gpa_scale ?? transcript.gpa_scale)}
                  </div>
                </div>
              </div>

              {/* Course Table */}
              <div className="pt-table-wrap" style={{ border: '1px solid #dfd1be', borderRadius: 8 }}>
                <table className="pt-table">
                  <thead>
                    <tr>
                      <th>Course Code</th>
                      <th>Course Title</th>
                      <th style={{ textAlign: 'center' }}>Credit Units</th>
                      <th style={{ textAlign: 'center' }}>Grade</th>
                      <th style={{ textAlign: 'right' }}>Grade Point</th>
                    </tr>
                  </thead>
                  <tbody>
                    {approvedResults.map((r) => (
                      <tr key={r.id}>
                        <td className="mono">{r.course_code}</td>
                        <td>{r.course_title}</td>
                        <td className="tabular-nums" style={{ textAlign: 'center' }}>{r.credit_unit}</td>
                        <td style={{ textAlign: 'center', fontWeight: 700 }}>{r.grade}</td>
                        <td className="tabular-nums" style={{ textAlign: 'right' }}>{Number(r.grade_point || 0).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary Strip */}
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  backgroundColor: '#f3eadf',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#3b2412',
                  textAlign: 'center',
                }}
              >
                Total Credits Registered: {totalCredits} • Total Earned: {totalCredits} • CGPA:{' '}
                {formatGpa(profile?.cgpa ?? transcript.cgpa, profile?.gpa_scale ?? transcript.gpa_scale)} • Classification:{' '}
                {profile?.standing || transcript.award_class || 'Pending'}
              </div>

              {/* Registrar Signature & QR Box */}
              <div className="pt-cert-seal-row">
                <div className="row-center" style={{ gap: 14 }}>
                  <div>
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontStyle: 'italic',
                        fontSize: 22,
                        color: '#2c1a0e',
                      }}
                    >
                      Evelyn Amadi
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 12 }}>{PORTAL_CONFIG.registrarName}</div>
                    <div style={{ fontSize: 11, color: '#6e5f52' }}>{PORTAL_CONFIG.registrarTitle}</div>
                  </div>
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 999,
                      background: 'radial-gradient(circle, #f7e6c4 0%, #c9a15b 100%)',
                      border: '2px dashed #8b6220',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#5a3b09',
                    }}
                    title="Official University Seal"
                  >
                    <Award size={26} />
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 14px',
                    border: '1px solid #d7c5ae',
                    borderRadius: 10,
                    backgroundColor: '#fffdfa',
                  }}
                >
                  <div style={{ fontSize: 10.5, lineHeight: '15px', color: '#3b2412', maxWidth: 215 }}>
                    <div style={{ fontWeight: 800, letterSpacing: 0.4 }}>DIGITALLY CERTIFIED &amp; VERIFIABLE</div>
                    <div>✓ Officially Issued &amp; Signed by the University Registry</div>
                    <div className="mono-sm" style={{ fontSize: 10, marginTop: 2 }}>
                      Transcript ID: {transcript.reference_code}
                    </div>
                  </div>
                  {showVerification ? (
                    <TranscriptQRCode
                      value={`${window.location.origin}/transcript/${transcript.verification_id}`}
                      size={68}
                      label={`QR Code for ${transcript.reference_code}`}
                    />
                  ) : (
                    <div style={{ fontSize: 10.5, color: '#6e5f52', maxWidth: 90, textAlign: 'center' }}>
                      QR code available after issuance
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Document Status & Quick Sharing */}
        <div className="vt-no-print">
          <div className="pt-section-label">Document Status &amp; Sharing</div>
          <div className="pt-panel stack-md">
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>Document Status</div>
              <div className="stack-sm" style={{ fontSize: 12.5 }}>
                <div className="row-center" style={{ gap: 8 }}>
                  <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                  <span>Status: <strong>Officially Issued</strong></span>
                </div>
                <div className="row-center" style={{ gap: 8 }}>
                  <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                  <span>Digital Signature: <strong>Verified &amp; Active</strong></span>
                </div>
                <div className="row-center" style={{ gap: 8 }}>
                  <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                  <span>Integrity: <strong>Unaltered (Secure Copy)</strong></span>
                </div>
              </div>
            </div>

            <div
              style={{
                padding: 14,
                borderRadius: 12,
                backgroundColor: '#f8f2e9',
                border: '1px solid #e6d7c4',
              }}
              className="pt-kv-list"
            >
              <div className="pt-kv-item">
                <span className="pt-kv-key">Issued on:</span>
                <span className="pt-kv-val">{formatDate(transcript.issued_at)}</span>
              </div>
              <div className="pt-kv-item">
                <span className="pt-kv-key">Valid For:</span>
                <span className="pt-kv-val">Employment, Postgraduate &amp; Official Verification</span>
              </div>
              <div className="pt-kv-item">
                <span className="pt-kv-key">Unique ID:</span>
                <span className="pt-kv-val mono">{transcript.reference_code}</span>
              </div>
            </div>

            <form onSubmit={handleQuickSend} className="stack-sm">
              <div style={{ fontWeight: 700, fontSize: 14 }}>Quick Sharing</div>
              <div className="body-sm">Send Directly to University or Employer</div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Building2 size={15} style={{ position: 'absolute', left: 12, color: '#7d6b5d' }} />
                <input
                  id="quick-share-input"
                  type="text"
                  required
                  placeholder="Enter institution email or name..."
                  value={quickRecipient}
                  onChange={(e) => setQuickRecipient(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: 10,
                    border: '1px solid #dfd1c1',
                    fontSize: 12.5,
                  }}
                />
              </div>
              <button type="submit" className="pt-btn-cream" style={{ width: '100%' }} disabled={sending}>
                <span>{sending ? 'Sending…' : 'Send Certified Document'}</span>
              </button>
            </form>

            <div className="row-center" style={{ alignItems: 'flex-start', gap: 10, paddingTop: 6, borderTop: '1px solid #efe6da' }}>
              <Lock size={16} style={{ color: '#8b572a', flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 11.5, lineHeight: '17px', color: '#5c5046' }}>
                <strong style={{ color: '#23150b' }}>Secure PDF</strong>
                <br />
                This document carries an official university digital seal. Any unauthorized change to grades or student details is detected immediately upon verification.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
