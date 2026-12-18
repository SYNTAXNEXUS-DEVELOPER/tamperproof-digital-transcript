import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileKey2, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { verificationService } from '../../api/services';
import { Alert } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import type { PublicCertificateRecord } from '../../types';
import { formatDate } from '../../utils/format';
import './verification-portal.css';
import '../../styles/portal-theme.css';

export const TrustRegistryPage: React.FC = () => {
  const [certs, setCerts] = useState<PublicCertificateRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    verificationService
      .listPublicCertificates()
      .then(setCerts)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load public key registry.')
      );
  }, []);

  const handleCopyPem = async (cert: PublicCertificateRecord) => {
    try {
      await navigator.clipboard.writeText(cert.public_key_pem);
      setCopiedId(cert.key_id);
      setTimeout(() => setCopiedId(null), 2400);
    } catch {
      setCopiedId(null);
    }
  };

  const handleDownloadPem = (cert: PublicCertificateRecord) => {
    const blob = new Blob([cert.public_key_pem], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cert.key_id}.pem`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />
        <div className="vpp-container">
          <header className="vpp-header">
            <span className="vpp-portal-pill">
              <Sparkles size={12} />
              <span>Public-Key Infrastructure • PAdES Trust Anchor</span>
            </span>
            <h1 className="vpp-title">Institutional Public-Key Registry</h1>
            <p className="vpp-subtitle">
              Download official university public keys and certificate fingerprints to independently validate PAdES-signed PDF transcripts offline.
            </p>
          </header>

          {error && <Alert tone="error">{error}</Alert>}

          <div className="stack-lg">
            {certs.map((cert) => (
              <section key={cert.key_id} className="pt-panel pt-panel-wave stack-md">
                <div className="row-between">
                  <div className="row-center" style={{ gap: 10 }}>
                    <FileKey2 size={20} style={{ color: '#6d4120' }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>{cert.key_id}</div>
                      <div className="body-sm">Serial: <span className="mono-sm">{cert.serial_number}</span></div>
                    </div>
                  </div>

                  {cert.status === 'ACTIVE' ? (
                    <span className="pt-chip pt-chip-green">
                      <Check size={12} /> Active Signing Certificate
                    </span>
                  ) : cert.status === 'ROTATED' ? (
                    <span className="pt-chip pt-chip-tan">Historical (Rotated — Valid for Prior Signatures)</span>
                  ) : (
                    <span className="pt-chip pt-chip-red">Revoked</span>
                  )}
                </div>

                <div className="grid-12" style={{ gap: 12 }}>
                  <div className="col-span-6 stack-sm">
                    <div>
                      <div className="pt-kv-key">Certificate Subject</div>
                      <div className="pt-kv-val" style={{ fontSize: 12 }}>{cert.subject}</div>
                    </div>
                    <div>
                      <div className="pt-kv-key">Issuing Authority</div>
                      <div className="pt-kv-val" style={{ fontSize: 12 }}>{cert.issuer}</div>
                    </div>
                  </div>
                  <div className="col-span-6 stack-sm">
                    <div>
                      <div className="pt-kv-key">Signature Profile &amp; Algorithm</div>
                      <div className="pt-kv-val" style={{ fontSize: 12 }}>{cert.algorithm}</div>
                    </div>
                    <div>
                      <div className="pt-kv-key">Validity Window</div>
                      <div className="pt-kv-val" style={{ fontSize: 12 }}>
                        {formatDate(cert.valid_from)} — {formatDate(cert.valid_until)}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="pt-kv-key">SHA-256 Certificate Fingerprint</div>
                  <div
                    className="mono-sm"
                    style={{
                      marginTop: 4,
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: '#f5ede2',
                      border: '1px solid #e3d3c0',
                      wordBreak: 'break-all',
                    }}
                  >
                    {cert.sha256_fingerprint}
                  </div>
                </div>

                <pre
                  className="mono-sm"
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: 10,
                    background: '#1e140c',
                    color: '#f8ebd8',
                    overflowX: 'auto',
                    fontSize: 11,
                  }}
                >
                  {cert.public_key_pem}
                </pre>

                <div className="row-center" style={{ gap: 10 }}>
                  <button
                    type="button"
                    className="pt-btn-bronze pt-btn-sm"
                    onClick={() => handleDownloadPem(cert)}
                  >
                    <Download size={14} />
                    <span>Download Public Key (.pem)</span>
                  </button>
                  <button
                    type="button"
                    className="pt-btn-cream pt-btn-sm"
                    onClick={() => handleCopyPem(cert)}
                  >
                    <Copy size={14} />
                    <span>{copiedId === cert.key_id ? 'Copied PEM!' : 'Copy PEM'}</span>
                  </button>
                </div>
              </section>
            ))}

            <div className="pt-notice-bar">
              <ShieldCheck size={20} style={{ color: '#166534', flexShrink: 0 }} />
              <div>
                <strong>Independent PAdES Verification Standards (NIST FIPS 186-5 &amp; ETSI EN 319 142):</strong>{' '}
                Recipients can verify issued PDFs directly in Adobe Acrobat Reader, pyHanko, or PDF signature validators using the public key above, or upload the PDF on the Verification Portal.
              </div>
            </div>

            <div className="pt-notice-bar">
              <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
              <span>
                <strong>Key Protection Notice:</strong> Only public verification keys are published here. University signing private keys never leave the isolated backend signing service / HSM.
              </span>
            </div>
          </div>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
