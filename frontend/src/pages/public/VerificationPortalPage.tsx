import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Award,
  Camera,
  FileCheck2,
  FileText,
  FileUp,
  Lock,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DualArrow, MotionItem, MotionReveal, MotionStagger, ProcessingStage, ShieldSealIcon, ease, spring } from '../../motion';
import { verificationService } from '../../api/services';
import { Alert } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import type { VerificationResult } from '../../types';
import { VerificationResultView } from './VerificationResultView';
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
  const navigate = useNavigate();
  const toast = useToast();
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

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const runLookup = useCallback(async (rawId: string) => {
    const idToVerify = extractVerificationId(rawId);
    if (!idToVerify) {
      const msg = 'Please enter a Verification Code or select an official PDF transcript.';
      setError(msg);
      toast.warning(msg);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await verificationService.verifyById(idToVerify);
      const enriched = { ...res, verification_id: res.verification_id || idToVerify };
      setResult(enriched);
      if (enriched.status === 'VALID') {
        toast.success('Transcript record confirmed in university registry.');
      } else if (enriched.status === 'NOT_FOUND') {
        toast.warning(enriched.message || 'No matching transcript record found.', 'Record Not Found');
      } else {
        toast.error(enriched.message || 'Transcript verification flagged an issue.', 'Verification Alert');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification lookup failed.';
      setError(msg);
      toast.error(msg, 'Verification Failed');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!routeId) return;
    let cancelled = false;
    const idToVerify = extractVerificationId(routeId);
    Promise.resolve().then(() => {
      if (cancelled) return;
      setVerificationId(routeId);
      setError(null);
      setLoading(true);
      verificationService
        .verifyById(idToVerify)
        .then((res) => {
          if (!cancelled) {
            setResult(res);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        })
        .catch((err) => {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : 'Verification lookup failed.';
            setError(msg);
            toast.error(msg, 'Verification Failed');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [routeId, toast]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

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

      const Detector = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (el: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
          };
        }
      ).BarcodeDetector;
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

  const runPdfVerification = async (file: File, boundVerificationId?: string) => {
    if (file.size > MAX_PDF_BYTES) {
      const msg = 'File exceeds the 10MB limit. Please upload an official PDF transcript under 10MB.';
      setError(msg);
      toast.warning(msg);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const expectedId = boundVerificationId ? extractVerificationId(boundVerificationId) : undefined;
      const res = await verificationService.verifyDocument(file, expectedId);
      setResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF verification failed.';
      setError(msg);
      toast.error(msg, 'PDF Verification Failed');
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
    setVerificationId('');
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    handleFileSelection(dropped);
  };

  const handlePrimarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFile && activeTab === 'pdf') {
      runPdfVerification(selectedFile);
      return;
    }
    runLookup(verificationId);
  };

  const handleReset = () => {
    setResult(null);
    setSelectedFile(null);
    setError(null);
    if (routeId) {
      navigate('/verify', { replace: true });
    }
  };

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />

        <div className="vpp-container">
          <AnimatePresence mode="wait" initial={false}>
            {result ? (
              <motion.div
                key="verify-result"
                initial={{ opacity: 0, y: 20, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
                transition={{ duration: 0.48, ease: ease.out }}
              >
                <VerificationResultView
                  result={result}
                  onReset={handleReset}
                  onUploadPdfForRecord={(file) => runPdfVerification(file, result.verification_id)}
                />
              </motion.div>
            ) : (
              <motion.div
                key="verify-form"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
                transition={{ duration: 0.4, ease: ease.out }}
              >
              {/* Header */}
              <header className="vpp-header">
                <span className="vpp-portal-pill">
                  <ShieldSealIcon size={13} />
                  <span>Official Verification Portal</span>
                </span>
                <h1 className="vpp-title">Verify a Digital Transcript</h1>
                <p className="vpp-subtitle">
                  Instantly confirm that an academic transcript is genuine, unaltered, and officially issued.
                </p>
              </header>

              {/* Main Verification Card */}
              <section className="vpp-card" style={{ position: 'relative' }} aria-label="Transcript Verification">
                <ProcessingStage active={loading} title="Verifying Transcript Integrity" />
                {/* 3-Tab Switcher */}
                <div className="vpp-tab-bar" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'pdf'}
                    className={`vpp-tab-btn mx-seg-btn ${activeTab === 'pdf' ? 'vpp-tab-btn-active' : ''}`}
                    onClick={() => {
                      stopCamera();
                      setActiveTab('pdf');
                    }}
                  >
                    {activeTab === 'pdf' && (
                      <motion.span layoutId="vpp-tab-pill" className="mx-seg-pill" transition={spring.snappy} />
                    )}
                    <FileText size={15} />
                    <span>Upload PDF</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'code'}
                    className={`vpp-tab-btn mx-seg-btn ${activeTab === 'code' ? 'vpp-tab-btn-active' : ''}`}
                    onClick={() => {
                      stopCamera();
                      setActiveTab('code');
                    }}
                  >
                    {activeTab === 'code' && (
                      <motion.span layoutId="vpp-tab-pill" className="mx-seg-pill" transition={spring.snappy} />
                    )}
                    <Lock size={15} />
                    <span className="vpp-label-desktop">Verification Code</span>
                    <span className="vpp-label-mobile">Enter Code</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'qr'}
                    className={`vpp-tab-btn mx-seg-btn ${activeTab === 'qr' ? 'vpp-tab-btn-active' : ''}`}
                    onClick={() => setActiveTab('qr')}
                  >
                    {activeTab === 'qr' && (
                      <motion.span layoutId="vpp-tab-pill" className="mx-seg-pill" transition={spring.snappy} />
                    )}
                    <QrCode size={15} />
                    <span className="vpp-label-desktop">Scan QR Code</span>
                    <span className="vpp-label-mobile">Scan QR</span>
                  </button>
                </div>

                {error && <Alert tone="error">{error}</Alert>}

                {/* Tab 1: Upload PDF + Inline Verification Code */}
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
                          placeholder={
                            selectedFile
                              ? 'PDF selected — click Verify Now (no code needed)'
                              : 'Enter Verification ID from QR section (e.g. TX7K9M2P4Q8R)'
                          }
                          value={verificationId}
                          onChange={(e) => {
                            setVerificationId(e.target.value);
                            if (e.target.value.trim() && selectedFile) {
                              setSelectedFile(null);
                            }
                          }}
                          aria-label="Enter Verification ID"
                        />
                      </div>
                      <button type="submit" className="vp-bronze-btn" disabled={loading}>
                        <span>{loading ? 'Verifying…' : 'Verify Now'}</span>
                        <DualArrow size={15} />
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
                      Enter the unique Verification ID printed next to the QR code on the issued transcript (not the TRX reference code).
                    </div>
                    <div className="vpp-code-form">
                      <div className="vp-code-input-wrap">
                        <QrCode size={17} className="vp-code-input-icon" />
                        <input
                          type="text"
                          className="vp-code-input mono"
                          required
                          placeholder="Enter verification code (e.g. TX7K9M2P4Q8R)"
                          value={verificationId}
                          onChange={(e) => setVerificationId(e.target.value)}
                          aria-label="Verification Code"
                        />
                      </div>
                      <button type="submit" className="vp-bronze-btn" disabled={loading}>
                        <span>{loading ? 'Verifying…' : 'Verify Now'}</span>
                        <DualArrow size={15} />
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
                        <DualArrow size={15} />
                      </button>
                    </form>
                  </div>
                )}

                <div className="vpp-privacy-note">
                  <Lock size={13} style={{ color: '#8b572a', flexShrink: 0 }} />
                  <span>Private &amp; Secure: Your file is checked instantly and never stored publicly.</span>
                </div>
              </section>

              {/* How Verification Works */}
              <section id="how-verification-works" className="vpp-how-section" aria-labelledby="how-works-heading">
                <MotionReveal direction="up">
                  <h2 id="how-works-heading" className="vpp-how-title">
                    How Verification Works
                  </h2>
                </MotionReveal>

                <MotionStagger className="vpp-how-grid" gap={0.08}>
                  <MotionItem className="vpp-how-card">
                    <div className="vpp-how-icon">
                      <FileUp size={22} />
                    </div>
                    <div>
                      <h3 className="vpp-how-card-title">Upload or Scan</h3>
                      <p className="vpp-how-card-desc">
                        Drop the PDF file, enter the code, or scan the QR code on the document.
                      </p>
                    </div>
                  </MotionItem>

                  <MotionItem className="vpp-how-card">
                    <div className="vpp-how-icon">
                      <ShieldCheck size={22} />
                    </div>
                    <div>
                      <h3 className="vpp-how-card-title">Instant Authenticity Check</h3>
                      <p className="vpp-how-card-desc">
                        Confirm the official university digital signature and ensure no grades or details were altered.
                      </p>
                    </div>
                  </MotionItem>

                  <MotionItem className="vpp-how-card">
                    <div className="vpp-how-icon">
                      <Award size={22} />
                    </div>
                    <div>
                      <h3 className="vpp-how-card-title">Clear Verified Result</h3>
                      <p className="vpp-how-card-desc">
                        Immediately see whether the transcript is Authentic, Altered, or Withdrawn.
                      </p>
                    </div>
                  </MotionItem>
                </MotionStagger>
              </section>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
