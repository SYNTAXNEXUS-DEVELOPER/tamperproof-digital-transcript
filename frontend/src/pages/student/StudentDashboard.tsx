import React, { useEffect, useState } from 'react';
import { Award, Download, Eye, FileText, GraduationCap, PlusCircle, User as UserIcon } from 'lucide-react';
import { academicsService, studentService, transcriptService } from '../../api/services';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Alert, Button, Card, DataTable, InputField, StatCard, StatusPill } from '../../components/ui';
import type { Column } from '../../components/ui';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { NavItem } from '../../layouts/DashboardLayout';
import type { StudentProfile, StudentResult, TranscriptRequest } from '../../types';
import {
  formatDate,
  formatGpa,
  formatTranscriptStatus,
  getTranscriptStatusTone,
} from '../../utils/format';

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Academic Summary', icon: <GraduationCap size={17} /> },
  { id: 'request', label: 'Request Transcript', icon: <PlusCircle size={17} /> },
  { id: 'history', label: 'Requests & History', icon: <FileText size={17} /> },
];

export const StudentDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);

  // Request Form State
  const [recipientName, setRecipientName] = useState('');
  const [recipientOrg, setRecipientOrg] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [purpose, setPurpose] = useState('Postgraduate Admission');
  const [deliveryMode, setDeliveryMode] = useState<'DIGITAL' | 'OFFICIAL_PORTAL'>('DIGITAL');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const prof = await studentService.getMyProfile();
      const [resList, reqList] = await Promise.all([
        academicsService.listResults(prof.id),
        transcriptService.listRequests(),
      ]);
      setProfile(prof);
      setResults(resList);
      setRequests(reqList.filter((r) => r.student_id === prof.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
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
      setSuccessMsg(`Transcript request ${created.reference_code} submitted for review.`);
      setActiveNav('history');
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
      a.download = `${item.reference_code}-v${item.version}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download PDF.');
    }
  };

  const resultColumns: Column<StudentResult>[] = [
    { key: 'session', header: 'Session / Sem', render: (r) => `${r.session_name} (${r.semester})` },
    { key: 'code', header: 'Course Code', render: (r) => <span className="mono">{r.course_code}</span> },
    { key: 'title', header: 'Course Title', render: (r) => r.course_title },
    { key: 'units', header: 'Units', align: 'right', render: (r) => <span className="tabular-nums">{r.credit_unit}</span> },
    { key: 'grade', header: 'Grade', align: 'right', render: (r) => <strong>{r.grade}</strong> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusPill tone={r.approved ? 'success' : 'warning'}>
          {r.approved ? 'Approved' : 'Pending Verification'}
        </StatusPill>
      ),
    },
  ];

  const requestColumns: Column<TranscriptRequest>[] = [
    { key: 'ref', header: 'Reference', render: (r) => <span className="mono">{r.reference_code}</span> },
    {
      key: 'recipient',
      header: 'Recipient',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.recipient_organization}</div>
          <div className="body-sm">{r.recipient_email}</div>
        </div>
      ),
    },
    { key: 'version', header: 'Ver.', render: (r) => <span className="tabular-nums">v{r.version}</span> },
    { key: 'submitted', header: 'Submitted', render: (r) => formatDate(r.submitted_at) },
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
            <Button size="sm" variant="secondary" onClick={() => handleDownload(r)}>
              <Download size={14} /> Download
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout
      title="Student Portal"
      subtitle={profile ? `${profile.full_name} • ${profile.matric_number}` : 'Academic records and transcript requests'}
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onNavChange={setActiveNav}
    >
      <div className="stack-lg">
        {error && <Alert tone="error">{error}</Alert>}
        {successMsg && <Alert tone="success">{successMsg}</Alert>}

        {activeNav === 'overview' && (
          <>
            <div className="grid-12">
              <div className="col-span-3">
                <StatCard
                  label="Current CGPA"
                  value={formatGpa(profile?.cgpa, profile?.gpa_scale)}
                  hint={profile?.standing}
                  icon={<Award size={18} />}
                />
              </div>
              <div className="col-span-3">
                <StatCard
                  label="Current Session GPA"
                  value={formatGpa(profile?.gpa, profile?.gpa_scale)}
                  icon={<GraduationCap size={18} />}
                />
              </div>
              <div className="col-span-3">
                <StatCard
                  label="Total Credits Earned"
                  value={profile?.total_credits ?? '—'}
                  icon={<FileText size={18} />}
                />
              </div>
              <div className="col-span-3">
                <StatCard
                  label="Transcript Requests"
                  value={requests.length}
                  icon={<UserIcon size={18} />}
                />
              </div>
            </div>

            {profile && (
              <Card title="Student Academic Profile">
                <div className="grid-12" style={{ gap: 'var(--space-4)' }}>
                  <div className="col-span-4">
                    <div className="body-sm">Matriculation Number</div>
                    <div className="mono" style={{ marginTop: 2 }}>{profile.matric_number}</div>
                  </div>
                  <div className="col-span-4">
                    <div className="body-sm">Faculty / Department</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{profile.faculty} — {profile.department}</div>
                  </div>
                  <div className="col-span-4">
                    <div className="body-sm">Programme</div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{profile.programme}</div>
                  </div>
                </div>
              </Card>
            )}

            <Card title="Academic Results Summary" subtitle="Only approved course results are included in official transcripts.">
              <DataTable
                columns={resultColumns}
                data={results}
                keyExtractor={(r) => r.id}
                loading={loading}
              />
            </Card>
          </>
        )}

        {activeNav === 'request' && (
          <Card
            title="Request Official Transcript"
            subtitle="Provide recipient details for your official digitally signed transcript."
          >
            <form onSubmit={handleRequestSubmit} className="stack-md" style={{ maxWidth: 620 }}>
              <InputField
                label="Recipient Name / Office"
                required
                placeholder="e.g. Graduate Admissions Office"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
              />
              <InputField
                label="Recipient Institution / Organization"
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
              <div className="grid-12" style={{ gap: 'var(--space-4)' }}>
                <div className="col-span-6 vt-field">
                  <label className="vt-label" htmlFor="purpose">Purpose</label>
                  <select
                    id="purpose"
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
                  <label className="vt-label" htmlFor="delivery">Delivery Mode</label>
                  <select
                    id="delivery"
                    className="vt-select"
                    value={deliveryMode}
                    onChange={(e) => setDeliveryMode(e.target.value as 'DIGITAL' | 'OFFICIAL_PORTAL')}
                  >
                    <option value="DIGITAL">Signed Digital PDF</option>
                    <option value="OFFICIAL_PORTAL">Official Portal Dispatch</option>
                  </select>
                </div>
              </div>
              <div>
                <Button type="submit" variant="primary" loading={submitting}>
                  Request Official Transcript
                </Button>
              </div>
            </form>
          </Card>
        )}

        {activeNav === 'history' && (
          <Card
            title="Transcript Requests & Issued History"
            action={
              <Button size="sm" variant="secondary" onClick={() => setActiveNav('request')}>
                <PlusCircle size={14} /> New Request
              </Button>
            }
          >
            <DataTable
              columns={requestColumns}
              data={requests}
              keyExtractor={(r) => r.id}
              loading={loading}
              emptyMessage="You have not submitted any transcript requests yet."
            />
          </Card>
        )}
      </div>

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />
    </DashboardLayout>
  );
};
