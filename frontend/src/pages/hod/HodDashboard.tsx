import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Eye,
  Lock,
  Stamp,
} from 'lucide-react';
import { MotionItem, MotionStagger, ShieldSealIcon, TabStage } from '../../motion';
import {
  academicsService,
  revocationService,
  studentService,
  transcriptService,
} from '../../api/services';
import { HelpSupportPanel } from '../../components/HelpSupportPanel';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Button, InputField, Modal } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  RevocationRecord,
  StudentProfile,
  StudentResult,
  TranscriptRequest,
} from '../../types';
import { formatDate, formatGpa, formatTimestamp } from '../../utils/format';

type HodTab = 'queue' | 'revocations' | 'boards' | 'history' | 'help';

const NAV_TABS: PortalNavTab[] = [
  { id: 'queue', label: 'Approvals Queue' },
  { id: 'revocations', label: 'Revocation Co-Approvals' },
  { id: 'boards', label: 'Board Sheets' },
  { id: 'history', label: 'Review History' },
  { id: 'help', label: 'Help & Support' },
];

const CHECKLIST_ITEMS = [
  { id: 'bio', title: 'Bio-data & Matriculation Match', sub: 'Confirmed against admissions registry' },
  { id: 'credits', title: 'Credit Completion (134 Credits)', sub: 'Required units fully satisfied' },
  { id: 'cgpa', title: 'Grade Distribution & CGPA Match', sub: 'Cross-checked against Senate Board Sheet #ENG-2026-04' },
  { id: 'senate', title: 'Graduation Senate Clearance', sub: 'Board approved on Nov 18, 2026' },
  { id: 'holds', title: 'Financial & Administrative Holds Clear', sub: 'No outstanding fees or holds' },
];

export const HodDashboard: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as HodTab | null;
  const [activeTab, setActiveTab] = useState<HodTab>(
    urlTab && NAV_TABS.some((t) => t.id === urlTab) ? urlTab : 'queue'
  );

  useEffect(() => {
    if (urlTab && NAV_TABS.some((t) => t.id === urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (tabId: string) => {
    const next = tabId as HodTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'help') nextParams.delete('ticket');
    setSearchParams(nextParams, { replace: true });
  };
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [revocations, setRevocations] = useState<RevocationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({
    bio: true,
    credits: true,
    cgpa: true,
    senate: true,
    holds: true,
  });
  const [reviewNote, setReviewNote] = useState(
    'Checked against Board Sheet #ENG-2026-04. Grades, credits, and First Class classification verified correct. Approved for digital signature.'
  );
  const [busy, setBusy] = useState(false);
  const [flagModalOpen, setFlagModalOpen] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [boardModalOpen, setBoardModalOpen] = useState(false);
  const [historyPreview, setHistoryPreview] = useState<TranscriptRequest | null>(null);

  useEffect(() => {
    Promise.all([
      transcriptService.listRequests(),
      academicsService.listResults(),
      studentService.listStudents(),
      revocationService.listRevocations(),
    ])
      .then(([reqs, res, stus, revs]) => {
        setRequests(reqs);
        setResults(res);
        setStudents(stus);
        setRevocations(revs);
        const firstPending = reqs.find((r) =>
          ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION'].includes(r.status)
        );
        if (firstPending) setSelectedId(firstPending.id);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Failed to load approver queue.')
      );
  }, [toast]);

  const pendingList = requests.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION'].includes(r.status)
  );
  const approvedList = requests.filter((r) =>
    ['APPROVED', 'GENERATED', 'DIGITALLY_SIGNED', 'ISSUED'].includes(r.status)
  );
  const flaggedList = requests.filter((r) => r.status === 'REJECTED');

  const activeDraft =
    pendingList.find((r) => r.id === selectedId) || pendingList[0] || null;
  const activeStudent = students.find((s) => s.id === activeDraft?.student_id) || null;
  const activeResults = results.filter(
    (r) => r.student_id === activeDraft?.student_id && r.approved
  );

  const allChecked = CHECKLIST_ITEMS.every((item) => checkedIds[item.id]);

  const handleApprove = async () => {
    if (!activeDraft) return;
    setBusy(true);
    try {
      const updated = await transcriptService.approve(activeDraft.id, reviewNote);
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(`Authorized ${updated.reference_code} for cryptographic digital signing.`);
      const next = pendingList.find((r) => r.id !== updated.id);
      setSelectedId(next?.id || '');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Authorization failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFlagReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDraft) return;
    setBusy(true);
    try {
      const updated = await transcriptService.reject(activeDraft.id, flagReason);
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(`Returned ${updated.reference_code} to Academic Registry for review.`);
      setFlagModalOpen(false);
      setFlagReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to return transcript.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalShell
      portalSubtitle="Department Approvals"
      roleTitle="HOD / Authorized Approver"
      tabs={NAV_TABS}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      notificationCount={pendingList.length}
      notifications={[
        {
          title: `${pendingList.length} Transcript Drafts Awaiting HOD Authorization`,
          body: 'Cross-check against Senate board sheets to authorize PAdES signing.',
          tone: 'amber',
        },
      ]}
    >
      <header className="pt-hero-center">
        <span className="pt-eyebrow">
          <ShieldSealIcon size={13} />
          <span>Faculty Approval Portal • Chief Examination Officer</span>
        </span>
        <h1 className="pt-serif-title">Approver Workspace: Transcript Review</h1>
        <p className="pt-hero-desc">
          Review academic transcript drafts, cross-check against Senate board sheets, and authorize secure digital signature issuance.
        </p>
      </header>

      {/* 3 KPI Cards */}
      <MotionStagger className="pt-kpi-grid-3" gap={0.07}>
        <MotionItem className="pt-kpi-card" onClick={() => setActiveTab('queue')} style={{ cursor: 'pointer' }}>
          <div className="pt-kpi-label">
            <span>Pending Faculty Approvals</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{pendingList.length}</div>
          <div className="pt-kpi-sub">Transcripts awaiting HOD / Approver sign-off</div>
          <span className="pt-chip pt-chip-amber">
            <Clock size={11} /> Action Required
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card" onClick={() => setActiveTab('history')} style={{ cursor: 'pointer' }}>
          <div className="pt-kpi-label">
            <span>Authorized Transcripts</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{approvedList.length}</div>
          <div className="pt-kpi-sub">Authorized for digital signing &amp; issuance</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Completed
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card" onClick={() => setActiveTab('history')} style={{ cursor: 'pointer' }}>
          <div className="pt-kpi-label">
            <span>Flagged / Queried</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{flaggedList.length}</div>
          <div className="pt-kpi-sub">Returned to Registry for verification</div>
          <span className="pt-chip pt-chip-red">
            <AlertTriangle size={11} /> Under Review
          </span>
        </MotionItem>
      </MotionStagger>

      <TabStage activeKey={activeTab} order={NAV_TABS.map((t) => t.id)}>
      {activeTab === 'queue' && (
        <>
          {pendingList.length > 1 && (
            <div className="row-center" style={{ gap: 8 }}>
              <span className="body-sm" style={{ fontWeight: 700 }}>Select Pending Draft:</span>
              {pendingList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={activeDraft?.id === item.id ? 'pt-btn-bronze pt-btn-sm' : 'pt-btn-cream pt-btn-sm'}
                  onClick={() => setSelectedId(item.id)}
                >
                  #{item.reference_code} — {item.student_name}
                </button>
              ))}
            </div>
          )}

          {activeDraft ? (
            <div className="pt-split-even">
              {/* Left: Draft Certificate Preview */}
              <div>
                <div className="pt-section-label">Academic Transcript Review &amp; Draft</div>
                <div className="pt-panel pt-panel-wave stack-md">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      Active Review: {activeDraft.student_name} ({activeDraft.matric_number})
                    </div>
                    <div className="body-sm">
                      {activeDraft.programme} • {activeStudent?.faculty || 'Faculty of Engineering & Technology'}
                    </div>
                    {activeDraft.approved_results_count === 0 && (
                      <div style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: '#b45309' }}>
                        ⚠ Exam Officer has not verified any course results for this student yet ({activeDraft.pending_results_count ?? 0} pending). Signing will require verified results.
                      </div>
                    )}
                  </div>

                  <div className="pt-cert-frame" style={{ backgroundColor: '#faf4ea' }}>
                    <div className="pt-cert-watermark">DRAFT — PENDING APPROVAL</div>

                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, color: '#6d4120' }}>
                        DT
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 12.5, letterSpacing: 0.4 }}>
                        OFFICIAL ACADEMIC TRANSCRIPT (DRAFT)
                      </div>
                    </div>

                    <div style={{ fontSize: 12, lineHeight: '19px' }}>
                      <div style={{ fontWeight: 700, marginBottom: 2 }}>Student Details</div>
                      <div>Student Name: <strong>{activeDraft.student_name}</strong></div>
                      <div>Matriculation Number: <span className="mono-sm">{activeDraft.matric_number}</span></div>
                      <div>Year of Graduation: {activeStudent?.graduation_year || 2026}</div>
                    </div>

                    <div style={{ fontSize: 12, lineHeight: '19px' }}>
                      <div style={{ fontWeight: 700, marginBottom: 2 }}>Cumulative Summary</div>
                      <div className="row-between">
                        <span>Total Credits Registered: {activeStudent?.total_credits ?? 134}</span>
                        <span>Earned: {activeStudent?.total_credits ?? 134}</span>
                      </div>
                      <div className="row-between">
                        <span>
                          Cumulative GPA:{' '}
                          <strong className="tabular-nums">
                            {formatGpa(activeDraft.cgpa, activeDraft.gpa_scale)}
                          </strong>
                        </span>
                        <span>Classification: <strong>{activeStudent?.standing || 'First Class Honours'}</strong></span>
                      </div>
                    </div>

                    <div className="pt-table-wrap" style={{ border: '1px solid #dfd1be', borderRadius: 6 }}>
                      <table className="pt-table">
                        <thead>
                          <tr>
                            <th>Code</th>
                            <th>Course</th>
                            <th style={{ textAlign: 'center' }}>Units</th>
                            <th style={{ textAlign: 'right' }}>Grade Pt</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeResults.slice(0, 6).map((r) => (
                            <tr key={r.id}>
                              <td className="mono-sm">{r.course_code}</td>
                              <td>{r.course_title}</td>
                              <td className="tabular-nums" style={{ textAlign: 'center' }}>{r.credit_unit}</td>
                              <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.grade_point.toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, letterSpacing: 0.5, color: '#7c6a5a' }}>
                      DRAFT FOR HOD AUTHORIZATION • NO DIGITAL SIGNATURE YET APPLIED
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Approval Checklist & Actions */}
              <div>
                <div className="pt-section-label">Approval Verification Checklist &amp; Actions</div>
                <div className="pt-panel stack-md">
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    Board Sheet Verification Checklist
                  </div>

                  <div className="stack-sm" style={{ gap: 12 }}>
                    {CHECKLIST_ITEMS.map((item) => (
                      <label
                        key={item.id}
                        style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(checkedIds[item.id])}
                          onChange={(e) =>
                            setCheckedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))
                          }
                          style={{ marginTop: 3, accentColor: '#5e3719' }}
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{item.title}</div>
                          <div className="body-sm">{item.sub}</div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="vt-field" style={{ paddingTop: 6 }}>
                    <label className="vt-label" htmlFor="approver-note">Approver Review Note</label>
                    <textarea
                      id="approver-note"
                      rows={3}
                      className="vt-textarea"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                    />
                  </div>

                  <div className="stack-sm">
                    <button
                      type="button"
                      className="pt-btn-bronze"
                      style={{ width: '100%' }}
                      disabled={busy || !allChecked}
                      onClick={handleApprove}
                    >
                      <Stamp size={15} />
                      <span>{busy ? 'Authorizing…' : 'Approve & Authorize Digital Signature'}</span>
                    </button>
                    <button
                      type="button"
                      className="pt-btn-red-outline"
                      style={{ width: '100%' }}
                      disabled={busy}
                      onClick={() => setFlagModalOpen(true)}
                    >
                      <span>Flag / Return to Registry for Review</span>
                    </button>
                    <button
                      type="button"
                      className="pt-btn-cream"
                      style={{ width: '100%' }}
                      onClick={() => setBoardModalOpen(true)}
                    >
                      <span>View Full Senate Board Sheet Reference</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="pt-panel">
              <p className="body-sm">All pending faculty transcript drafts have been reviewed.</p>
            </div>
          )}
        </>
      )}

      {activeTab === 'revocations' && (
        <div className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm">Dual-Control Transcript Revocation Co-Approvals</h2>
          <p className="body-sm">
            Institutional policy requires a second authorised officer to co-approve any transcript revocation initiated by the Academic Registry.
          </p>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Transcript Ref</th>
                  <th>Student</th>
                  <th>Reason</th>
                  <th>Initiated By</th>
                  <th>Initiated At</th>
                  <th>Status / Action</th>
                </tr>
              </thead>
              <tbody>
                {revocations.map((rev) => (
                  <tr key={rev.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{rev.transcript_ref} (v{rev.version})</td>
                    <td>{rev.student_name} ({rev.matric_number})</td>
                    <td>{rev.reason}</td>
                    <td>{rev.initiated_by}</td>
                    <td>{formatTimestamp(rev.initiated_at)}</td>
                    <td>
                      {rev.status === 'PENDING_SECOND_APPROVAL' ? (
                        <button
                          type="button"
                          className="pt-btn-bronze pt-btn-sm"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const updated = await revocationService.approveRevocation(
                                rev.id,
                                user?.full_name || 'HOD / Approver'
                              );
                               setRevocations((prev) =>
                                 prev.map((r) => (r.id === updated.id ? updated : r))
                               );
                               toast.success(
                                 `Co-approved revocation of ${updated.transcript_ref}. Status is now REVOKED.`
                               );
                             } catch (err) {
                               toast.error(err instanceof Error ? err.message : 'Revocation co-approval failed.');
                             } finally {
                               setBusy(false);
                             }
                          }}
                        >
                          Co-Approve Revocation
                        </button>
                      ) : (
                        <span className="pt-chip pt-chip-red">
                          Revoked ({rev.approved_by || 'Co-Approved'})
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'boards' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Senate Approved Board Sheet (#ENG-2026-04)</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Matriculation No.</th>
                  <th>Student</th>
                  <th>Course</th>
                  <th style={{ textAlign: 'right' }}>Score</th>
                  <th style={{ textAlign: 'right' }}>Grade</th>
                </tr>
              </thead>
              <tbody>
                {results.filter((r) => r.approved).map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.matric_number}</td>
                    <td>{r.student_name}</td>
                    <td>{r.course_code} — {r.course_title}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.score}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{r.grade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Faculty Approval &amp; Flagged History</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Student</th>
                  <th>Programme</th>
                  <th>Updated</th>
                  <th>Outcome</th>
                  <th>Notes</th>
                  <th>Document</th>
                </tr>
              </thead>
              <tbody>
                {[...approvedList, ...flaggedList].map((r) => (
                  <tr key={r.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>#{r.reference_code} (v{r.version})</td>
                    <td>{r.student_name} ({r.matric_number})</td>
                    <td>{r.programme}</td>
                    <td>{formatDate(r.updated_at)}</td>
                    <td>
                      {r.status === 'REJECTED' ? (
                        <span className="pt-chip pt-chip-red">Flagged / Returned</span>
                      ) : (
                        <span className="pt-chip pt-chip-green">{r.status}</span>
                      )}
                    </td>
                    <td>{r.rejection_reason || r.approval_note || 'Authorized for signing'}</td>
                    <td>
                      <button
                        type="button"
                        className="pt-btn-cream pt-btn-sm"
                        onClick={() => setHistoryPreview(r)}
                      >
                        <Eye size={13} /> View Transcript
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'help' && <HelpSupportPanel />}
      </TabStage>

      <div className="pt-notice-bar">
        <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
        <span>
          <strong>Security &amp; Compliance Notice:</strong> Authorizing a transcript triggers the cryptographic PAdES digital signing workflow. This action is permanently recorded in the immutable audit log with Approver credentials.
        </span>
      </div>

      <Modal
        open={flagModalOpen}
        onClose={() => setFlagModalOpen(false)}
        title={`Return to Registry — ${activeDraft?.reference_code || ''}`}
      >
        <form onSubmit={handleFlagReturn} className="stack-md">
          <InputField
            label="Discrepancy / Return Reason"
            required
            placeholder="Specify the board sheet mismatch or missing clearance..."
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setFlagModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Return to Registry
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={boardModalOpen}
        onClose={() => setBoardModalOpen(false)}
        title="Senate Board Sheet Reference (#ENG-2026-04)"
      >
        <div className="stack-sm">
          <p className="body-sm">
            <strong>Senate Session:</strong> 142nd Statutory Senate Meeting (18 Nov 2026)
            <br />
            <strong>Candidate:</strong> {activeDraft?.student_name} ({activeDraft?.matric_number})
            <br />
            <strong>Verified CGPA:</strong> {formatGpa(activeDraft?.cgpa, activeDraft?.gpa_scale)} — {activeStudent?.standing || 'First Class Honours'}
          </p>
        </div>
      </Modal>
      <TranscriptPreviewModal
        open={Boolean(historyPreview)}
        onClose={() => setHistoryPreview(null)}
        transcript={historyPreview}
        results={results}
      />
    </PortalShell>
  );
};
