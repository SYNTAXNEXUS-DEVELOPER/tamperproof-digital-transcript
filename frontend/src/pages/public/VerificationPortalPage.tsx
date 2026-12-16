import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileCheck2, FileUp, QrCode, Search, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react';
import { verificationService } from '../../api/services';
import { Alert, Button, Card, InputField, StatusPill } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import type { VerificationResult } from '../../types';
import { formatTimestamp, getVerificationTone } from '../../utils/format';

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
    <PublicPortalLayout>
      <div className="stack-lg">
        <div>
          <h1 className="headline-lg">Public Transcript Verification Portal</h1>
          <p className="body-sm" style={{ marginTop: 4, fontSize: 14 }}>
            Verify the authenticity, issuance status, and cryptographic PAdES signature of an official university digital transcript.
          </p>
        </div>

        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid-12">
          <div className="col-span-6">
            <Card
              title="1. Verify by Verification ID or QR Code"
              subtitle="Check the authoritative registry status using the opaque identifier."
            >
              <form onSubmit={handleManualLookup} className="stack-md">
                <InputField
                  label="Verification ID"
                  mono
                  required
                  placeholder="e.g. 8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11"
                  value={verificationId}
                  onChange={(e) => setVerificationId(e.target.value)}
                  hint="Located beside the QR code on the official PDF transcript."
                />
                <Button type="submit" variant="primary" loading={loadingLookup}>
                  <Search size={15} />
                  Verify Transcript
                </Button>
              </form>
            </Card>
          </div>

          <div className="col-span-6">
            <Card
              title="2. Verify Uploaded PDF Document"
              subtitle="Validate the embedded PAdES signature and SHA-256 integrity."
            >
              <form onSubmit={handlePdfVerify} className="stack-md">
                <div className="vt-field">
                  <label className="vt-label" htmlFor="pdf-upload">
                    Signed PDF Transcript (.pdf)
                  </label>
                  <label
                    htmlFor="pdf-upload"
                    style={{
                      border: '1px dashed var(--color-outline)',
                      borderRadius: 'var(--radius-default)',
                      padding: '18px 16px',
                      backgroundColor: 'var(--color-surface-low)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      cursor: 'pointer',
                    }}
                  >
                    <FileUp size={20} style={{ color: 'var(--color-secondary)' }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {selectedFile ? selectedFile.name : 'Choose a PDF file to validate'}
                      </div>
                      <div className="body-sm">
                        Detects copied QR codes on forged PDFs and post-signing modifications.
                      </div>
                    </div>
                  </label>
                  <input
                    id="pdf-upload"
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </div>
                <Button type="submit" variant="teal" loading={loadingPdf}>
                  <FileCheck2 size={15} />
                  Validate Signed PDF
                </Button>
              </form>
            </Card>
          </div>
        </div>

        {result && (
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
        )}

        <Alert tone="info" title="About QR Code & Document Verification">
          <div className="row-center" style={{ gap: 8 }}>
            <QrCode size={16} />
            <span>
              A QR-code lookup confirms the registry record status. For document-level assurance, upload the PDF file to verify its embedded PAdES digital signature.
            </span>
          </div>
        </Alert>
      </div>
    </PublicPortalLayout>
  );
};
