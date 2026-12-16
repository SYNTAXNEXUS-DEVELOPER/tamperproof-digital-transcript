import React, { useEffect, useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { academicsService, studentService } from '../../api/services';
import { Alert, Button, Card, DataTable, StatCard, StatusPill } from '../../components/ui';
import type { Column } from '../../components/ui';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { NavItem } from '../../layouts/DashboardLayout';
import type { AcademicSession, Course, StudentProfile, StudentResult } from '../../types';
import { formatGpa } from '../../utils/format';

const NAV_ITEMS: NavItem[] = [
  { id: 'results', label: 'Result Verification', icon: <ClipboardCheck size={17} /> },
  { id: 'courses', label: 'Course Records', icon: <BookOpen size={17} /> },
  { id: 'sessions', label: 'Academic Sessions', icon: <Calendar size={17} /> },
];

export const ExamOfficerDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('results');
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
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
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load academic records.'))
      .finally(() => setLoading(false));
  }, []);

  const handleVerify = async (resultId: string) => {
    setBusyId(resultId);
    setError(null);
    try {
      const updated = await academicsService.verifyResult(resultId);
      setResults((prev) => prev.map((r) => (r.id === resultId ? updated : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Result verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = results.filter((r) => !r.approved).length;
  const approvedCount = results.filter((r) => r.approved).length;

  const resultColumns: Column<StudentResult>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.student_name}</div>
          <div className="mono-sm">{r.matric_number}</div>
        </div>
      ),
    },
    { key: 'course', header: 'Course', render: (r) => <span className="mono">{r.course_code}</span> },
    { key: 'session', header: 'Session', render: (r) => `${r.session_name} (${r.semester})` },
    { key: 'score', header: 'Score / Grade', align: 'right', render: (r) => <span className="tabular-nums">{r.score} ({r.grade})</span> },
    {
      key: 'status',
      header: 'Verification',
      render: (r) => (
        <StatusPill tone={r.approved ? 'success' : 'warning'}>
          {r.approved ? 'Verified' : 'Pending'}
        </StatusPill>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) =>
        !r.approved ? (
          <Button
            size="sm"
            variant="teal"
            loading={busyId === r.id}
            onClick={() => handleVerify(r.id)}
          >
            <CheckCircle2 size={14} /> Verify Result
          </Button>
        ) : (
          <span className="body-sm">Confirmed</span>
        ),
    },
  ];

  const courseColumns: Column<Course>[] = [
    { key: 'code', header: 'Code', render: (c) => <span className="mono">{c.course_code}</span> },
    { key: 'title', header: 'Title', render: (c) => c.course_title },
    { key: 'dept', header: 'Department', render: (c) => c.department },
    { key: 'level', header: 'Level', align: 'right', render: (c) => <span className="tabular-nums">{c.level}</span> },
    { key: 'unit', header: 'Credit Units', align: 'right', render: (c) => <span className="tabular-nums">{c.credit_unit}</span> },
  ];

  const gpaColumns: Column<StudentProfile>[] = [
    { key: 'matric', header: 'Matriculation No.', render: (s) => <span className="mono">{s.matric_number}</span> },
    { key: 'name', header: 'Student Name', render: (s) => s.full_name },
    { key: 'prog', header: 'Programme', render: (s) => s.programme },
    { key: 'gpa', header: 'Session GPA', align: 'right', render: (s) => <span className="tabular-nums">{formatGpa(s.gpa, s.gpa_scale)}</span> },
    { key: 'cgpa', header: 'CGPA', align: 'right', render: (s) => <strong className="tabular-nums">{formatGpa(s.cgpa, s.gpa_scale)}</strong> },
  ];

  return (
    <DashboardLayout
      title="Examination Office"
      subtitle="Academic sessions, course records, result verification, and GPA/CGPA summaries"
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onNavChange={setActiveNav}
    >
      <div className="stack-lg">
        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid-12">
          <div className="col-span-4">
            <StatCard label="Pending Result Verifications" value={pendingCount} />
          </div>
          <div className="col-span-4">
            <StatCard label="Verified Course Results" value={approvedCount} />
          </div>
          <div className="col-span-4">
            <StatCard label="Active Courses" value={courses.length} />
          </div>
        </div>

        {activeNav === 'results' && (
          <>
            <Card title="Result Management & Verification">
              <DataTable
                columns={resultColumns}
                data={results}
                keyExtractor={(r) => r.id}
                loading={loading}
              />
            </Card>
            <Card title="GPA & CGPA Summaries">
              <DataTable
                columns={gpaColumns}
                data={students}
                keyExtractor={(s) => s.id}
                loading={loading}
              />
            </Card>
          </>
        )}

        {activeNav === 'courses' && (
          <Card title="Course Catalogue">
            <DataTable
              columns={courseColumns}
              data={courses}
              keyExtractor={(c) => c.id}
              loading={loading}
            />
          </Card>
        )}

        {activeNav === 'sessions' && (
          <Card title="Academic Sessions & Semesters">
            <div className="stack-md">
              {sessions.map((ses) => (
                <div
                  key={ses.id}
                  className="row-between"
                  style={{
                    padding: '14px 16px',
                    border: '1px solid var(--color-outline-variant)',
                    borderRadius: 'var(--radius-default)',
                  }}
                >
                  <div>
                    <div className="title-md">{ses.name} Academic Session</div>
                    <div className="body-sm">
                      Semesters: {ses.semesters.map((s) => s.name).join(', ')}
                    </div>
                  </div>
                  <StatusPill tone={ses.is_current ? 'success' : 'neutral'}>
                    {ses.is_current ? 'Current Session' : 'Archived'}
                  </StatusPill>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
};
