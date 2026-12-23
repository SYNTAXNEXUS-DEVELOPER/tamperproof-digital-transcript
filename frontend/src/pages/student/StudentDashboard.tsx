import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Link2,
  Lock,
  Plus,
  QrCode,
  Send,
} from 'lucide-react';
import { CertificateSealIcon, MotionItem, MotionReveal, MotionStagger, TabStage } from '../../motion';
import { triggerBlobDownload } from '../../api/client';
import {
  academicsService,
  shareService,
  studentService,
  transcriptService,
} from '../../api/services';
import { HelpSupportPanel } from '../../components/HelpSupportPanel';
import { SecurityAccountPanel } from '../../components/SecurityAccountPanel';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { TranscriptQRCode } from '../../components/TranscriptQRCode';
import { Alert, Button, Modal } from '../../components/ui';
import { PORTAL_CONFIG } from '../../config/portal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  StudentProfile,
  StudentResult,
  TranscriptRequest,
  TranscriptShare,
  VerificationAccessEvent,
} from '../../types';
import { formatDate, formatGpa } from '../../utils/format';
import { StudentAcademicRecords } from './StudentAcademicRecords';
import { StudentApplicationsHub } from './StudentApplicationsHub';
import { StudentDocumentViewer } from './StudentDocumentViewer';
import { StudentRequestForm } from './StudentRequestForm';
import '../public/verification-portal.css';
import './student-portal.css';

type StudentTab = 'dashboard' | 'request' | 'applications' | 'records' | 'profile' | 'viewer' | 'help';

const NAV_TABS: PortalNavTab[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'request', label: 'Request Transcript' },
  { id: 'applications', label: 'My Applications' },
  { id: 'records', label: 'Academic Records' },
  { id: 'profile', label: 'Profile & Privacy' },
  { id: 'verify', label: 'Verify a Document', href: '/verify' },
  { id: 'help', label: 'Help & Support' },
];

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as StudentTab | null;
  const [activeTab, setActiveTab] = useState<StudentTab>(
    urlTab && NAV_TABS.some((t) => t.id === urlTab && !t.href) ? urlTab : 'dashboard'
  );

  useEffect(() => {
    if (urlTab && NAV_TABS.some((t) => t.id === urlTab && !t.href)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (tabId: string) => {
    const next = tabId as StudentTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'help') nextParams.delete('ticket');
    setSearchParams(nextParams, { replace: true });
  };

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [shares, setShares] = useState<TranscriptShare[]>([]);
  const [accessEvents, setAccessEvents] = useState<VerificationAccessEvent[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [viewerItem, setViewerItem] = useState<TranscriptRequest | null>(null);
  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);
  const [shareItem, setShareItem] = useState<TranscriptRequest | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    studentService
      .getMyProfile()
      .then(async (prof) => {
        const [resList, reqList, shrList, accList] = await Promise.all([
          academicsService.listResults(prof.id),
          transcriptService.listRequests(),
          shareService.listShares(),
          shareService.listAccessEvents(),
        ]);
        setProfile(prof);
        setResults(resList);
        setRequests(reqList.filter((r) => r.student_id === prof.id));
        setShares(shrList);
        setAccessEvents(accList);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load student records.');
      });
  }, [toast]);

  const issuedTranscripts = requests.filter((r) => r.status === 'ISSUED');
  const activeRequests = requests.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED'].includes(
      r.status
    )
  );
  const currentActive = activeRequests[0] || null;
  const studentDisplayName = profile?.full_name || user?.full_name || 'Student';

  const handleDownload = async (item: TranscriptRequest) => {
    try {
      const blob = await transcriptService.downloadPdf(item.id);
      triggerBlobDownload(blob, `${item.reference_code}-Signed.pdf`);
      toast.success(`Downloaded ${item.reference_code}-Signed.pdf`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to download signed PDF.');
    }
  };

  const handleCopyShareUrl = async (verificationId?: string, referenceCode?: string) => {
    const code = verificationId || referenceCode || '';
    const shareUrl = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      toast.success('Verification link copied to clipboard.');
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(false);
      toast.error('Unable to copy verification link.');
    }
  };

  const handleOpenViewer = (trx: TranscriptRequest) => {
    setViewerItem(trx);
    setActiveTab('viewer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateShare = async (recipientName: string, recipientEmail: string, expiresAt?: string) => {
    const target = viewerItem || issuedTranscripts[0];
    if (!target) {
      toast.warning('No issued transcript available to share.');
      return;
    }
    try {
      const created = await shareService.createShare({
        transcript_id: target.id,
        recipient_name: recipientName,
        recipient_email: recipientEmail,
        expires_at: expiresAt,
      });
      setShares((prev) => [created, ...prev]);
      toast.success(`Secure transcript share created for ${recipientName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create transcript share.');
      throw err;
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      const updated = await shareService.revokeShare(shareId);
      setShares((prev) => prev.map((s) => (s.id === shareId ? updated : s)));
      toast.success('Transcript share access revoked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke share.');
    }
  };

  const step2Done = currentActive
    ? ['ACADEMIC_VERIFICATION', 'APPROVED', 'GENERATED', 'DIGITALLY_SIGNED', 'ISSUED'].includes(currentActive.status)
    : false;
  const step3Done = currentActive
    ? ['APPROVED', 'GENERATED', 'DIGITALLY_SIGNED', 'ISSUED'].includes(currentActive.status)
    : false;
  const step4Done = currentActive ? currentActive.status === 'ISSUED' : false;

  return (
    <PortalShell
      portalSubtitle="Student Portal"
      roleTitle={profile?.matric_number || 'STUDENT'}
      tabs={NAV_TABS}
      activeTab={activeTab === 'viewer' ? 'applications' : activeTab}
      onTabChange={handleTabChange}
      notificationCount={issuedTranscripts.length + (currentActive ? 1 : 0)}
      notifications={[
        ...(issuedTranscripts[0]
          ? [
              {
                title: 'Official Transcript Ready for Download',
                body: `${issuedTranscripts[0].reference_code} is digitally signed and verifiable.`,
                tone: 'green' as const,
              },
            ]
          : []),
        ...(currentActive
          ? [
              {
                title: `Application #${currentActive.reference_code} In Progress`,
                body: 'Your transcript application is progressing through Registry & Faculty verification.',
                tone: 'amber' as const,
              },
            ]
          : []),
      ]}
    >
      <TabStage activeKey={activeTab === 'viewer' ? 'applications' : activeTab} order={NAV_TABS.map((t) => t.id)}>
      {activeTab === 'dashboard' && (
        <>
          <div className="sp-greeting-row">
            <div className="sp-greeting-left">
              <span className="pt-eyebrow" style={{ alignSelf: 'inherit' }}>
                <CertificateSealIcon size={13} />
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

          <MotionStagger className="sp-stats-grid" gap={0.07}>
            <MotionItem
              className="sp-stat-card"
              role="button"
              tabIndex={0}
              onClick={() =>
                issuedTranscripts[0] ? handleOpenViewer(issuedTranscripts[0]) : setActiveTab('applications')
              }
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
            </MotionItem>

            <MotionItem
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
                  ? `${activeRequests.length} ${activeRequests.length === 1 ? 'request' : 'requests'} in final issuance stage`
                  : 'No pending requests'}
              </div>
              <span className="sp-tag-amber">
                <Clock size={11} /> {activeRequests.length ? 'In Progress' : 'Up to Date'}
              </span>
            </MotionItem>

            <MotionItem
              className="sp-stat-card"
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('applications')}
              onKeyDown={(e) => e.key === 'Enter' && setActiveTab('applications')}
            >
              <div className="sp-stat-title">
                <span>Secure Verifications</span>
                <ArrowRight size={14} style={{ color: '#8b572a' }} />
              </div>
              <div className="sp-stat-num">{accessEvents.length}</div>
              <div className="sp-stat-desc">
                {accessEvents.length} queries by verified employers/institutions
              </div>
              <span className="sp-tag-tan">
                <Check size={11} /> Shared Securely
              </span>
            </MotionItem>
          </MotionStagger>

          <div className="sp-workspace-grid">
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
                  <p className="body-sm" style={{ marginTop: 14 }}>
                    No issued transcripts yet. Submit a request to receive your signed digital transcript.
                  </p>
                ) : (
                  issuedTranscripts.map((trx) => (
                    <div key={trx.id} className="sp-transcript-box">
                      <div
                        className="vrv-mini-doc"
                        style={{ width: 112, height: 146, margin: '0 auto', cursor: 'pointer' }}
                        onClick={() => handleOpenViewer(trx)}
                        title="Open official document viewer"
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

                        <div className="row-center" style={{ gap: 8 }}>
                          <span className="sp-tag-green">● Ready to Download</span>
                          <button
                            type="button"
                            onClick={() => handleOpenViewer(trx)}
                            style={{ background: 'none', border: 'none', color: '#6d4120', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                          >
                            Open Full Document Viewer →
                          </button>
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
                            onClick={() => setActiveTab('applications')}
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
                        <div className="sp-step-dot-done"><Check size={12} /></div>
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
                          <div className="sp-step-title">HOD / Approver Sign-Off</div>
                          <div className="sp-step-desc">
                            {step3Done ? 'Approved by HOD / Authorized Approver' : 'Awaiting HOD / Approver sign-off'}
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
                            Generating official digital signature &amp; verification QR (Expected within 12–24 hours)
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

                <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #eadfce', fontSize: 12, color: '#65574c' }}>
                  Need to make changes? Contact Academic Registry at{' '}
                  <a href={`mailto:${PORTAL_CONFIG.registryEmail}`} style={{ color: '#6d4120', fontWeight: 600 }}>
                    {PORTAL_CONFIG.registryEmail}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <MotionReveal direction="depth">
          <section className="sp-protect-card" aria-labelledby="protect-heading">
            <h2 id="protect-heading" className="sp-protect-title">
              How Your Digital Transcript Protects Your Records
            </h2>
            <div className="sp-protect-grid">
              <div className="sp-protect-item">
                <div className="sp-protect-icon"><Lock size={19} /></div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>1. Officially Signed</div>
                  <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                    Protected by the university&apos;s official institutional digital signature to prevent forgery.
                  </p>
                </div>
              </div>
              <div className="sp-protect-item">
                <div className="sp-protect-icon"><QrCode size={19} /></div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>2. Instantly Verifiable</div>
                  <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                    Employers and institutions can scan the embedded QR code to instantly verify authenticity.
                  </p>
                </div>
              </div>
              <div className="sp-protect-item">
                <div className="sp-protect-icon"><Link2 size={19} /></div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>3. Tamper-Evident Integrity</div>
                  <p className="body-sm" style={{ color: '#5c5046', marginTop: 2 }}>
                    Any alteration to grades, names, or credits immediately invalidates the digital signature.
                  </p>
                </div>
              </div>
            </div>
          </section>
          </MotionReveal>
        </>
      )}

      {activeTab === 'request' && (
        <StudentRequestForm
          profile={profile}
          submitting={submitting}
          onCancel={() => setActiveTab('dashboard')}
          onSubmit={async (payload) => {
            setSubmitting(true);
            try {
              const created = await transcriptService.submitRequest(payload);
              setRequests((prev) => [created, ...prev]);
              toast.success(`Transcript application ${created.reference_code} submitted for Registry review.`);
              setActiveTab('applications');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Unable to submit transcript request.');
            } finally {
              setSubmitting(false);
            }
          }}
        />
      )}

      {activeTab === 'applications' && (
        <StudentApplicationsHub
          requests={requests}
          shares={shares}
          accessEvents={accessEvents}
          onDownload={handleDownload}
          onViewDocument={handleOpenViewer}
          onViewQr={(trx) => setShareItem(trx)}
          onCreateShare={handleCreateShare}
          onRevokeShare={handleRevokeShare}
        />
      )}

      {activeTab === 'records' && (
        <StudentAcademicRecords
          profile={profile}
          results={results}
          onRequestTranscript={() => setActiveTab('request')}
          onViewHistory={() => setActiveTab('applications')}
        />
      )}

      {activeTab === 'viewer' && (viewerItem || issuedTranscripts[0]) && (
        <StudentDocumentViewer
          transcript={(viewerItem || issuedTranscripts[0])!}
          profile={profile}
          results={results}
          onBackToDashboard={() => setActiveTab('dashboard')}
          onBackToApplications={() => setActiveTab('applications')}
          onDownload={handleDownload}
          onCreateShare={async (org, email) => handleCreateShare(org, email)}
        />
      )}

      {activeTab === 'profile' && profile && (
        <div className="stack-lg">
          <div className="pt-split-main">
            <div className="pt-panel pt-panel-wave stack-md">
              <h2 className="headline-sm">Official Student Academic Profile</h2>
              <div className="grid-12" style={{ gap: 14 }}>
                <div className="col-span-6 pt-kv-item">
                  <span className="pt-kv-key">Full Legal Name</span>
                  <span className="pt-kv-val">{profile.full_name}</span>
                </div>
                <div className="col-span-6 pt-kv-item">
                  <span className="pt-kv-key">Matriculation Number</span>
                  <span className="pt-kv-val mono">{profile.matric_number}</span>
                </div>
                <div className="col-span-6 pt-kv-item">
                  <span className="pt-kv-key">Institutional Email</span>
                  <span className="pt-kv-val">{profile.email}</span>
                </div>
                <div className="col-span-6 pt-kv-item">
                  <span className="pt-kv-key">Faculty</span>
                  <span className="pt-kv-val">{profile.faculty}</span>
                </div>
                <div className="col-span-6 pt-kv-item">
                  <span className="pt-kv-key">Department</span>
                  <span className="pt-kv-val">{profile.department}</span>
                </div>
                <div className="col-span-6 pt-kv-item">
                  <span className="pt-kv-key">Degree Programme</span>
                  <span className="pt-kv-val">{profile.programme}</span>
                </div>
                <div className="col-span-4 pt-kv-item">
                  <span className="pt-kv-key">Admission Year</span>
                  <span className="pt-kv-val tabular-nums">{profile.admission_year}</span>
                </div>
                <div className="col-span-4 pt-kv-item">
                  <span className="pt-kv-key">Graduation Year</span>
                  <span className="pt-kv-val tabular-nums">{profile.graduation_year || 'In Progress'}</span>
                </div>
                <div className="col-span-4 pt-kv-item">
                  <span className="pt-kv-key">Cumulative GPA</span>
                  <span className="pt-kv-val tabular-nums">{formatGpa(profile.cgpa, profile.gpa_scale)}</span>
                </div>
              </div>
            </div>

            <div className="pt-panel stack-md">
              <h2 className="headline-sm">Privacy &amp; Controlled Verification Disclosure</h2>
              <p className="body-sm">
                Control what optional award metadata is displayed when an anonymous external verifier scans your transcript QR code without uploading the signed PDF.
              </p>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: 14,
                  borderRadius: 12,
                  background: '#faf4ea',
                  border: '1px solid #e5d5c3',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={profile.privacy_consent_public_award ?? true}
                  onChange={async (e) => {
                    try {
                      const updated = await studentService.updatePrivacyConsent(e.target.checked);
                      setProfile(updated);
                      toast.success('Public verification disclosure preference updated.');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Unable to update privacy preference.');
                    }
                  }}
                  style={{ marginTop: 3 }}
                />
                <div style={{ fontSize: 12.5 }}>
                  <strong>Disclose Degree Classification on Public QR Lookup</strong>
                  <div className="body-sm" style={{ marginTop: 2 }}>
                    When enabled, public QR lookups display your honours class ({profile.standing}). Course-by-course grades are never exposed to anonymous QR scanners.
                  </div>
                </div>
              </label>
            </div>
          </div>

          <SecurityAccountPanel />
        </div>
      )}

      {activeTab === 'help' && <HelpSupportPanel />}
      </TabStage>

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />

      <Modal
        open={Boolean(shareItem)}
        onClose={() => setShareItem(null)}
        title="QR Verification & Secure Share Link"
      >
        {shareItem && (
          <div className="stack-md">
            {copiedLink && <Alert tone="success">Verification link copied to clipboard.</Alert>}
            <div style={{ textAlign: 'center', padding: 16, background: '#faf6f0', borderRadius: 12, border: '1px solid #e5d5c3', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <TranscriptQRCode
                value={`${window.location.origin}/transcript/${shareItem.verification_id || shareItem.reference_code}`}
                size={156}
                label={`Verification QR Code for ${shareItem.reference_code}`}
              />
              <div style={{ fontWeight: 700, marginTop: 10 }}>{shareItem.reference_code}</div>
              <div className="mono-sm" style={{ color: '#65574c', marginTop: 4 }}>
                Verification Code: {shareItem.verification_id || 'Pending issuance'}
              </div>
              <div style={{ fontSize: 11.5, color: '#746253', marginTop: 6 }}>
                Scan with any camera or QR reader to verify this transcript online.
              </div>
            </div>
            <div className="row-between">
              <Button
                variant="outline"
                onClick={() => {
                  const target = shareItem;
                  setShareItem(null);
                  handleOpenViewer(target);
                }}
              >
                <Eye size={15} /> Open Document Viewer
              </Button>
              <Button variant="primary" onClick={() => handleCopyShareUrl(shareItem.verification_id, shareItem.reference_code)}>
                <Copy size={15} /> Copy Verification Link
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PortalShell>
  );
};
