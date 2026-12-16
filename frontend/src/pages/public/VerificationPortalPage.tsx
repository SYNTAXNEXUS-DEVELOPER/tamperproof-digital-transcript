import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowRight,
  FileCheck2,
  FileUp,
  Globe,
  Info,
  Lock,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Zap,
} from 'lucide-react';
import { verificationService } from '../../api/services';
import { Alert, Button, Card, InputField, StatusPill } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import type { VerificationResult } from '../../types';
import { formatTimestamp, getVerificationTone } from '../../utils/format';
import './verification-portal.css';

export const VerificationPortalPage: React.FC = () => {
  const { verificationId: routeId } = useParams<{ verificationId?: string }>();
  const [verificationId, setVerificationId] = useState(routeId || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (routeId) {
      setVerificationId(routeId);
      runLookup(routeId);
    }
  }, [routeId]);

  const runLookup = async (idToVerify: string) => {
    if (!idToVerify.trim()) return;
    setError(null);
    setLoadingLookup(true);
    try {
      const res = await verificationService.verifyById(idToVerify);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification lookup failed.');
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(verificationId);
  };

  const handlePdfVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please select a signed PDF transcript to verify.');
      return;
    }
    setError(null);
    setLoadingPdf(true);
    try {
      const res = await verificationService.verifyDocument(selectedFile, verificationId);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF verification failed.');
    } finally {
      setLoadingPdf(false);
    }
  };

  const renderOutcomeIcon = (res: VerificationResult) => {
    if (res.status === 'VALID') return <ShieldCheck size={24} style={{ color: 'var(--color-success)' }} />;
    if (res.status === 'REVOKED') return <ShieldAlert size={24} style={{ color: 'var(--color-error)' }} />;
    return <ShieldX size={24} style={{ color: 'var(--color-error)' }} />;
  };

  return (
    <PublicPortalLayout fullBleed>
      {/* Hero Section with Background Image */}
      <section id="top" className="vp-hero">
        <div className="vp-hero-inner">
          <div className="vp-hero-content">
            <span className="vp-badge-pill">
              <ShieldCheck size={14} />
              Secure • Reliable • Authentic
            </span>
            <h1 className="vp-hero-title">Digital Transcript System</h1>
            <p className="vp-hero-subtitle">Your Academic Records. Secured for Life.</p>
            <p className="vp-hero-desc">
              A modern, tamper-evident platform for issuing, verifying, and managing official university digital transcripts with cryptographic signatures and QR verification.
            </p>
            <div className="vp-hero-actions">
              <a href="#check-authenticity" className="vp-cta-primary">
                <Search size={15} />
                <span>Verify Transcript</span>
                <ArrowRight size={15} />
              </a>
              <a href="#why-choose-us" className="vp-cta-outline">
                <Info size={15} />
                <span>Learn More</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="vp-section-wrap">
        {/* Feature Strip */}
        <div className="vp-feature-strip">
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><ShieldCheck size={18} /></div>
            <span>Cryptographic Security</span>
          </div>
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><QrCode size={18} /></div>
            <span>QR Code Verification</span>
          </div>
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><Lock size={18} /></div>
            <span>Tamper-Evident Records</span>
          </div>
          <div className="vp-feature-item">
            <div className="vp-feature-icon"><Zap size={18} /></div>
            <span>Instant Access</span>
          </div>
        </div>

        {/* Check Transcript Authenticity Card (with wave background) */}
        <section id="check-authenticity" className="vp-verify-card">
          <div className="vp-verify-left">
            <span className="vp-badge-pill">Verify a Transcript</span>
            <h2 className="headline-lg" style={{ color: '#2d1b10' }}>
              Check Transcript Authenticity
            </h2>
            <p style={{ color: '#4b433d', fontSize: 14, lineHeight: '21px' }}>
              Enter the Verification ID printed on the transcript, scan its QR code, or upload the signed PDF document to validate its PAdES signature and SHA-256 integrity.
            </p>
          </div>

          <div className="vp-verify-right">
            {error && <Alert tone="error">{error}</Alert>}

            <form onSubmit={handleManualLookup} className="vp-lookup-row">
              <div style={{ flex: 1 }}>
                <InputField
                  label="Verification ID"
                  mono
                  required
                  placeholder="Enter Verification ID (e.g. 8f72a91c-4d3e-...)"
                  value={verificationId}
                  onChange={(e) => setVerificationId(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" loading={loadingLookup}>
                <Search size={15} />
                Verify
              </Button>
            </form>

            <div className="vp-or-divider">OR</div>

            <form onSubmit={handlePdfVerify} className="stack-sm">
              <label
                htmlFor="pdf-upload"
                style={{
                  border: '1px dashed var(--color-outline)',
                  borderRadius: 'var(--radius-default)',
                  padding: '12px 14px',
                  backgroundColor: 'var(--color-surface-low)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  cursor: 'pointer',
                  flexWrap: 'wrap',
                }}
              >
                <div className="row-center" style={{ gap: 10 }}>
                  <FileUp size={18} style={{ color: '#6d4120' }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {selectedFile ? selectedFile.name : 'Upload Signed PDF Transcript (.pdf)'}
                    </div>
                    <div className="body-sm">
                      Validates embedded PAdES digital signature &amp; detects copied QR codes.
                    </div>
                  </div>
                </div>
                <Button type="submit" variant="teal" size="sm" loading={loadingPdf}>
                  <FileCheck2 size={14} />
                  Validate PDF
                </Button>
              </label>
              <input
                id="pdf-upload"
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </form>
          </div>
        </section>

        {/* Verification Outcome Card */}
        {result && (
          <div style={{ marginTop: 24 }}>
            <Card
              title={
                <div className="row-center">
                  {renderOutcomeIcon(result)}
                  <span>Verification Result</span>
                </div>
              }
              action={
                <StatusPill tone={getVerificationTone(result.status)}>
                  {result.status.replace('_', ' ')}
                </StatusPill>
              }
            >
              <div className="stack-md">
                <Alert
                  tone={
                    result.status === 'VALID'
                      ? 'success'
                      : result.status === 'PENDING'
                        ? 'warning'
                        : 'error'
                  }
                >
                  {result.message}
                </Alert>

                {result.status !== 'NOT_FOUND' && (
                  <div className="grid-12" style={{ gap: 'var(--space-4)' }}>
                    <div className="col-span-6 stack-sm">
                      <div>
                        <span className="body-sm">Verification ID: </span>
                        <span className="mono">{result.verification_id || '—'}</span>
                      </div>
                      <div>
                        <span className="body-sm">Student Name: </span>
                        <strong>{result.student_name || '—'}</strong>
                      </div>
                      <div>
                        <span className="body-sm">Matriculation Number: </span>
                        <span className="mono">{result.matric_number || '—'}</span>
                      </div>
                      <div>
                        <span className="body-sm">Programme: </span>
                        <span>{result.programme || '—'}</span>
                      </div>
                    </div>
                    <div className="col-span-6 stack-sm">
                      <div>
                        <span className="body-sm">Issued At: </span>
                        <span>{formatTimestamp(result.issued_at)}</span>
                      </div>
                      {result.revoked_at && (
                        <div>
                          <span className="body-sm">Revoked At: </span>
                          <span>{formatTimestamp(result.revoked_at)}</span>
                        </div>
                      )}
                      {result.revocation_reason && (
                        <div>
                          <span className="body-sm">Revocation Reason: </span>
                          <span>{result.revocation_reason}</span>
                        </div>
                      )}
                      {result.signature_valid !== undefined && (
                        <div>
                          <span className="body-sm">PAdES Signature Check: </span>
                          <strong>{result.signature_valid ? 'Passed' : 'Failed'}</strong>
                        </div>
                      )}
                      {result.document_hash_match !== undefined && (
                        <div>
                          <span className="body-sm">SHA-256 Integrity Match: </span>
                          <strong>{result.document_hash_match ? 'Verified' : 'Mismatch'}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* Why Choose Us Section */}
        <section id="why-choose-us" className="vp-trust-section">
          <div className="vp-trust-header">
            <span className="body-sm" style={{ fontWeight: 700, color: '#6d4120' }}>
              Why Choose Us?
            </span>
            <h2 className="headline-md" style={{ color: '#2d1b10', marginTop: 4 }}>
              Built for Trust, Designed for You
            </h2>
          </div>

          <div className="vp-trust-grid">
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><Lock size={18} /></div>
              <h3 className="title-md">Tamper-Evident Security</h3>
              <p className="body-sm">
                Powered by PAdES digital signatures and SHA-256 document fingerprinting.
              </p>
            </div>
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><Zap size={18} /></div>
              <h3 className="title-md">Instant Verification</h3>
              <p className="body-sm">
                Validate transcript status and cryptographic authenticity in seconds.
              </p>
            </div>
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><ShieldCheck size={18} /></div>
              <h3 className="title-md">Trusted &amp; Reliable</h3>
              <p className="body-sm">
                An authoritative verification portal for universities, employers, and graduates.
              </p>
            </div>
            <div className="vp-trust-card">
              <div className="vp-feature-icon"><Globe size={18} /></div>
              <h3 className="title-md">Easy Access</h3>
              <p className="body-sm">
                Verify academic credentials anywhere, on desktop or mobile devices.
              </p>
            </div>
          </div>
        </section>

        <div id="help-section" style={{ paddingBottom: 40 }}>
          <Alert tone="info" title="Verification Guidance">
            A QR-code or Verification ID lookup confirms the official registry status. For complete document-level assurance, upload the PDF file to verify its embedded PAdES digital signature.
          </Alert>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
