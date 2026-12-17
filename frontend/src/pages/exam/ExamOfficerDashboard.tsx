import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Clock, Lock, Sparkles } from 'lucide-react';
import { academicsService, studentService } from '../../api/services';
import { Alert } from '../../components/ui';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type { AcademicSession, Course, StudentProfile, StudentResult } from '../../types';
import { formatGpa } from '../../utils/format';

type ExamTab = 'results' | 'gpa' | 'courses' | 'sessions' | 'help';

const NAV_TABS: PortalNavTab[] = [
  { id: 'results', label: 'Result Verification' },
  { id: 'gpa', label: 'GPA Summaries' },
  { id: 'courses', label: 'Course Records' },
  { id: 'sessions', label: 'Academic Sessions' },
  { id: 'help', label: 'Help & Support' },
];

export const ExamOfficerDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ExamTab>('results');
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      academicsService.listSessions(),
      academicsService.listCourses(),
      academicsService.listResults(),
      studentService.listStudents(),
    ])
      .then(([ses, crs, res, stu]) => {
        setSessions(ses);
        setCourses(crs);
        setResults(res);
        setStudents(stu);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load academic records.')
      );
  }, []);

  const handleVerify = async (resultId: string) => {
    setBusyId(resultId);
    setError(null);
    try {
      const updated = await academicsService.verifyResult(resultId);
      setResults((prev) => prev.map((r) => (r.id === resultId ? updated : r)));
      setSuccessMsg(`Verified ${updated.course_code} result for ${updated.student_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Result verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingResults = results.filter((r) => !r.approved);
  const verifiedResults = results.filter((r) => r.approved);

  return (
    <PortalShell
      portalSubtitle="Examination Office"
      roleTitle="Departmental Examination Officer"
      tabs={NAV_TABS}
      activeTab={activeTab}
      onTabChange={(id) => {
        setSuccessMsg(null);
        setActiveTab(id as ExamTab);
      }}
      notificationCount={pendingResults.length}
      notifications={[
        {
          title: `${pendingResults.length} Course Results Awaiting Verification`,
          body: 'Only verified results are eligible for official transcript generation.',
          tone: 'amber',
        },
      ]}
    >
      {error && <Alert tone="error">{error}</Alert>}
      {successMsg && <Alert tone="success">{successMsg}</Alert>}

      <header className="pt-hero-center">
        <span className="pt-eyebrow">
          <Sparkles size={12} />
          <span>Examination Office • Academic Result Governance</span>
        </span>
        <h1 className="pt-serif-title">Examination Officer Workspace</h1>
        <p className="pt-hero-desc">
          Confirm approved semester grades, validate GPA and CGPA calculations, and maintain course and session records.
        </p>
      </header>

      <div className="pt-kpi-grid-3">
        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Pending Result Verifications</span></div>
          <div className="pt-kpi-value">{pendingResults.length}</div>
          <div className="pt-kpi-sub">Course entries awaiting confirmation</div>
          <span className="pt-chip pt-chip-amber">
            <Clock size={11} /> Action Required
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Verified Course Results</span></div>
          <div className="pt-kpi-value">{verifiedResults.length}</div>
          <div className="pt-kpi-sub">Approved for transcript snapshots</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Senate Ready
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Active Catalogue Courses</span></div>
          <div className="pt-kpi-value">{courses.length}</div>
          <div className="pt-kpi-sub">Current academic session courses</div>
          <span className="pt-chip pt-chip-tan">✦ Active Session</span>
        </div>
      </div>

      {activeTab === 'results' && (
        <div className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm">Course Result Verification Queue</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Student / Matric</th>
                  <th>Session</th>
                  <th>Course</th>
                  <th style={{ textAlign: 'right' }}>Units</th>
                  <th style={{ textAlign: 'right' }}>Score / Grade</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{r.student_name}</div>
                      <div className="mono-sm" style={{ color: '#6e5f52' }}>{r.matric_number}</div>
                    </td>
                    <td>{r.session_name} ({r.semester})</td>
                    <td><span className="mono">{r.course_code}</span> — {r.course_title}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.credit_unit}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 700 }}>
                      {r.score} ({r.grade})
                    </td>
                    <td>
                      {r.approved ? (
                        <span className="pt-chip pt-chip-green"><Check size={11} /> Verified</span>
                      ) : (
                        <span className="pt-chip pt-chip-amber">Pending</span>
                      )}
                    </td>
                    <td>
                      {!r.approved ? (
                        <button
                          type="button"
                          className="pt-btn-bronze pt-btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => handleVerify(r.id)}
                        >
                          <CheckCircle2 size={13} /> Verify Result
                        </button>
                      ) : (
                        <span className="body-sm">Confirmed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'gpa' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Student GPA &amp; CGPA Calculations</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Matriculation No.</th>
                  <th>Student Name</th>
                  <th>Programme</th>
                  <th style={{ textAlign: 'right' }}>Session GPA</th>
                  <th style={{ textAlign: 'right' }}>Cumulative GPA</th>
                  <th>Classification</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{s.matric_number}</td>
                    <td>{s.full_name}</td>
                    <td>{s.programme}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{formatGpa(s.gpa, s.gpa_scale)}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right', fontWeight: 700 }}>{formatGpa(s.cgpa, s.gpa_scale)}</td>
                    <td>{s.standing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'courses' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Departmental Course Catalogue</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Course Code</th>
                  <th>Course Title</th>
                  <th>Department</th>
                  <th style={{ textAlign: 'right' }}>Level</th>
                  <th style={{ textAlign: 'right' }}>Credit Units</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{c.course_code}</td>
                    <td>{c.course_title}</td>
                    <td>{c.department}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{c.level}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{c.credit_unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sessions' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Academic Sessions &amp; Semesters</h2>
          <div className="stack-sm">
            {sessions.map((ses) => (
              <div
                key={ses.id}
                className="row-between"
                style={{ padding: '14px 16px', borderRadius: 12, border: '1px solid #e5d5c3', background: '#faf6f0' }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{ses.name} Academic Session</div>
                  <div className="body-sm">Semesters: {ses.semesters.map((s) => s.name).join(', ')}</div>
                </div>
                <span className={`pt-chip ${ses.is_current ? 'pt-chip-green' : 'pt-chip-tan'}`}>
                  {ses.is_current ? 'Current Session' : 'Archived'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'help' && (
        <div className="pt-panel">
          <p className="body-sm">
            Only verified and approved course results enter official transcript generation. Any post-issuance grade correction requires dual-authorized transcript revocation and versioned re-issuance.
          </p>
        </div>
      )}

      <div className="pt-notice-bar">
        <Lock size={18} style={{ color: '#b08448', flexShrink: 0 }} />
        <span>
          <strong>Academic Record Integrity:</strong> Grade verifications and GPA calculations are bound to immutable transcript snapshots prior to cryptographic signing.
        </span>
      </div>
    </PortalShell>
  );
};
