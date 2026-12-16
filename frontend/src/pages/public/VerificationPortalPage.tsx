import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Camera,
  FileCheck2,
  FileText,
  FileUp,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Sparkles,
} from 'lucide-react';
import { verificationService } from '../../api/services';
import { Alert, Card, StatusPill } from '../../components/ui';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import type { VerificationResult } from '../../types';
import { formatTimestamp, getVerificationTone } from '../../utils/format';
import './verification-portal.css';

type VerifyTab = 'pdf' | 'code' | 'qr';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10MB

function extractVerificationId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const segments = url.pathname.split('/').filter(Boolean);
      return segments[segments.length - 1] || trimmed;
    }
  } catch {
    // Fall back to raw value
  }
  return trimmed;
}

export const VerificationPortalPage: React.FC = () => {
  const { verificationId: routeId } = useParams<{ verificationId?: string }>();
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as VerifyTab) || 'pdf';

  const [activeTab, setActiveTab] = useState<VerifyTab>(
    ['pdf', 'code', 'qr'].includes(initialTab) ? initialTab : 'pdf'
  );
  const [verificationId, setVerificationId] = useState(routeId || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // QR Scanner state
  const [qrLinkInput, setQrLinkInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (routeId) {
      setVerificationId(routeId);
      runLookup(routeId);
    }
  }, [routeId]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCameraScan = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not supported in this browser. Paste the QR verification URL below instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 60);

      // Use native BarcodeDetector if supported
      const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
      if (Detector) {
        const detector = new Detector({ formats: ['qr_code'] });
        const interval = window.setInterval(async () => {
          if (!videoRef.current || !streamRef.current) {
            window.clearInterval(interval);
            return;
          }
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              window.clearInterval(interval);
              stopCamera();
              const extracted = extractVerificationId(codes[0].rawValue);
              setVerificationId(extracted);
              runLookup(extracted);
            }
          } catch {
            // Keep scanning
          }
        }, 500);
      }
    } catch {
      setError('Unable to access camera. Check permissions or paste the QR verification URL below.');
    }
  };

  const scrollToResult = () => {
    setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  const runLookup = async (rawId: string) => {
    const idToVerify = extractVerificationId(rawId);
    if (!idToVerify) {
      setError('Please enter a Verification Code or select an official PDF transcript.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await verificationService.verifyById(idToVerify);
      setResult(res);
      scrollToResult();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const runPdfVerification = async (file: File) => {
    if (file.size > MAX_PDF_BYTES) {
      setError('File exceeds the 10MB limit. Please upload an official PDF transcript under 10MB.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await verificationService.verifyDocument(file, extractVerificationId(verificationId));
      setResult(res);
      scrollToResult();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelection = (file: File | null) => {
    if (!file) return;
    if (file.size > MAX_PDF_BYTES) {
      setError('File exceeds the 10MB limit. Please choose a PDF up to 10MB.');
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    handleFileSelection(dropped);
  };

  const handlePrimarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'pdf' && selectedFile && !verificationId.trim()) {
      runPdfVerification(selectedFile);
      return;
    }
    if (selectedFile && activeTab === 'pdf') {
      runPdfVerification(selectedFile);
      return;
    }
    runLookup(verificationId);
  };

  const renderOutcomeIcon = (res: VerificationResult) => {
    if (res.status === 'VALID') return <ShieldCheck size={24} style={{ color: 'var(--color-success)' }} />;
    if (res.status === 'REVOKED') return <ShieldAlert size={24} style={{ color: 'var(--color-error)' }} />;
    return <ShieldX size={24} style={{ color: 'var(--color-error)' }} />;
  };

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />

        <div className="vpp-container">
          {/* Header */}
          <header className="vpp-header">
            <span className="vpp-portal-pill">
              <Sparkles size={12} />
              <span>Official Verification Portal</span>
            </span>
            <h1 className="vpp-title">Verify a Digital Transcript</h1>
            <p className="vpp-subtitle">
              Instantly confirm that an academic transcript is genuine, unaltered, and officially issued.
            </p>
          </header>

          {/* Main Verification Card */}
          <section className="vpp-card" aria-label="Transcript Verification">
            {/* 3-Tab Switcher */}
            <div className="vpp-tab-bar" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'pdf'}
                className={`vpp-tab-btn ${activeTab === 'pdf' ? 'vpp-tab-btn-active' : ''}`}
                onClick={() => {
                  stopCamera();
                  setActiveTab('pdf');
                }}
              >
                <FileText size={15} />
                <span>Upload PDF</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'code'}
                className={`vpp-tab-btn ${activeTab === 'code' ? 'vpp-tab-btn-active' : ''}`}
                onClick={() => {
                  stopCamera();
                  setActiveTab('code');
                }}
              >
                <Lock size={15} />
                <span className="vpp-label-desktop">Verification Code</span>
                <span className="vpp-label-mobile">Enter Code</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'qr'}
                className={`vpp-tab-btn ${activeTab === 'qr' ? 'vpp-tab-btn-active' : ''}`}
                onClick={() => setActiveTab('qr')}
              >
                <QrCode size={15} />
                <span className="vpp-label-desktop">Scan QR Code</span>
                <span className="vpp-label-mobile">Scan QR</span>
              </button>
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            {/* Tab 1: Upload PDF + Inline Verification Code (matches desktop & mobile design) */}
            {activeTab === 'pdf' && (
              <>
                <label
                  htmlFor="official-pdf-input"
                  className={`vpp-dropzone ${dragActive ? 'vpp-dropzone-active' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                >
                  <div className="vpp-emblem" aria-hidden="true">
                    <FileText size={30} />
                    <span className="vpp-emblem-shield">
                      <Lock size={14} />
                    </span>
                  </div>

                  <div className="vpp-drop-title">
                    <span className="vpp-label-desktop">Drop your official PDF transcript here</span>
                    <span className="vpp-label-mobile">Tap to upload official PDF transcript</span>
                  </div>
                  <div className="vpp-drop-sub">
                    <span className="vpp-label-desktop">or click to browse from your device (PDF up to 10MB)</span>
                    <span className="vpp-label-mobile">or drag file here (PDF up to 10MB)</span>
                  </div>

                  {selectedFile && (
                    <div className="vpp-selected-file-pill">
                      <FileCheck2 size={14} />
                      <span>{selectedFile.name}</span>
                    </div>
                  )}
                </label>
                <input
                  id="official-pdf-input"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={(e) => handleFileSelection(e.target.files?.[0] || null)}
                />

                <div className="vp-or-divider">OR</div>

                <form onSubmit={handlePrimarySubmit} className="vpp-code-form">
                  <div className="vp-code-input-wrap">
                    <QrCode size={17} className="vp-code-input-icon" />
                    <input
                      type="text"
                      className="vp-code-input mono"
                      placeholder="Enter Verification Code..."
                      value={verificationId}
                      onChange={(e) => setVerificationId(e.target.value)}
                      aria-label="Enter Verification Code"
                    />
                  </div>
                  <button type="submit" className="vp-bronze-btn" disabled={loading}>
                    <span>{loading ? 'Verifying…' : 'Verify Now'}</span>
                    <ArrowRight size={15} />
                  </button>
                </form>
              </>
            )}

            {/* Tab 2: Verification Code Focused View */}
            {activeTab === 'code' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runLookup(verificationId);
                }}
                className="stack-md"
                style={{ padding: '12px 0 4px' }}
              >
                <div className="body-sm" style={{ color: '#4b3f36' }}>
                  Enter the unique Verification ID printed adjacent to the QR code on the official transcript.
                </div>
                <div className="vpp-code-form">
                  <div className="vp-code-input-wrap">
                    <QrCode size={17} className="vp-code-input-icon" />
                    <input
                      type="text"
                      className="vp-code-input mono"
                      required
                      placeholder="e.g. 8f72a91c-4d3e-4b9a-9c12-71a0e8b34f11"
                      value={verificationId}
                      onChange={(e) => setVerificationId(e.target.value)}
                      aria-label="Verification Code"
                    />
                  </div>
                  <button type="submit" className="vp-bronze-btn" disabled={loading}>
                    <span>{loading ? 'Verifying…' : 'Verify Now'}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </form>
            )}

            {/* Tab 3: Scan QR Code */}
            {activeTab === 'qr' && (
              <div className="vpp-qr-panel">
                {cameraActive ? (
                  <>
                    <video ref={videoRef} className="vpp-video-preview" playsInline muted />
                    <button type="button" className="vp-cta-outline" onClick={stopCamera}>
                      Stop Camera
                    </button>
                  </>
                ) : (
                  <>
                    <div className="vpp-emblem" aria-hidden="true">
                      <QrCode size={30} />
                    </div>
                    <div className="vpp-drop-title">Scan Transcript QR Code</div>
                    <div className="vpp-drop-sub">
                      Point your device camera at the transcript QR code, or paste the scanned verification link below.
                    </div>
                    <button type="button" className="vp-bronze-btn" onClick={startCameraScan}>
                      <Camera size={16} />
                      <span>Open Camera Scanner</span>
                    </button>
                  </>
                )}

                <div className="vp-or-divider" style={{ width: '100%' }}>OR PASTE QR LINK</div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runLookup(qrLinkInput);
                  }}
                  className="vpp-code-form"
                  style={{ width: '100%' }}
                >
                  <div className="vp-code-input-wrap">
                    <QrCode size={17} className="vp-code-input-icon" />
                    <input
                      type="text"
                      className="vp-code-input mono"
                      placeholder="https://verify.university.edu.ng/transcript/..."
                      value={qrLinkInput}
                      onChange={(e) => setQrLinkInput(e.target.value)}
                      aria-label="QR Verification URL"
                    />
                  </div>
                  <button type="submit" className="vp-bronze-btn" disabled={loading}>
                    <span>{loading ? 'Verifying…' : 'Verify'}</span>
                    <ArrowRight size={15} />
                  </button>
                </form>
              </div>
            )}

            <div className="vpp-privacy-note">
              <Lock size={13} style={{ color: '#8b572a', flexShrink: 0 }} />
              <span>Private &amp; Secure: Your file is checked instantly and never stored publicly.</span>
            </div>
          </section>

          {/* Verification Result */}
          {result && (
            <div ref={resultRef} style={{ maxWidth: 650, margin: '24px auto 0' }}>
              <Card
                title={
                  <div className="row-center">
                    {renderOutcomeIcon(result)}
                    <span>
                      {result.status === 'VALID'
                        ? 'Authentic Digital Transcript'
                        : result.status === 'REVOKED'
                          ? 'Withdrawn / Revoked Transcript'
                          : result.status === 'INVALID'
                            ? 'Altered or Unverified Document'
                            : 'Verification Result'}
                    </span>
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

          {/* How Verification Works */}
          <section className="vpp-how-section" aria-labelledby="how-verification-works">
            <h2 id="how-verification-works" className="vpp-how-title">
              How Verification Works
            </h2>

            <div className="vpp-how-grid">
              <div className="vpp-how-card">
                <div className="vpp-how-icon">
                  <FileUp size={22} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title">Upload or Scan</h3>
                  <p className="vpp-how-card-desc">
                    Drop the PDF file, enter the code, or scan the QR code on the document.
                  </p>
                </div>
              </div>

              <div className="vpp-how-card">
                <div className="vpp-how-icon">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title">Instant Authenticity Check</h3>
                  <p className="vpp-how-card-desc">
                    Confirm the official university digital signature and ensure no grades or details were altered.
                  </p>
                </div>
              </div>

              <div className="vpp-how-card">
                <div className="vpp-how-icon">
                  <Award size={22} />
                </div>
                <div>
                  <h3 className="vpp-how-card-title">Clear Verified Result</h3>
                  <p className="vpp-how-card-desc">
                    Immediately see whether the transcript is Authentic, Altered, or Withdrawn.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
