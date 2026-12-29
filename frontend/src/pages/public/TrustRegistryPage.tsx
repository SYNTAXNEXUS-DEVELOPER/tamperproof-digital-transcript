import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { KeyAnchorIcon, LiquidExpand, MotionItem, MotionReveal, MotionStagger } from '../../motion';
import { verificationService } from '../../api/services';
import { PORTAL_CONFIG } from '../../config/portal';
import { useToast } from '../../context/ToastContext';
import { PublicPortalLayout } from '../../layouts/PublicPortalLayout';
import type { PublicCertificateRecord } from '../../types';
import { formatDate } from '../../utils/format';
import './verification-portal.css';
import '../../styles/portal-theme.css';

export const TrustRegistryPage: React.FC = () => {
  const toast = useToast();
  const [certs, setCerts] = useState<PublicCertificateRecord[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    verificationService
      .listPublicCertificates()
      .then(setCerts)
      .catch(() => setCerts([]));
  }, []);

  const activeCert = certs.find((c) => c.status === 'ACTIVE') || certs[0];

  const handleDownloadCert = (cert: PublicCertificateRecord) => {
    const blob = new Blob([cert.public_key_pem], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'University_Verification_Certificate.pem';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('University verification certificate downloaded.');
  };

  return (
    <PublicPortalLayout fullBleed>
      <div className="vpp-page">
        <div className="vpp-backdrop" aria-hidden="true" />
        <div className="vpp-container">
          {/* Plain-English Hero */}
          <header className="vpp-header">
            <span className="vpp-portal-pill">
              <KeyAnchorIcon size={13} />
              <span>About the Platform • Simple &amp; Trusted</span>
            </span>
            <h1 className="vpp-title">How Our Digital Transcripts Work</h1>
            <p className="vpp-subtitle">
              An official, easy-to-verify way for students to receive their university transcripts and for employers or schools to confirm they are genuine in seconds.
            </p>
          </header>

          <div className="stack-lg">
            {/* 3 Audience Cards in Plain English */}
            <MotionStagger className="vpp-how-grid" gap={0.08}>
              <MotionItem className="vpp-how-card">
                <div className="vpp-how-icon">
                  <GraduationCap size={22} />
                </div>
                <div>
                  <h2 className="vpp-how-card-title">For Students &amp; Graduates</h2>
                  <p className="vpp-how-card-desc">
                    Request your official transcript online, track approval progress step by step, download your signed PDF, and share it directly with employers or universities.
                  </p>
                </div>
              </MotionItem>

              <MotionItem className="vpp-how-card">
                <div className="vpp-how-icon">
                  <Building2 size={22} />
                </div>
                <div>
                  <h2 className="vpp-how-card-title">For Employers &amp; Schools</h2>
                  <p className="vpp-how-card-desc">
                    No need to wait weeks for paper mail. Scan the QR code on any transcript or upload the PDF file to confirm immediately whether it is real and unaltered.
                  </p>
                </div>
              </MotionItem>

              <MotionItem className="vpp-how-card">
                <div className="vpp-how-icon">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h2 className="vpp-how-card-title">For the University</h2>
                  <p className="vpp-how-card-desc">
                    Every transcript goes through Exam Office, Registry, and HOD / Approver review before it is officially sealed—preventing fake or edited transcripts.
                  </p>
                </div>
              </MotionItem>
            </MotionStagger>

            {/* Plain-English FAQ */}
            <MotionReveal direction="depth">
            <section className="pt-panel pt-panel-wave stack-md">
              <div className="row-center" style={{ gap: 8 }}>
                <HelpCircle size={18} style={{ color: '#6d4120' }} />
                <h2 className="headline-sm">Common Questions (Plain &amp; Simple)</h2>
              </div>

              <div className="grid-12" style={{ gap: 16 }}>
                <div
                  className="col-span-6"
                  style={{ padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.9)', border: '1px solid #eadfce' }}
                >
                  <div className="row-center" style={{ gap: 8, fontWeight: 700, marginBottom: 6 }}>
                    <FileCheck2 size={16} style={{ color: '#166534' }} />
                    <span>How do I check if a transcript is real?</span>
                  </div>
                  <p className="body-sm">
                    Open the <strong>Verify Transcript</strong> page and upload the PDF file (or type the Verification Code printed next to the QR code). You will immediately see a green <strong>Confirmed</strong> badge if it is genuine.
                  </p>
                </div>

                <div
                  className="col-span-6"
                  style={{ padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.9)', border: '1px solid #eadfce' }}
                >
                  <div className="row-center" style={{ gap: 8, fontWeight: 700, marginBottom: 6 }}>
                    <QrCode size={16} style={{ color: '#6d4120' }} />
                    <span>What if someone copies a real QR code onto a fake PDF?</span>
                  </div>
                  <p className="body-sm">
                    Scanning a QR code checks that the record exists, while <strong>uploading the PDF file</strong> checks the actual document itself. If even one grade or letter was changed after the university issued it, our portal flags it as <strong>Altered / Invalid</strong>.
                  </p>
                </div>

                <div
                  className="col-span-6"
                  style={{ padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.9)', border: '1px solid #eadfce' }}
                >
                  <div className="row-center" style={{ gap: 8, fontWeight: 700, marginBottom: 6 }}>
                    <ShieldAlert size={16} style={{ color: '#991b1b' }} />
                    <span>What does &ldquo;Revoked&rdquo; mean?</span>
                  </div>
                  <p className="body-sm">
                    If the university updates an older transcript (for example, to fix a typo or reissue an updated copy), the old version is marked <strong>Revoked</strong> and replaced by a new official version.
                  </p>
                </div>

                <div
                  id="privacy"
                  className="col-span-6"
                  style={{ padding: 16, borderRadius: 12, background: 'rgba(255,255,255,0.9)', border: '1px solid #eadfce' }}
                >
                  <div className="row-center" style={{ gap: 8, fontWeight: 700, marginBottom: 6 }}>
                    <CheckCircle2 size={16} style={{ color: '#166534' }} />
                    <span>Is student grade privacy protected?</span>
                  </div>
                  <p className="body-sm">
                    Yes. Anyone scanning a QR code only sees basic confirmation details (name, programme, issue status)—never your full list of course grades unless you share the PDF with them.
                  </p>
                </div>
              </div>

              <div className="row-between" style={{ paddingTop: 8 }}>
                <span className="body-sm">
                  Need help from the Academic Registry? Email{' '}
                  <a href={`mailto:${PORTAL_CONFIG.registryEmail}`} style={{ color: '#6d4120', fontWeight: 700 }}>
                    {PORTAL_CONFIG.registryEmail}
                  </a>
                </span>
                <Link to="/verify" className="pt-btn-bronze">
                  <span>Go to Verify Transcript</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
            </section>
            </MotionReveal>

            {/* Optional Collapsible Section for IT / Adobe Reader Verification */}
            {activeCert && (
              <MotionReveal direction="up">
              <div className="pt-panel" style={{ padding: '16px 22px' }}>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  aria-expanded={showAdvanced}
                  className="row-between"
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    textAlign: 'left',
                    color: '#2c1a0e',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                      Official University Digital Seal Status (Optional — For IT &amp; PDF Readers)
                    </div>
                    <div className="body-sm">
                      Issued by {PORTAL_CONFIG.institutionName} • Active through {formatDate(activeCert.valid_until)}
                    </div>
                  </div>
                  {showAdvanced ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>

                <LiquidExpand open={showAdvanced}>
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 14,
                      borderTop: '1px solid #efe6da',
                    }}
                    className="row-between"
                  >
                    <p className="body-sm" style={{ maxWidth: 560 }}>
                      Organizations that verify signed PDFs offline in Adobe Acrobat Reader can download the university&apos;s official public verification certificate below.
                    </p>
                    <button
                      type="button"
                      className="pt-btn-cream pt-btn-sm"
                      onClick={() => handleDownloadCert(activeCert)}
                    >
                      <Download size={14} />
                      <span>Download University Certificate</span>
                    </button>
                  </div>
                </LiquidExpand>
              </div>
              </MotionReveal>
            )}
          </div>
        </div>
      </div>
    </PublicPortalLayout>
  );
};
