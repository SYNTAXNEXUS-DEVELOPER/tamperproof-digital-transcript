import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Globe,
  Link2,
  Lock,
  LogOut,
  Menu,
  Plus,
  QrCode,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { academicsService, studentService, transcriptService } from '../../api/services';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Alert, Button, Card, DataTable, InputField, Modal, StatusPill } from '../../components/ui';
import type { Column } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import type { StudentProfile, StudentResult, TranscriptRequest } from '../../types';
import {
  formatDate,
  formatGpa,
  formatTranscriptStatus,
  getTranscriptStatusTone,
} from '../../utils/format';
import '../../layouts/layouts.css';
import '../public/verification-portal.css';
import './student-portal.css';

type StudentTab = 'dashboard' | 'request' | 'applications' | 'help';

export const StudentDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<StudentTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);
  const [shareItem, setShareItem] = useState<TranscriptRequest | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Request Form State
  const [recipientName, setRecipientName] = useState('');
  const [recipientOrg, setRecipientOrg] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [purpose, setPurpose] = useState('Postgraduate Admission');
  const [deliveryMode, setDeliveryMode] = useState<'DIGITAL' | 'OFFICIAL_PORTAL'>('DIGITAL');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    studentService
      .getMyProfile()
      .then(async (prof) => {
        const [resList, reqList] = await Promise.all([
          academicsService.listResults(prof.id),
          transcriptService.listRequests(),
        ]);
        setProfile(prof);
        setResults(resList);
        setRequests(reqList.filter((r) => r.student_id === prof.id));
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load student records.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const created = await transcriptService.submitRequest({
        recipient_name: recipientName,
        recipient_organization: recipientOrg,
        recipient_email: recipientEmail,
        purpose,
        delivery_mode: deliveryMode,
      });
      setRequests((prev) => [created, ...prev]);
      setRecipientName('');
      setRecipientOrg('');
      setRecipientEmail('');
      setSuccessMsg(`Transcript application ${created.reference_code} submitted to Academic Registry.`);
      setActiveTab('dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit transcript request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (item: TranscriptRequest) => {
    try {
      const blob = await transcriptService.downloadPdf(item.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${item.reference_code}-Signed.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download signed PDF.');
    }
  };

  const handleCopyShareUrl = async (verificationId?: string) => {
    const shareUrl = `${window.location.origin}/verify/${encodeURIComponent(
      verificationId || ''
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(false);
    }
  };

  const issuedTranscripts = requests.filter((r) => r.status === 'ISSUED');
  const activeRequests = requests.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED'].includes(
      r.status
    )
  );
  const currentActive = activeRequests[0] || null;
  const studentDisplayName = profile?.full_name || user?.full_name || 'Student';
  const initials = studentDisplayName
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const requestColumns: Column<TranscriptRequest>[] = [
    { key: 'ref', header: 'Reference', render: (r) => <span className="mono">{r.reference_code}</span> },
    {
      key: 'recipient',
      header: 'Recipient Institution',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 700 }}>{r.recipient_organization}</div>
          <div className="body-sm">{r.recipient_email}</div>
        </div>
      ),
    },
    { key: 'ver', header: 'Version', render: (r) => <span className="tabular-nums">v{r.version}</span> },
    { key: 'date', header: 'Submitted', render: (r) => formatDate(r.submitted_at) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusPill tone={getTranscriptStatusTone(r.status)}>
          {formatTranscriptStatus(r.status)}
        </StatusPill>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="row-center" style={{ gap: 6 }}>
          <Button size="sm" variant="outline" onClick={() => setPreviewItem(r)}>
            <Eye size={14} /> Preview
          </Button>
          {r.status === 'ISSUED' && (
            <Button size="sm" variant="primary" onClick={() => handleDownload(r)}>
              <Download size={14} /> PDF
            </Button>
          )}
        </div>
      ),
    },
  ];

  const resultColumns: Column<StudentResult>[] = [
    { key: 'session', header: 'Session', render: (r) => `${r.session_name} (${r.semester})` },
    { key: 'code', header: 'Course Code', render: (r) => <span className="mono">{r.course_code}</span> },
    { key: 'title', header: 'Course Title', render: (r) => r.course_title },
    { key: 'units', header: 'Units', align: 'right', render: (r) => <span className="tabular-nums">{r.credit_unit}</span> },
    { key: 'grade', header: 'Grade', align: 'right', render: (r) => <strong>{r.grade}</strong> },
    {
      key: 'status',
      header: 'Verification',
      render: (r) => (
        <StatusPill tone={r.approved ? 'success' : 'warning'}>
          {r.approved ? 'Verified' : 'Pending'}
        </StatusPill>
      ),
    },
  ];

  // Determine active request step completion
  const step2Done = currentActive
    ? ['ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED', 'ISSUED'].includes(currentActive.status)
    : false;
  const step3Done = currentActive
    ? ['APPROVED', 'GENERATED', 'DIGITALLY_SIGNED', 'ISSUED'].includes(currentActive.status)
    : false;
  const step4Done = currentActive ? currentActive.status === 'ISSUED' : false;

  return (
    <div className="sp-shell">
      <div className="sp-backdrop" aria-hidden="true" />

      {/* Floating Student Portal Header */}
      <div className="sp-header-wrap">
        <header className="sp-header">
          <div className="sp-header-inner">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="vt-landing-brand"
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}
            >
              <div className="vt-dt-monogram" aria-hidden="true">DT</div>
              <div className="vt-landing-brand-text">
                <span className="vt-landing-brand-title">DIGITAL TRANSCRIPT SYSTEM</span>
                <span className="vt-landing-brand-sub">Student Portal</span>
              </div>
            </button>

            <nav className="sp-nav" aria-label="Student portal navigation">
              <button
                type="button"
                className={`sp-nav-btn ${activeTab === 'dashboard' ? 'sp-nav-btn-active' : ''}`}
                onClick={() => setActiveTab('dashboard')}
              >
                Dashboard
              </button>
              <button
                type="button"
                className={`sp-nav-btn ${activeTab === 'request' ? 'sp-nav-btn-active' : ''}`}
                onClick={() => setActiveTab('request')}
              >
                Request Transcript
              </button>
              <button
                type="button"
                className={`sp-nav-btn ${activeTab === 'applications' ? 'sp-nav-btn-active' : ''}`}
                onClick={() => setActiveTab('applications')}
              >
                My Applications
              </button>
              <Link to="/verify" className="sp-nav-btn" style={{ textDecoration: 'none' }}>
                Verify a Document
              </Link>
              <button
                type="button"
                className={`sp-nav-btn ${activeTab === 'help' ? 'sp-nav-btn-active' : ''}`}
                onClick={() => setActiveTab('help')}
              >
                Help &amp; Support
              </button>
            </nav>

            <div className="sp-profile-group">
              <div className="sp-profile-pill">
                <div className="sp-avatar">{initials}</div>
                <div className="sp-profile-text">
                  <div className="sp-profile-name">{studentDisplayName}</div>
                  <div className="sp-profile-matric mono">{profile?.matric_number || 'STUDENT'}</div>
                </div>
              </div>

              <button
                type="button"
                className="sp-icon-btn"
                onClick={() => setNotifOpen(true)}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell size={16} />
              </button>

              <button
                type="button"
                className="sp-icon-btn sp-profile-text"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} />
              </button>

              <button
                type="button"
                className="sp-icon-btn sp-hamburger"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="vt-landing-mobile-menu">
              <button
                type="button"
                className="vt-landing-mobile-link"
                style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }}
                onClick={() => {
                  setActiveTab('dashboard');
                  setMobileMenuOpen(false);
                }}
              >
                Dashboard
              </button>
              <button
                type="button"
                className="vt-landing-mobile-link"
                style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }}
                onClick={() => {
                  setActiveTab('request');
                  setMobileMenuOpen(false);
                }}
              >
                Request Transcript
              </button>
              <button
                type="button"
                className="vt-landing-mobile-link"
                style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }}
                onClick={() => {
                  setActiveTab('applications');
                  setMobileMenuOpen(false);
                }}
              >
                My Applications &amp; Academic Results
              </button>
              <Link
                to="/verify"
                className="vt-landing-mobile-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                Verify a Document
              </Link>
              <button
                type="button"
                className="vt-landing-mobile-link"
                style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: '#991b1b' }}
                onClick={logout}
              >
                Sign Out
              </button>
            </div>
          )}
        </header>
      </div>

      {/* Main Content */}
      <main className="sp-main">
        {error && <Alert tone="error">{error}</Alert>}
        {successMsg && <Alert tone="success">{successMsg}</Alert>}

        {activeTab === 'dashboard' && (
          <>
            {/* Welcome Greeting Row */}
            <div className="sp-greeting-row">
              <div className="sp-greeting-left">
                <span className="vpp-portal-pill" style={{ alignSelf: 'inherit' }}>
                  <Sparkles size={12} />
                  <span>Student Transcript Portal • Official Access</span>
                </span>
                <h1 className="sp-welcome-title">Welcome back, {studentDisplayName}</h1>
                <p className="sp-welcome-sub">
                  View and download your official digital transcripts, track pending requests, and manage secure verification shares.
                </p>
              </div>

              <button
                type="button"
                className="sp-request-cta"
                onClick={() => setActiveTab('request')}
              >
                <Plus size={16} />
                <span>Request New Transcript</span>
              </button>
            </div>

            {/* 3 KPI Summary Cards */}
            <div className="sp-stats-grid">
              <div
                className="sp-stat-card"
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('applications')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('applications')}
              >
                <div className="sp-stat-title">
                  <span>Issued Transcripts</span>
                  <ArrowRight size={14} style={{ color: '#8b572a' }} />
                </div>
                <div className="sp-stat-num">{issuedTranscripts.length}</div>
                <div className="sp-stat-desc">
                  {issuedTranscripts.length} official transcript ready for download
                </div>
                <span className="sp-tag-green">
                  <Check size={11} /> Active &amp; Verified
                </span>
              </div>

              <div
                className="sp-stat-card"
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab('applications')}
                onKeyDown={(e) => e.key === 'Enter' && setActiveTab('applications')}
              >
                <div className="sp-stat-title">
                  <span>Active Requests</span>
                  <ArrowRight size={14} style={{ color: '#8b572a' }} />
                </div>
                <div className="sp-stat-num">{activeRequests.length}</div>
                <div className="sp-stat-desc">
                  {activeRequests.length
                    ? `${activeRequests.length} request in final issuance stage`
                    : 'No pending requests'}
                </div>
                <span className="sp-tag-amber">
                  <Clock size={11} /> {activeRequests.length ? 'In Progress' : 'Up to Date'}
                </span>
              </div>

              <div
                className="sp-stat-card"
                role="button"
                tabIndex={0}
                onClick={() => issuedTranscripts[0] && setShareItem(issuedTranscripts[0])}
                onKeyDown={(e) => e.key === 'Enter' && issuedTranscripts[0] && setShareItem(issuedTranscripts[0])}
              >
                <div className="sp-stat-title">
                  <span>Secure Verifications</span>
                  <ArrowRight size={14} style={{ color: '#8b572a' }} />
                </div>
                <div className="sp-stat-num">4</div>
                <div className="sp-stat-desc">4 queries by verified employers/institutions</div>
                <span className="sp-tag-tan">
                  <Check size={11} /> Shared Securely
                </span>
              </div>
            </div>

            {/* 2-Column Workspace */}
            <div className="sp-workspace-grid">
              {/* Left: My Official Digital Transcripts */}
              <div>
                <h2 className="sp-section-heading">My Official Digital Transcripts</h2>
                <div className="sp-panel sp-panel-wave">
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#23150b' }}>
                    Available Digital Transcripts
                  </div>
                  <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                    Certified official academic transcripts signed with the university digital signature and verifiable QR code.
                  </p>

                  {issuedTranscripts.length === 0 ? (
                    <div style={{ padding: '24px 0 8px' }}>
                      <p className="body-sm">No issued transcripts yet. Submit a request to receive your signed digital transcript.</p>
                    </div>
                  ) : (
                    issuedTranscripts.map((trx) => (
                      <div key={trx.id} className="sp-transcript-box">
                        <div
                          className="vrv-mini-doc"
                          style={{ width: 112, height: 146, margin: '0 auto', cursor: 'pointer' }}
                          onClick={() => setPreviewItem(trx)}
                          title="Click to preview transcript"
                        >
                          <div className="vrv-mini-doc-header">ACADEMIC TRANSCRIPT</div>
                          <div className="vrv-mini-lines">
                            <div className="vrv-mini-line" style={{ width: '90%' }} />
                            <div className="vrv-mini-line" style={{ width: '75%' }} />
                            <div className="vrv-mini-line" style={{ width: '85%' }} />
                          </div>
                          <div className="vrv-stamp vrv-stamp-valid" style={{ fontSize: 8 }}>
                            ✓ VERIFIED
                          </div>
                          <div className="vrv-mini-footer">
                            <div className="vrv-mini-seal-valid" style={{ width: 24, height: 24 }}>
                              <CheckCircle2 size={13} />
                            </div>
                            <QrCode size={22} style={{ color: '#3b210e' }} />
                          </div>
                        </div>

                        <div className="stack-sm" style={{ gap: 6 }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: '#23150b' }}>
                            Official Undergraduate Transcript
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#3d2c1e' }}>
                            {trx.programme}
                          </div>
                          <div style={{ fontSize: 12, color: '#65574c', lineHeight: '17px' }}>
                            {profile?.standing || 'First Class Honours'} • Matric:{' '}
                            <span className="mono-sm">{trx.matric_number}</span> •{' '}
                            {profile?.faculty || 'Faculty of Engineering & Technology'}
                            <br />
                            Issued: {formatDate(trx.issued_at)} • Transcript ID:{' '}
                            <span className="mono-sm">{trx.reference_code}</span> • Valid Official Copy
                          </div>

                          <div>
                            <span className="sp-tag-green">● Ready to Download</span>
                          </div>

                          <div className="vrv-actions-stack" style={{ marginTop: 8 }}>
                            <button
                              type="button"
                              className="vrv-btn-primary"
                              onClick={() => handleDownload(trx)}
                            >
                              <Download size={15} />
                              <span>Download Signed PDF</span>
                            </button>
                            <button
                              type="button"
                              className="vrv-btn-outline"
                              onClick={() => setShareItem(trx)}
                            >
                              <span>View QR Code &amp; Share Link</span>
                            </button>
                            <button
                              type="button"
                              className="vrv-btn-outline"
                              onClick={() => setActiveTab('request')}
                            >
                              <Send size={14} />
                              <span>Send to Institution / Employer</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right: Track Active Request */}
              <div>
                <h2 className="sp-section-heading">Track Active Request</h2>
                <div className="sp-panel">
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#23150b' }}>
                    Current Application Status
                  </div>
                  {currentActive ? (
                    <>
                      <div className="body-sm" style={{ color: '#65574c', marginTop: 2 }}>
                        Request <span className="mono-sm">#{currentActive.reference_code}</span> • Submitted{' '}
                        {formatDate(currentActive.submitted_at)}
                      </div>

                      <div className="sp-timeline">
                        <div className="sp-step">
                          <div className="sp-step-dot-done">
                            <Check size={12} />
                          </div>
                          <div>
                            <div className="sp-step-title">Request Submitted</div>
                            <div className="sp-step-desc">
                              {formatDate(currentActive.submitted_at)} • Received by Academic Registry
                            </div>
                          </div>
                        </div>

                        <div className="sp-step">
                          <div className={step2Done ? 'sp-step-dot-done' : 'sp-step-dot-active'}>
                            {step2Done ? <Check size={12} /> : <Clock size={12} />}
                          </div>
                          <div>
                            <div className="sp-step-title">Academic Record Verified</div>
                            <div className="sp-step-desc">
                              Course grades &amp; CGPA ({formatGpa(profile?.cgpa, profile?.gpa_scale)}) checked
                            </div>
                          </div>
                        </div>

                        <div className="sp-step">
                          <div className={step3Done ? 'sp-step-dot-done' : 'sp-step-dot-active'}>
                            {step3Done ? <Check size={12} /> : <Clock size={12} />}
                          </div>
                          <div>
                            <div className="sp-step-title">Dean &amp; Faculty Approval</div>
                            <div className="sp-step-desc">
                              {step3Done ? 'Approved by Faculty Board' : 'Awaiting departmental endorsement'}
                            </div>
                          </div>
                        </div>

                        <div className="sp-step">
                          <div className={step4Done ? 'sp-step-dot-done' : 'sp-step-dot-active'}>
                            {step4Done ? <Check size={12} /> : <Clock size={12} />}
                          </div>
                          <div>
                            <div className="sp-step-title">Digital Signing &amp; QR Issuance</div>
                            <div className="sp-step-desc">
                              In Progress • Generating PAdES signature &amp; verification URL (Expected within 12–24 hours)
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="body-sm" style={{ marginTop: 10 }}>
                      You currently have no pending transcript applications.
                    </p>
                  )}

                  <div
                    style={{
                      marginTop: 18,
                      paddingTop: 14,
                      borderTop: '1px solid #eadfce',
                      fontSize: 12,
                      color: '#65574c',
                    }}
                  >
                    Need to make changes? Contact Academic Registry at{' '}
                    <a href="mailto:registrar@university.edu.ng" style={{ color: '#6d4120', fontWeight: 600 }}>
                      registrar@university.edu.ng
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Protection Banner */}
            <section className="sp-protect-card" aria-labelledby="protect-heading">
              <h2 id="protect-heading" className="sp-protect-title">
                How Your Digital Transcript Protects Your Records
              </h2>

              <div className="sp-protect-grid">
                <div className="sp-protect-item">
                  <div className="sp-protect-icon">
                    <Lock size={19} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#23150b' }}>
                      1. Cryptographically Signed
                    </div>
                    <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                      Protected by the university&apos;s official institutional digital signature to prevent forgery.
                    </p>
                  </div>
                </div>

                <div className="sp-protect-item">
                  <div className="sp-protect-icon">
                    <QrCode size={19} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#23150b' }}>
                      2. Instantly Verifiable
                    </div>
                    <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                      Employers and institutions can scan the embedded QR code to instantly verify authenticity.
                    </p>
                  </div>
                </div>

                <div className="sp-protect-item">
                  <div className="sp-protect-icon">
                    <Link2 size={19} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#23150b' }}>
                      3. Tamper-Evident Integrity
                    </div>
                    <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                      Any alteration to grades, names, or credits immediately invalidates the digital signature.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'request' && (
          <div className="grid-12">
            <div className="col-span-8">
              <Card
                title="Request Official Digital Transcript"
                subtitle="Provide recipient institution or employer details for official transcript issuance."
              >
                <form onSubmit={handleRequestSubmit} className="stack-md">
                  <InputField
                    label="Recipient Name / Office"
                    required
                    placeholder="e.g. Graduate Admissions Office"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                  />
                  <InputField
                    label="Recipient Institution / Employer"
                    required
                    placeholder="e.g. University of Manchester"
                    value={recipientOrg}
                    onChange={(e) => setRecipientOrg(e.target.value)}
                  />
                  <InputField
                    label="Recipient Official Email"
                    type="email"
                    required
                    placeholder="admissions@institution.edu"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                  />
                  <div className="grid-12" style={{ gap: 16 }}>
                    <div className="col-span-6 vt-field">
                      <label className="vt-label" htmlFor="req-purpose">Purpose</label>
                      <select
                        id="req-purpose"
                        className="vt-select"
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                      >
                        <option value="Postgraduate Admission">Postgraduate Admission</option>
                        <option value="Employment Verification">Employment Verification</option>
                        <option value="Scholarship Application">Scholarship Application</option>
                        <option value="Credential Evaluation">Credential Evaluation</option>
                      </select>
                    </div>
                    <div className="col-span-6 vt-field">
                      <label className="vt-label" htmlFor="req-delivery">Delivery Mode</label>
                      <select
                        id="req-delivery"
                        className="vt-select"
                        value={deliveryMode}
                        onChange={(e) => setDeliveryMode(e.target.value as 'DIGITAL' | 'OFFICIAL_PORTAL')}
                      >
                        <option value="DIGITAL">Signed Digital PDF</option>
                        <option value="OFFICIAL_PORTAL">Official Portal Dispatch</option>
                      </select>
                    </div>
                  </div>
                  <div className="row-between">
                    <Button type="button" variant="outline" onClick={() => setActiveTab('dashboard')}>
                      Cancel
                    </Button>
                    <button type="submit" className="sp-request-cta" disabled={submitting}>
                      <span>{submitting ? 'Submitting…' : 'Submit Transcript Request'}</span>
                    </button>
                  </div>
                </form>
              </Card>
            </div>

            <div className="col-span-4">
              <Card title="Academic Summary">
                <div className="stack-md">
                  <div>
                    <div className="body-sm">Student Name</div>
                    <strong>{profile?.full_name}</strong>
                  </div>
                  <div>
                    <div className="body-sm">Matriculation Number</div>
                    <div className="mono">{profile?.matric_number}</div>
                  </div>
                  <div>
                    <div className="body-sm">Programme</div>
                    <div>{profile?.programme}</div>
                  </div>
                  <div>
                    <div className="body-sm">Current CGPA / Session GPA</div>
                    <div className="tabular-nums" style={{ fontWeight: 700, fontSize: 16 }}>
                      {formatGpa(profile?.cgpa, profile?.gpa_scale)} • GPA {formatGpa(profile?.gpa, profile?.gpa_scale)}
                    </div>
                  </div>
                  <div>
                    <div className="body-sm">Academic Standing</div>
                    <StatusPill tone="success">{profile?.standing || 'Good Standing'}</StatusPill>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}

        {activeTab === 'applications' && (
          <div className="stack-lg">
            <Card
              title="My Transcript Applications & Issued History"
              action={
                <button type="button" className="sp-request-cta" onClick={() => setActiveTab('request')}>
                  <Plus size={15} /> New Request
                </button>
              }
            >
              <DataTable
                columns={requestColumns}
                data={requests}
                keyExtractor={(r) => r.id}
                loading={loading}
                emptyMessage="No transcript requests submitted yet."
              />
            </Card>

            <Card
              title="Approved Course Results & GPA Summary"
              subtitle={`Current CGPA: ${formatGpa(profile?.cgpa, profile?.gpa_scale)} • Total Credits: ${profile?.total_credits ?? '—'}`}
            >
              <DataTable
                columns={resultColumns}
                data={results}
                keyExtractor={(r) => r.id}
                loading={loading}
              />
            </Card>
          </div>
        )}

        {activeTab === 'help' && (
          <Card title="Student Help & Registry Support">
            <div className="stack-md">
              <p>
                Official digital transcripts are cryptographically signed using the university&apos;s institutional PAdES certificate and linked to an immutable registry verification record.
              </p>
              <Alert tone="info" title="Academic Registry Desk">
                For grade discrepancy inquiries or urgent institutional dispatch, contact{' '}
                <strong>registrar@university.edu.ng</strong> quoting your Matriculation Number (
                <span className="mono">{profile?.matric_number}</span>).
              </Alert>
            </div>
          </Card>
        )}
      </main>

      {/* Dark Gold-Trimmed Footer */}
      <footer className="vt-landing-footer">
        <div className="vt-landing-footer-inner">
          <div className="row-center" style={{ gap: 10 }}>
            <span className="vt-dt-monogram-footer" aria-hidden="true">DT</span>
            <div>
              <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', color: '#f8ebd8' }}>
                Digital Transcript System
              </div>
              <div style={{ fontSize: 11, color: 'rgba(248, 235, 216, 0.65)' }}>
                Official Academic Verification
              </div>
            </div>
          </div>
          <div className="vt-landing-footer-tagline">Secure. Verify. Trust.</div>
          <div className="vt-landing-footer-links">
            <button
              type="button"
              onClick={() => setActiveTab('help')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 12 }}
            >
              Help
            </button>
            <span>•</span>
            <Link to="/verify">Verify Portal</Link>
            <span>•</span>
            <a href="mailto:registrar@university.edu.ng">Support</a>
          </div>
        </div>
        <div className="vt-landing-footer-icons" aria-hidden="true">
          <Lock size={14} />
          <Globe size={14} />
          <Award size={14} />
        </div>
      </footer>

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />

      {/* QR Code & Share Link Modal */}
      <Modal
        open={Boolean(shareItem)}
        onClose={() => setShareItem(null)}
        title="QR Verification & Secure Share Link"
      >
        {shareItem && (
          <div className="stack-md">
            {copiedLink && <Alert tone="success">Verification link copied to clipboard.</Alert>}
            <div style={{ textAlign: 'center', padding: 16, background: '#faf6f0', borderRadius: 12, border: '1px solid #e5d5c3' }}>
              <QrCode size={72} style={{ color: '#3b210e' }} />
              <div style={{ fontWeight: 700, marginTop: 8 }}>{shareItem.reference_code}</div>
              <div className="mono-sm" style={{ color: '#65574c', marginTop: 4 }}>
                {shareItem.verification_id}
              </div>
            </div>
            <div className="row-between">
              <Button variant="outline" onClick={() => setPreviewItem(shareItem)}>
                <Eye size={15} /> Preview Transcript
              </Button>
              <Button variant="primary" onClick={() => handleCopyShareUrl(shareItem.verification_id)}>
                <Copy size={15} /> Copy Verification Link
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Student Notifications"
      >
        <div className="stack-sm">
          <div style={{ padding: 12, borderRadius: 8, background: '#eaf8f0', border: '1px solid #a8dfc0' }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#14532d' }}>
              Official Transcript Ready for Download
            </div>
            <div className="body-sm">
              Your digital transcript ({issuedTranscripts[0]?.reference_code || 'TRX-2026-0412'}) has been signed and issued.
            </div>
          </div>
          {currentActive && (
            <div style={{ padding: 12, borderRadius: 8, background: '#fbf0db', border: '1px solid #ebd1a0' }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: '#78350f' }}>
                Application #{currentActive.reference_code} Update
              </div>
              <div className="body-sm">
                Faculty approval completed; awaiting final PAdES signing &amp; QR issuance.
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
