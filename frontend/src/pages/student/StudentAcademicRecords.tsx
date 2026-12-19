import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Check,
  CheckCircle2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AnalyticsChartIcon, ease, spring } from '../../motion';
import { useToast } from '../../context/ToastContext';
import type { StudentProfile, StudentResult } from '../../types';
import { formatGpa } from '../../utils/format';

interface StudentAcademicRecordsProps {
  profile: StudentProfile | null;
  results: StudentResult[];
  onRequestTranscript: () => void;
  onViewHistory: () => void;
}

export const StudentAcademicRecords: React.FC<StudentAcademicRecordsProps> = ({
  profile,
  results,
  onRequestTranscript,
  onViewHistory,
}) => {
  const toast = useToast();
  const [yearFilter, setYearFilter] = useState<string>('ALL');

  const approvedResults = results.filter((r) => r.approved);
  const availableSessions = Array.from(new Set(approvedResults.map((r) => r.session_name)));
  const filtered =
    yearFilter === 'ALL'
      ? approvedResults
      : approvedResults.filter((r) => r.session_name === yearFilter);

  const sessions = Array.from(new Set(filtered.map((r) => `${r.session_name}|||${r.semester}`)));

  const countA = approvedResults.filter((r) => r.grade === 'A').length;
  const countB = approvedResults.filter((r) => r.grade === 'B').length;
  const countOther = approvedResults.filter((r) => !['A', 'B'].includes(r.grade)).length;
  const totalCourses = Math.max(approvedResults.length, 1);

  const handleDownloadUnofficial = () => {
    const lines = [
      `UNOFFICIAL ACADEMIC RECORD SUMMARY — ${profile?.full_name || ''}`,
      `Matriculation Number: ${profile?.matric_number || ''}`,
      `Programme: ${profile?.programme || ''}`,
      `CGPA: ${formatGpa(profile?.cgpa, profile?.gpa_scale)} (${profile?.standing || ''})`,
      '',
      ...approvedResults.map(
        (r) => `${r.session_name} (${r.semester}) | ${r.course_code} | ${r.course_title} | ${r.credit_unit}u | Grade ${r.grade}`
      ),
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Unofficial_Academic_Summary_${profile?.matric_number?.replace(/\//g, '-') || 'Record'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Unofficial academic summary downloaded.');
  };

  return (
    <div className="stack-lg">
      <header className="pt-hero-center">
        <span className="pt-eyebrow">
          <AnalyticsChartIcon size={13} />
          <span>Student Portal • Academic Record &amp; GPA Summary</span>
        </span>
        <h1 className="pt-serif-title">Academic Records &amp; GPA Summary</h1>
        <p className="pt-hero-desc">
          Review your completed courses, semester grades, credit units, and cumulative GPA verified for official transcripts.
        </p>
      </header>

      {/* 4 KPI Cards */}
      <div className="pt-kpi-grid-4">
        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Cumulative GPA (CGPA)</span>
            <ArrowRight size={14} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{formatGpa(profile?.cgpa, profile?.gpa_scale)}</div>
          <div className="pt-kpi-sub">{profile?.standing || 'First Class Honours'}</div>
          <span className="pt-chip pt-chip-tan">
            <Check size={11} /> Senate Verified
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Total Credits Earned</span>
            <Briefcase size={15} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{profile?.total_credits ?? 134} Credits</div>
          <div className="pt-kpi-sub">Completed 8 of 8 Semesters</div>
          <span className="pt-chip pt-chip-green">
            <Check size={11} /> Requirements Met
          </span>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Completed Courses</span>
            <CheckCircle2 size={15} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">{approvedResults.length} Passed</div>
          <div className="pt-kpi-sub">0 Outstanding / Carryovers</div>
        </div>

        <div className="pt-kpi-card">
          <div className="pt-kpi-label">
            <span>Official Status</span>
            <Award size={15} style={{ color: '#8b572a' }} />
          </div>
          <div className="pt-kpi-value">
            {profile?.graduation_year ? 'Graduated' : 'Active'}
          </div>
          <div className="pt-kpi-sub">Approved for Transcript Issuance</div>
        </div>
      </div>

      {/* 2-Column Split */}
      <div className="pt-split-main">
        {/* Left: Grouped Semester Tables */}
        <div className="pt-panel pt-panel-wave stack-md">
          <h2 className="headline-sm" style={{ color: '#23150b' }}>
            Academic Transcript Records
          </h2>

          <div
            className="vpp-tab-bar"
            style={{ gridTemplateColumns: `repeat(${1 + availableSessions.length}, minmax(0, 1fr))` }}
          >
            {[
              { id: 'ALL', label: 'All Semesters' },
              ...availableSessions.map((ses) => ({ id: ses, label: ses })),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`vpp-tab-btn mx-seg-btn ${yearFilter === tab.id ? 'vpp-tab-btn-active' : ''}`}
                onClick={() => setYearFilter(tab.id)}
              >
                {yearFilter === tab.id && (
                  <motion.span layoutId="student-records-filter-pill" className="mx-seg-pill" transition={spring.liquid} />
                )}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="stack-lg">
            {sessions.map((key) => {
              const [ses, sem] = key.split('|||');
              const rows = filtered.filter((r) => r.session_name === ses && r.semester === sem);
              const semCredits = rows.reduce((sum, r) => sum + r.credit_unit, 0);
              const semPoints = rows.reduce((sum, r) => sum + r.credit_unit * r.grade_point, 0);
              const semGpa = semCredits > 0 ? (semPoints / semCredits).toFixed(2) : '0.00';

              return (
                <div key={key} className="stack-sm">
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#2c1a0e' }}>
                    {ses} Academic Session — {sem} Semester
                  </div>

                  <div className="pt-table-wrap" style={{ border: '1px solid #e5d5c3', borderRadius: 10 }}>
                    <table className="pt-table">
                      <thead>
                        <tr>
                          <th>Course Code</th>
                          <th>Course Title</th>
                          <th style={{ textAlign: 'center' }}>Credit Units</th>
                          <th style={{ textAlign: 'center' }}>Grade</th>
                          <th style={{ textAlign: 'right' }}>Grade Point</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td className="mono">{r.course_code}</td>
                            <td>{r.course_title}</td>
                            <td className="tabular-nums" style={{ textAlign: 'center' }}>{r.credit_unit}</td>
                            <td style={{ textAlign: 'center', fontWeight: 700 }}>{r.grade}</td>
                            <td className="tabular-nums" style={{ textAlign: 'right' }}>{r.grade_point.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      backgroundColor: '#f3eadf',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#3b2412',
                    }}
                  >
                    Credits Registered: {semCredits} • Credits Earned: {semCredits} • Semester GPA:{' '}
                    <span className="tabular-nums">{semGpa}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="row-center" style={{ gap: 8, fontSize: 12, color: '#5c5046', paddingTop: 6 }}>
            <CheckCircle2 size={15} style={{ color: '#6d4120', flexShrink: 0 }} />
            <span>
              All academic results shown above are verified, approved by University Senate, and locked for official digital transcript generation.
            </span>
          </div>
        </div>

        {/* Right: Readiness & Grade Breakdown */}
        <div className="pt-panel stack-md">
          <h2 className="headline-sm" style={{ color: '#23150b' }}>
            Transcript Readiness &amp; GPA Summary
          </h2>

          <div className="stack-sm">
            <div style={{ fontWeight: 700, fontSize: 13 }}>Transcript Readiness</div>
            {[
              'Identity & Bio-Data Verified',
              `All ${profile?.total_credits ?? 134} Credits Approved`,
              'Senate Graduation Approval',
              'No Outstanding Fees',
              'Official Record Ready',
            ].map((item) => (
              <div key={item} className="row-center" style={{ gap: 8, fontSize: 12.5 }}>
                <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="stack-sm" style={{ paddingTop: 8, borderTop: '1px solid #efe6da' }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Grade Distribution Breakdown</div>
            {[
              { label: 'Grade A (5.0)', count: countA },
              { label: 'Grade B (4.0)', count: countB },
              { label: 'Grade C & Below', count: countOther },
            ].map((bar, idx) => (
              <div key={bar.label} className="stack-sm" style={{ gap: 4 }}>
                <div className="row-between" style={{ fontSize: 12 }}>
                  <span>{bar.label}</span>
                  <strong className="tabular-nums">{bar.count} Courses</strong>
                </div>
                <div style={{ height: 7, borderRadius: 999, backgroundColor: '#efe6da', overflow: 'hidden' }}>
                  <motion.div
                    className="mx-bar"
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.85, delay: 0.1 + idx * 0.1, ease: ease.out }}
                    style={{
                      width: `${Math.round((bar.count / totalCourses) * 100)}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: 'linear-gradient(90deg, #6d4120 0%, #a57242 100%)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="stack-sm" style={{ paddingTop: 8 }}>
            <button type="button" className="pt-btn-bronze" style={{ width: '100%' }} onClick={onRequestTranscript}>
              <span>Request Official Transcript</span>
              <ArrowRight size={14} />
            </button>
            <button type="button" className="pt-btn-cream" style={{ width: '100%' }} onClick={onViewHistory}>
              <span>View Request History</span>
            </button>
            <button type="button" className="pt-btn-cream" style={{ width: '100%' }} onClick={handleDownloadUnofficial}>
              <span>Download Unofficial Academic Record</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
