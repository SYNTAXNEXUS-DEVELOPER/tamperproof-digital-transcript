import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileKey2,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { KeyAnchorIcon } from '../../motion';
import { signingService } from '../../api/services';
import { Modal } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import type { SigningServiceStatus, TranscriptRequest } from '../../types';
import { formatDate, formatTimestamp } from '../../utils/format';

interface SigningControlPanelProps {
  status: SigningServiceStatus | null;
  transcripts: TranscriptRequest[];
  busy: boolean;
  onGenerateOne: (id: string) => Promise<void>;
  onSignOne: (id: string) => Promise<void>;
  onBatchSign: () => Promise<void>;
  onRevokeRequest: (trx: TranscriptRequest) => void;
}

export const SigningControlPanel: React.FC<SigningControlPanelProps> = ({
  status,
  transcripts,
  busy,
  onGenerateOne,
  onSignOne,
  onBatchSign,
  onRevokeRequest,
}) => {
  const toast = useToast();
  const [subTab, setSubTab] = useState<'signed' | 'queue' | 'revoked'>('signed');
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [testing, setTesting] = useState(false);

  const signedList = transcripts.filter((t) => t.status === 'ISSUED');
  const queueList = transcripts.filter((t) => t.status === 'APPROVED' || t.status === 'GENERATED');
  const generatedList = transcripts.filter((t) => t.status === 'GENERATED');
  const revokedList = transcripts.filter((t) => t.status === 'REVOKED');

  const rows = subTab === 'signed' ? signedList : subTab === 'queue' ? queueList : revokedList;

  const handleKeyTest = async () => {
    setTesting(true);
    try {
      const res = await signingService.runKeyTest();
      toast.success(res.detail, 'Key Self-Test Passed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Key self-test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleTsaCheck = async () => {
    setTesting(true);
    try {
      const res = await signingService.checkTimestampAuthority();
      toast.success(res.detail, 'TSA Synchronized');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Timestamp authority check failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleExportLog = () => {
    const content = signedList
      .map(
        (t) =>
          `${t.reference_code} | ${t.student_name} (${t.matric_number}) | Issued: ${t.issued_at || ''} | Verification ID: ${t.verification_id || ''}`
      )
      .join('\n');
    const blob = new Blob([content || 'No signed records'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Cryptographic_Issuance_Log.txt';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Cryptographic issuance log exported.');
  };

  return (
    <div className="stack-lg">
      <header className="pt-hero-center">
        <span className="pt-eyebrow">
          <KeyAnchorIcon size={13} />
          <span>Signing Authority • Digital Issuance Control Panel</span>
        </span>
        <h1 className="pt-serif-title">Signing &amp; Issuance Control Panel</h1>
        <p className="pt-hero-desc">
          Manage the official university cryptographic signing service, certificate trust chains, secure timestamping, and digital transcript issuance.
        </p>
      </header>

      {/* 4 KPI Cards */}
      <div className="pt-kpi-grid-4">
        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Official Signing Key</span></div>
          <div className="pt-kpi-value" style={{ fontSize: 24 }}>
            {status?.key_status === 'ACTIVE' ? 'Active & Valid' : status?.key_status || 'Active'}
          </div>
          <div className="pt-kpi-sub">
            Expires {formatDate(status?.valid_until)} • University Root CA
          </div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Certified
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Signing Queue</span></div>
          <div className="pt-kpi-value" style={{ fontSize: 24 }}>
            {queueList.length} Pending
          </div>
          <div className="pt-kpi-sub">
            {queueList.length === 0
              ? 'All approved transcripts signed & issued'
              : 'Approved transcripts ready for PAdES seal'}
          </div>
          <span className={`pt-chip ${queueList.length ? 'pt-chip-amber' : 'pt-chip-green'}`}>
            ● {queueList.length ? 'Ready to Sign' : 'Idle / Ready'}
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Issued This Semester</span></div>
          <div className="pt-kpi-value" style={{ fontSize: 26 }}>
            {(status?.issued_this_semester ?? signedList.length).toLocaleString()}
          </div>
          <div className="pt-kpi-sub">Securely signed digital transcripts</div>
          <span className="pt-chip pt-chip-tan"><Lock size={11} /> Tamper-Evident</span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Timestamping Service</span></div>
          <div className="pt-kpi-value" style={{ fontSize: 24 }}>
            {status?.tsa_connected ? 'Connected' : 'Standby'}
          </div>
          <div className="pt-kpi-sub">RFC 3161 Official University TSA</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Synchronized
          </span>
        </div>
      </div>

      {/* Main Split */}
      <div className="pt-split-main">
        {/* Left: Issuance & Dispatch Queue */}
        <div>
          <div className="pt-section-label">Cryptographic Issuance &amp; Dispatch Queue</div>
          <div className="pt-panel pt-panel-wave stack-md">
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              Recent Digital Signatures &amp; Issuance
            </div>

            <div className="pt-subtabs">
              <button
                type="button"
                className={`pt-subtab ${subTab === 'signed' ? 'pt-subtab-active' : ''}`}
                onClick={() => setSubTab('signed')}
              >
                All Signed ({signedList.length})
              </button>
              <button
                type="button"
                className={`pt-subtab ${subTab === 'queue' ? 'pt-subtab-active' : ''}`}
                onClick={() => setSubTab('queue')}
              >
                Pending Signing ({queueList.length})
              </button>
              <button
                type="button"
                className={`pt-subtab ${subTab === 'revoked' ? 'pt-subtab-active' : ''}`}
                onClick={() => setSubTab('revoked')}
              >
                Revoked ({revokedList.length})
              </button>
            </div>

            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Transcript ID</th>
                    <th>Recipient Student</th>
                    <th>Program</th>
                    <th>Date &amp; Time Signed</th>
                    <th>Signature Status</th>
                    <th>Action / QR</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#6e5f52' }}>
                        No transcript records in this view.
                      </td>
                    </tr>
                  ) : (
                    rows.map((t) => (
                      <tr key={t.id}>
                        <td className="mono" style={{ fontWeight: 700 }}>{t.reference_code}</td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{t.student_name}</div>
                          <div className="mono-sm" style={{ color: '#6e5f52' }}>{t.matric_number}</div>
                        </td>
                        <td>{t.programme}</td>
                        <td>{formatTimestamp(t.issued_at || t.updated_at)}</td>
                        <td>
                          {t.status === 'ISSUED' ? (
                            <span className="pt-chip pt-chip-green">
                              <Check size={11} /> Digital Signature Valid
                            </span>
                          ) : t.status === 'REVOKED' ? (
                            <span className="pt-chip pt-chip-red">Revoked</span>
                          ) : t.status === 'APPROVED' ? (
                            <span className="pt-chip pt-chip-amber">Approved — Generate Draft</span>
                          ) : (
                            <span className="pt-chip pt-chip-tan">Draft Ready — Awaiting Seal</span>
                          )}
                        </td>
                        <td>
                          {t.status === 'ISSUED' ? (
                            <div className="row-center" style={{ gap: 8 }}>
                              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#166534' }}>
                                ✓ Active QR Code
                              </span>
                              <button
                                type="button"
                                className="pt-btn-red-outline pt-btn-sm"
                                onClick={() => onRevokeRequest(t)}
                              >
                                Revoke
                              </button>
                            </div>
                          ) : t.status === 'APPROVED' ? (
                            <button
                              type="button"
                              className="pt-btn-cream pt-btn-sm"
                              disabled={busy}
                              onClick={() => onGenerateOne(t.id)}
                            >
                              Generate Draft
                            </button>
                          ) : t.status === 'GENERATED' ? (
                            <button
                              type="button"
                              className="pt-btn-bronze pt-btn-sm"
                              disabled={busy}
                              onClick={() => onSignOne(t.id)}
                            >
                              Sign &amp; Issue
                            </button>
                          ) : (
                            <span className="body-sm">Withdrawn</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="row-center" style={{ gap: 10, paddingTop: 6 }}>
              <button
                type="button"
                className="pt-btn-bronze"
                disabled={busy || generatedList.length === 0}
                onClick={onBatchSign}
              >
                <KeyRound size={15} />
                <span>Initiate Batch Signing Workflow ({generatedList.length})</span>
              </button>
              <button
                type="button"
                className="pt-btn-cream"
                disabled={testing}
                onClick={handleKeyTest}
              >
                <ShieldCheck size={15} />
                <span>{testing ? 'Testing…' : 'Run Key Verification Test'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Certificate & Hardware Key Status */}
        <div>
          <div className="pt-section-label">Signing Certificate &amp; Hardware Key Status</div>
          <div className="pt-panel stack-md">
            <div>
              <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 10 }}>
                Signing Certificate Details
              </div>
              <div className="pt-kv-list">
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Subject</span>
                  <span className="pt-kv-val">{status?.certificate_subject || 'University Academic Registry'}</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Issuer</span>
                  <span className="pt-kv-val">{status?.certificate_issuer || 'University Root PKI'}</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Algorithm</span>
                  <span className="pt-kv-val">{status?.algorithm || 'RSA-3072 with SHA-256'}</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Valid Until</span>
                  <span className="pt-kv-val">{formatDate(status?.valid_until)}</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Certificate Status</span>
                  <span style={{ color: '#166534', fontWeight: 700, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <CheckCircle2 size={14} /> Active &amp; Trusted
                  </span>
                </div>
              </div>
            </div>

            <div style={{ paddingTop: 10, borderTop: '1px solid #efe6da' }}>
              <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 10 }}>
                Security Module &amp; Timestamping
              </div>
              <div className="pt-kv-list">
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Key Storage</span>
                  <span className="pt-kv-val">{status?.key_storage || 'Protected Signing Service'}</span>
                </div>
                <div className="pt-kv-item">
                  <span className="pt-kv-key">Timestamping</span>
                  <span className="pt-kv-val">{status?.timestamp_authority || 'RFC 3161 TSA'}</span>
                </div>
              </div>
            </div>

            <div className="stack-sm" style={{ paddingTop: 6 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Authority Quick Actions</div>
              <button type="button" className="pt-btn-cream" style={{ width: '100%' }} onClick={() => setCertModalOpen(true)}>
                <FileKey2 size={14} />
                <span>View Certificate Chain</span>
              </button>
              <button type="button" className="pt-btn-cream" style={{ width: '100%' }} onClick={handleTsaCheck}>
                <Clock size={14} />
                <span>Verify Timestamp Connectivity</span>
              </button>
              <button type="button" className="pt-btn-cream" style={{ width: '100%' }} onClick={handleExportLog}>
                <Download size={14} />
                <span>Export Cryptographic Audit Log</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="pt-notice-bar">
        <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
        <span>
          <strong>Security &amp; Trust Compliance:</strong> Digital signatures conform strictly to PAdES baseline specifications. Private signing keys are isolated on the backend signing service and are never exposed to the browser.
        </span>
      </div>

      <Modal open={certModalOpen} onClose={() => setCertModalOpen(false)} title="Institutional Certificate Trust Chain">
        <div className="stack-md">
          <div style={{ padding: 12, borderRadius: 10, background: '#faf6f0', border: '1px solid #e5d5c3' }}>
            <div style={{ fontWeight: 700 }}>1. Root CA — {status?.certificate_issuer}</div>
            <div className="body-sm">RSA-4096 • Self-Signed Institutional Trust Anchor</div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: '#eaf8f0', border: '1px solid #a8dfc0' }}>
            <div style={{ fontWeight: 700 }}>2. Issuing Signer — {status?.certificate_subject}</div>
            <div className="body-sm">{status?.algorithm} • PAdES Baseline Document Signing</div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
