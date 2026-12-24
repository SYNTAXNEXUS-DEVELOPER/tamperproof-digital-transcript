import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, Clock, Edit3, Lock, Plus } from 'lucide-react';
import { AnalyticsChartIcon, MotionItem, MotionStagger, TabStage } from '../../motion';
import { academicsService, studentService } from '../../api/services';
import { HelpSupportPanel } from '../../components/HelpSupportPanel';
import { Button, InputField, Modal } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { PortalShell } from '../../layouts/PortalShell';
import type { PortalNavTab } from '../../layouts/PortalShell';
import type {
  AcademicSession,
  Course,
  DepartmentProgramme,
  StudentProfile,
  StudentResult,
} from '../../types';
import { formatGpa } from '../../utils/format';

type ExamTab = 'results' | 'gpa' | 'courses' | 'sessions' | 'programmes' | 'help';

const NAV_TABS: PortalNavTab[] = [
  { id: 'results', label: 'Result Management' },
  { id: 'gpa', label: 'GPA Summaries' },
  { id: 'courses', label: 'Course Records' },
  { id: 'sessions', label: 'Academic Sessions' },
  { id: 'programmes', label: 'Programmes' },
  { id: 'help', label: 'Help & Support' },
];

export const ExamOfficerDashboard: React.FC = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as ExamTab | null;
  const [activeTab, setActiveTab] = useState<ExamTab>(
    urlTab && NAV_TABS.some((t) => t.id === urlTab) ? urlTab : 'results'
  );

  useEffect(() => {
    if (urlTab && NAV_TABS.some((t) => t.id === urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (tabId: string) => {
    const next = tabId as ExamTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'help') nextParams.delete('ticket');
    setSearchParams(nextParams, { replace: true });
  };
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [programmes, setProgrammes] = useState<DepartmentProgramme[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [selStudentId, setSelStudentId] = useState('');
  const [selCourseId, setSelCourseId] = useState('');
  const [selSession, setSelSession] = useState('2025/2026');
  const [selSemester, setSelSemester] = useState<'First' | 'Second'>('Second');
  const [scoreInput, setScoreInput] = useState('76');
  const [isCarryover, setIsCarryover] = useState(false);

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [creditUnit, setCreditUnit] = useState('3');
  const [courseDept, setCourseDept] = useState('Software Engineering');
  const [courseLevel, setCourseLevel] = useState('400');

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionName, setSessionName] = useState('2026/2027');
  const [sessionCurrent, setSessionCurrent] = useState(false);

  const [editResultTarget, setEditResultTarget] = useState<StudentResult | null>(null);
  const [editScoreInput, setEditScoreInput] = useState('');
  const [editCarryover, setEditCarryover] = useState(false);

  useEffect(() => {
    Promise.all([
      academicsService.listSessions(),
      academicsService.listCourses(),
      academicsService.listResults(),
      studentService.listStudents(),
      academicsService.listDepartments(),
    ])
      .then(([ses, crs, res, stu, progs]) => {
        setSessions(ses);
        setCourses(crs);
        setResults(res);
        setStudents(stu);
        setProgrammes(progs);
        if (stu[0]) setSelStudentId(stu[0].id);
        if (crs[0]) setSelCourseId(crs[0].id);
        if (ses[0]) setSelSession(ses[0].name);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Failed to load academic records.')
      );
  }, [toast]);

  const handleVerify = async (resultId: string) => {
    setBusyId(resultId);
    try {
      const updated = await academicsService.verifyResult(resultId);
      setResults((prev) => prev.map((r) => (r.id === resultId ? updated : r)));
      toast.success(`Verified ${updated.course_code} result for ${updated.student_name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Result verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyAll = async () => {
    setBusyId('verify-all');
    try {
      const res = await academicsService.verifyAllResults();
      const refreshed = await academicsService.listResults();
      setResults(refreshed);
      toast.success(res.detail || `Verified ${res.verified_count} pending result(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Batch verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecordResult = async (e: React.FormEvent) => {
    e.preventDefault();
    const numScore = Number(scoreInput);
    if (Number.isNaN(numScore) || numScore < 0 || numScore > 100) {
      toast.warning('Score must be between 0 and 100.');
      return;
    }
    setBusyId('record');
    try {
      const created = await academicsService.recordResult({
        student_id: selStudentId,
        course_id: selCourseId,
        session_name: selSession,
        semester: selSemester,
        score: numScore,
        is_carryover: isCarryover,
      });
      setResults((prev) => [created, ...prev]);
      toast.success(`Recorded ${created.course_code} (${created.grade}) for ${created.student_name} — awaiting verification.`);
      setResultModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record result.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('course');
    try {
      const created = await academicsService.createCourse({
        course_code: courseCode.trim().toUpperCase(),
        course_title: courseTitle.trim(),
        credit_unit: Number(creditUnit) || 3,
        department: courseDept.trim(),
        level: Number(courseLevel) || 400,
      });
      setCourses((prev) => [created, ...prev]);
      toast.success(`Added course ${created.course_code} — ${created.course_title}.`);
      setCourseModalOpen(false);
      setCourseCode('');
      setCourseTitle('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create course.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('session');
    try {
      await academicsService.createSession(sessionName.trim(), sessionCurrent);
      const updatedList = await academicsService.listSessions();
      setSessions(updatedList);
      toast.success(`Created academic session ${sessionName.trim()}.`);
      setSessionModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create session.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEditResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editResultTarget) return;
    const numScore = Number(editScoreInput);
    if (Number.isNaN(numScore) || numScore < 0 || numScore > 100) {
      toast.warning('Score must be between 0 and 100.');
      return;
    }
    setBusyId(editResultTarget.id);
    try {
      const updated = await academicsService.editResult(editResultTarget.id, {
        score: numScore,
        is_carryover: editCarryover,
      });
      setResults((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(`Updated ${updated.course_code} score to ${updated.score} (${updated.grade}).`);
      setEditResultTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update result.');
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
      onTabChange={handleTabChange}
      notificationCount={pendingResults.length}
      notifications={[
        {
          title: `${pendingResults.length} Course Results Awaiting Verification`,
          body: 'Only verified results are eligible for official transcript generation.',
          tone: 'amber',
        },
      ]}
    >
      <header className="pt-hero-center">
        <span className="pt-eyebrow">
          <AnalyticsChartIcon size={13} />
          <span>Examination Office • Academic Result Governance</span>
        </span>
        <h1 className="pt-serif-title">Examination Officer Workspace</h1>
        <p className="pt-hero-desc">
          Manage course registrations &amp; results, confirm approved semester grades, validate GPA/CGPA calculations, and maintain academic sessions.
        </p>
      </header>

      <MotionStagger className="pt-kpi-grid-3" gap={0.07}>
        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Pending Result Verifications</span></div>
          <div className="pt-kpi-value">{pendingResults.length}</div>
          <div className="pt-kpi-sub">Course entries awaiting confirmation</div>
          <span className="pt-chip pt-chip-amber">
            <Clock size={11} /> Action Required
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Verified Course Results</span></div>
          <div className="pt-kpi-value">{verifiedResults.length}</div>
          <div className="pt-kpi-sub">Approved for transcript snapshots</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Senate Ready
          </span>
        </MotionItem>

        <MotionItem className="pt-kpi-card">
          <div className="pt-kpi-label"><span>Active Catalogue Courses</span></div>
          <div className="pt-kpi-value">{courses.length}</div>
          <div className="pt-kpi-sub">{programmes.length} approved degree programmes</div>
          <span className="pt-chip pt-chip-tan"><Check size={11} /> Active Session</span>
        </MotionItem>
      </MotionStagger>

      <TabStage activeKey={activeTab} order={NAV_TABS.map((t) => t.id)}>
      {activeTab === 'results' && (
        <div className="pt-panel pt-panel-wave stack-md">
          <div className="row-between">
            <h2 className="headline-sm">Result Management &amp; Verification Queue</h2>
            <div className="row-center" style={{ gap: 8, flexWrap: 'wrap' }}>
              {pendingResults.length > 0 && (
                <button
                  type="button"
                  className="pt-btn-cream pt-btn-sm"
                  disabled={busyId === 'verify-all'}
                  onClick={handleVerifyAll}
                >
                  <Check size={14} />
                  <span>{busyId === 'verify-all' ? 'Verifying…' : `Verify All Pending (${pendingResults.length})`}</span>
                </button>
              )}
              <button type="button" className="pt-btn-bronze pt-btn-sm" onClick={() => setResultModalOpen(true)}>
                <Plus size={14} />
                <span>Record Student Result</span>
              </button>
            </div>
          </div>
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
                    <td>
                      <span className="mono">{r.course_code}</span> — {r.course_title}
                      {r.is_carryover && (
                        <span className="pt-chip pt-chip-amber" style={{ marginLeft: 6 }}>Carryover</span>
                      )}
                    </td>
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
                        <div className="row-center" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="pt-btn-cream pt-btn-sm"
                            disabled={busyId === r.id}
                            onClick={() => {
                              setEditResultTarget(r);
                              setEditScoreInput(String(r.score));
                              setEditCarryover(Boolean(r.is_carryover));
                            }}
                          >
                            <Edit3 size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            className="pt-btn-bronze pt-btn-sm"
                            disabled={busyId === r.id}
                            onClick={() => handleVerify(r.id)}
                          >
                            <CheckCircle2 size={13} /> Verify
                          </button>
                        </div>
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
          <div className="row-between">
            <h2 className="headline-sm">Student GPA &amp; CGPA Calculations</h2>
            <span className="body-sm">Formula: GPA = ∑(CreditUnit_i × GradePoint_i) / ∑(CreditUnit_i)</span>
          </div>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Matriculation No.</th>
                  <th>Student Name</th>
                  <th>Programme</th>
                  <th style={{ textAlign: 'right' }}>Total Credits</th>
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
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{s.total_credits}</td>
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
          <div className="row-between">
            <h2 className="headline-sm">Departmental Course Catalogue</h2>
            <button type="button" className="pt-btn-bronze pt-btn-sm" onClick={() => setCourseModalOpen(true)}>
              <Plus size={14} />
              <span>Add Course</span>
            </button>
          </div>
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
          <div className="row-between">
            <h2 className="headline-sm">Academic Sessions &amp; Semesters</h2>
            <button type="button" className="pt-btn-bronze pt-btn-sm" onClick={() => setSessionModalOpen(true)}>
              <Plus size={14} />
              <span>New Academic Session</span>
            </button>
          </div>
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
                <div className="row-center" style={{ gap: 8 }}>
                  <span className={`pt-chip ${ses.is_current ? 'pt-chip-green' : 'pt-chip-tan'}`}>
                    {ses.is_current ? 'Current Session' : 'Archived'}
                  </span>
                  {!ses.is_current && (
                    <button
                      type="button"
                      className="pt-btn-cream pt-btn-sm"
                      onClick={async () => {
                        try {
                          await academicsService.setCurrentSession(ses.id);
                          const updated = await academicsService.listSessions();
                          setSessions(updated);
                          toast.success(`${ses.name} set as current academic session.`);
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Failed to update current session.');
                        }
                      }}
                    >
                      Set Current
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'programmes' && (
        <div className="pt-panel stack-md">
          <h2 className="headline-sm">Approved Faculties, Departments &amp; Degree Programmes</h2>
          <div className="pt-table-wrap">
            <table className="pt-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Faculty</th>
                  <th>Department</th>
                  <th>Degree Programme</th>
                  <th style={{ textAlign: 'right' }}>Scale</th>
                  <th style={{ textAlign: 'right' }}>Min. Credits</th>
                </tr>
              </thead>
              <tbody>
                {programmes.map((p) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{p.degree_code}</td>
                    <td>{p.faculty}</td>
                    <td>{p.department}</td>
                    <td>{p.programme}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{p.gpa_scale.toFixed(2)}</td>
                    <td className="tabular-nums" style={{ textAlign: 'right' }}>{p.min_graduation_credits}</td>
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
          <strong>Academic Record Integrity:</strong> Grade verifications and GPA calculations are bound to immutable transcript snapshots prior to cryptographic signing.
        </span>
      </div>

      {/* Record Student Result Modal */}
      <Modal open={resultModalOpen} onClose={() => setResultModalOpen(false)} title="Record Student Course Result">
        <form onSubmit={handleRecordResult} className="stack-md">
          <div className="vt-field">
            <label className="vt-label" htmlFor="res-stu">Student</label>
            <select id="res-stu" className="vt-select" value={selStudentId} onChange={(e) => setSelStudentId(e.target.value)}>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.matric_number})</option>
              ))}
            </select>
          </div>
          <div className="vt-field">
            <label className="vt-label" htmlFor="res-crs">Course</label>
            <select id="res-crs" className="vt-select" value={selCourseId} onChange={(e) => setSelCourseId(e.target.value)}>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.course_code} — {c.course_title} ({c.credit_unit}u)</option>
              ))}
            </select>
          </div>
          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-span-6 vt-field">
              <label className="vt-label" htmlFor="res-ses">Session</label>
              <select id="res-ses" className="vt-select" value={selSession} onChange={(e) => setSelSession(e.target.value)}>
                {sessions.map((s) => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="col-span-6 vt-field">
              <label className="vt-label" htmlFor="res-sem">Semester</label>
              <select id="res-sem" className="vt-select" value={selSemester} onChange={(e) => setSelSemester(e.target.value as 'First' | 'Second')}>
                <option value="First">First</option>
                <option value="Second">Second</option>
              </select>
            </div>
          </div>
          <InputField
            label="Raw Examination Score (0 – 100)"
            type="number"
            min={0}
            max={100}
            required
            value={scoreInput}
            onChange={(e) => setScoreInput(e.target.value)}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
            <input type="checkbox" checked={isCarryover} onChange={(e) => setIsCarryover(e.target.checked)} />
            <span>Mark as Carryover / Repeat Registration</span>
          </label>
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setResultModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busyId === 'record'}>Save Result Entry</Button>
          </div>
        </form>
      </Modal>

      {/* Add Course Modal */}
      <Modal open={courseModalOpen} onClose={() => setCourseModalOpen(false)} title="Add Catalogue Course">
        <form onSubmit={handleCreateCourse} className="stack-md">
          <InputField label="Course Code" mono required placeholder="e.g. SWE 412" value={courseCode} onChange={(e) => setCourseCode(e.target.value)} />
          <InputField label="Course Title" required placeholder="e.g. Cloud Security Architecture" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} />
          <InputField label="Department" required value={courseDept} onChange={(e) => setCourseDept(e.target.value)} />
          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-span-6">
              <InputField label="Credit Units" type="number" min={1} max={12} required value={creditUnit} onChange={(e) => setCreditUnit(e.target.value)} />
            </div>
            <div className="col-span-6">
              <InputField label="Level" type="number" required value={courseLevel} onChange={(e) => setCourseLevel(e.target.value)} />
            </div>
          </div>
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setCourseModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busyId === 'course'}>Create Course</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Student Result Modal */}
      <Modal
        open={Boolean(editResultTarget)}
        onClose={() => setEditResultTarget(null)}
        title={`Edit Result — ${editResultTarget?.course_code || ''}`}
      >
        <form onSubmit={handleEditResult} className="stack-md">
          <InputField
            label="Raw Examination Score (0 – 100)"
            type="number"
            min={0}
            max={100}
            required
            value={editScoreInput}
            onChange={(e) => setEditScoreInput(e.target.value)}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
            <input type="checkbox" checked={editCarryover} onChange={(e) => setEditCarryover(e.target.checked)} />
            <span>Mark as Carryover / Repeat Registration</span>
          </label>
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setEditResultTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busyId === editResultTarget?.id}>Save Score</Button>
          </div>
        </form>
      </Modal>

      {/* New Academic Session Modal */}
      <Modal open={sessionModalOpen} onClose={() => setSessionModalOpen(false)} title="Create Academic Session">
        <form onSubmit={handleCreateSession} className="stack-md">
          <InputField label="Academic Session Name" required placeholder="e.g. 2026/2027" value={sessionName} onChange={(e) => setSessionName(e.target.value)} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
            <input type="checkbox" checked={sessionCurrent} onChange={(e) => setSessionCurrent(e.target.checked)} />
            <span>Set as Current Active Session</span>
          </label>
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setSessionModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busyId === 'session'}>Create Session</Button>
          </div>
        </form>
      </Modal>
    </PortalShell>
  );
};
