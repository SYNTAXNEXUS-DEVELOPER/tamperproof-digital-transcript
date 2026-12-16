import React, { useEffect, useState } from 'react';
import { Eye, FileBadge, FileCheck, RefreshCw, Search, ShieldOff, Users } from 'lucide-react';
import { academicsService, studentService, transcriptService } from '../../api/services';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Alert, Button, Card, DataTable, InputField, Modal, StatCard, StatusPill } from '../../components/ui';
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
  { id: 'overview', label: 'Registry Dashboard', icon: <FileBadge size={17} /> },
  { id: 'requests', label: 'Transcript Requests', icon: <FileCheck size={17} /> },
  { id: 'students', label: 'Student Search', icon: <Users size={17} /> },
];

export const RegistryDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<TranscriptRequest | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      transcriptService.listRequests(),
      studentService.listStudents(),
      academicsService.listResults(),
    ])
      .then(([reqs, stus, res]) => {
        setRequests(reqs);
        setStudents(stus);
        setResults(res);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load registry data.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const list = await studentService.listStudents(searchQuery);
      setStudents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Student search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (
    id: string,
    fn: (targetId: string) => Promise<TranscriptRequest>,
    label: string
  ) => {
    setBusyId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await fn(id);
      setRequests((prev) => {
        const exists = prev.some((r) => r.id === updated.id);
        return exists ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated, ...prev];
      });
      setSuccessMsg(`${updated.reference_code}: ${label} completed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} failed.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    setBusyId(revokeTarget.id);
    setError(null);
    try {
      const updated = await transcriptService.revoke(revokeTarget.id, revokeReason);
      setRequests((prev) => prev.map((r) => (r.id === revokeTarget.id ? updated : r)));
      setSuccessMsg(`Transcript ${updated.reference_code} has been revoked.`);
      setRevokeTarget(null);
      setRevokeReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revocation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = requests.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION'].includes(r.status)
  ).length;
  const approvedCount = requests.filter((r) => r.status === 'APPROVED').length;
  const issuedCount = requests.filter((r) => r.status === 'ISSUED').length;
  const revokedCount = requests.filter((r) => r.status === 'REVOKED').length;

  const requestColumns: Column<TranscriptRequest>[] = [
    { key: 'ref', header: 'Reference', render: (r) => <span className="mono">{r.reference_code}</span> },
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
    { key: 'ver', header: 'Ver.', render: (r) => <span className="tabular-nums">v{r.version}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusPill tone={getTranscriptStatusTone(r.status)}>
          {formatTranscriptStatus(r.status)}
        </StatusPill>
      ),
    },
    { key: 'updated', header: 'Updated', render: (r) => formatDate(r.updated_at) },
    {
      key: 'actions',
      header: 'Registry Actions',
      render: (r) => (
        <div className="row-center" style={{ gap: 6 }}>
          <Button size="sm" variant="outline" onClick={() => setPreviewItem(r)}>
            <Eye size={14} /> Preview
          </Button>
          {r.status === 'APPROVED' && (
            <Button
              size="sm"
              variant="secondary"
              loading={busyId === r.id}
              onClick={() => handleAction(r.id, transcriptService.generate, 'Draft PDF generated')}
            >
              Prepare PDF
            </Button>
          )}
          {(r.status === 'GENERATED' || r.status === 'APPROVED') && (
            <Button
              size="sm"
              variant="teal"
              loading={busyId === r.id}
              onClick={() => handleAction(r.id, transcriptService.signAndIssue, 'Signed & issued')}
            >
              Issue Digital Transcript
            </Button>
          )}
          {r.status === 'ISSUED' && (
            <Button size="sm" variant="danger" onClick={() => setRevokeTarget(r)}>
              <ShieldOff size={14} /> Revoke
            </Button>
          )}
          {r.status === 'REVOKED' && (
            <Button
              size="sm"
              variant="outline"
              loading={busyId === r.id}
              onClick={() => handleAction(r.id, transcriptService.replace, 'Replacement version created')}
            >
              <RefreshCw size={14} /> Replace
            </Button>
          )}
        </div>
      ),
    },
  ];

  const studentColumns: Column<StudentProfile>[] = [
    { key: 'matric', header: 'Matriculation No.', render: (s) => <span className="mono">{s.matric_number}</span> },
    { key: 'name', header: 'Full Name', render: (s) => <strong>{s.full_name}</strong> },
    { key: 'dept', header: 'Department', render: (s) => s.department },
    { key: 'prog', header: 'Programme', render: (s) => s.programme },
    { key: 'cgpa', header: 'CGPA', align: 'right', render: (s) => <strong className="tabular-nums">{formatGpa(s.cgpa, s.gpa_scale)}</strong> },
  ];

  return (
    <DashboardLayout
      title="Registry Dashboard"
      subtitle="Transcript preparation, PAdES signing initiation, issuance, and revocation"
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onNavChange={setActiveNav}
    >
      <div className="stack-lg">
        {error && <Alert tone="error">{error}</Alert>}
        {successMsg && <Alert tone="success">{successMsg}</Alert>}

        <div className="grid-12">
          <div className="col-span-3"><StatCard label="Pending Requests" value={pendingCount} /></div>
          <div className="col-span-3"><StatCard label="Approved" value={approvedCount} /></div>
          <div className="col-span-3"><StatCard label="Issued" value={issuedCount} /></div>
          <div className="col-span-3"><StatCard label="Revoked" value={revokedCount} /></div>
        </div>

        {activeNav === 'overview' && (
          <Card
            title="Recent Transcript Activity"
            action={
              <Button size="sm" variant="outline" onClick={() => setActiveNav('requests')}>
                Manage All Requests
              </Button>
            }
          >
            <DataTable
              columns={requestColumns}
              data={requests.slice(0, 6)}
              keyExtractor={(r) => r.id}
              loading={loading}
            />
          </Card>
        )}

        {activeNav === 'requests' && (
          <Card title="Transcript Request Management & Issuance">
            <DataTable
              columns={requestColumns}
              data={requests}
              keyExtractor={(r) => r.id}
              loading={loading}
            />
          </Card>
        )}

        {activeNav === 'students' && (
          <Card title="Student Academic Record Search">
            <div className="stack-md">
              <form onSubmit={handleSearch} className="row-center">
                <div style={{ flex: 1, minWidth: 240 }}>
                  <InputField
                    label="Search by Name or Matriculation Number"
                    placeholder="e.g. CSC/2022/0418 or Tunde Balogun"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div style={{ alignSelf: 'flex-end' }}>
                  <Button type="submit" variant="primary">
                    <Search size={15} /> Search
                  </Button>
                </div>
              </form>
              <DataTable
                columns={studentColumns}
                data={students}
                keyExtractor={(s) => s.id}
                loading={loading}
              />
            </div>
          </Card>
        )}
      </div>

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />

      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={`Revoke Transcript — ${revokeTarget?.reference_code}`}
      >
        <form onSubmit={handleRevokeConfirm} className="stack-md">
          <Alert tone="warning">
            Revoking an official transcript permanently invalidates it on the public verification portal.
          </Alert>
          <InputField
            label="Official Revocation Reason"
            required
            placeholder="e.g. Superseded by corrected course unit entry..."
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busyId === revokeTarget?.id}>
              Confirm Revocation
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};
