import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, History, ShieldCheck, XCircle } from 'lucide-react';
import { academicsService, transcriptService } from '../../api/services';
import { TranscriptPreviewModal } from '../../components/TranscriptPreviewModal';
import { Alert, Button, Card, DataTable, InputField, Modal, StatCard, StatusPill } from '../../components/ui';
import type { Column } from '../../components/ui';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { NavItem } from '../../layouts/DashboardLayout';
import type { StudentResult, TranscriptRequest } from '../../types';
import {
  formatDate,
  formatGpa,
  formatTranscriptStatus,
  getTranscriptStatusTone,
} from '../../utils/format';

const NAV_ITEMS: NavItem[] = [
  { id: 'pending', label: 'Pending Approvals', icon: <ShieldCheck size={17} /> },
  { id: 'history', label: 'Approval History', icon: <History size={17} /> },
];

export const HodDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('pending');
  const [requests, setRequests] = useState<TranscriptRequest[]>([]);
  const [results, setResults] = useState<StudentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<TranscriptRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TranscriptRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([transcriptService.listRequests(), academicsService.listResults()])
      .then(([reqs, res]) => {
        setRequests(reqs);
        setResults(res);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load approvals.'))
      .finally(() => setLoading(false));
  }, []);

  const handleApprove = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const updated = await transcriptService.approve(id);
      setRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    setError(null);
    try {
      const updated = await transcriptService.reject(rejectTarget.id, rejectReason);
      setRequests((prev) => prev.map((r) => (r.id === rejectTarget.id ? updated : r)));
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingList = requests.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION'].includes(r.status)
  );
  const historyList = requests.filter((r) =>
    ['APPROVED', 'GENERATED', 'DIGITALLY_SIGNED', 'ISSUED', 'REJECTED', 'REVOKED'].includes(r.status)
  );

  const columns: Column<TranscriptRequest>[] = [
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
    { key: 'cgpa', header: 'CGPA', align: 'right', render: (r) => <span className="tabular-nums">{formatGpa(r.cgpa, r.gpa_scale)}</span> },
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
          {['SUBMITTED', 'UNDER_REVIEW', 'ACADEMIC_VERIFICATION'].includes(r.status) && (
            <>
              <Button
                size="sm"
                variant="teal"
                loading={busyId === r.id}
                onClick={() => handleApprove(r.id)}
              >
                <CheckCircle2 size={14} /> Approve
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setRejectTarget(r)}
              >
                <XCircle size={14} /> Reject
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout
      title="HOD / Authorised Approver"
      subtitle="Review academic records and authorise official transcript issuance"
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onNavChange={setActiveNav}
    >
      <div className="stack-lg">
        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid-12">
          <div className="col-span-4">
            <StatCard label="Pending Approvals" value={pendingList.length} />
          </div>
          <div className="col-span-4">
            <StatCard label="Approved / Issued" value={historyList.filter((r) => r.status !== 'REJECTED').length} />
          </div>
          <div className="col-span-4">
            <StatCard label="Rejected for Correction" value={historyList.filter((r) => r.status === 'REJECTED').length} />
          </div>
        </div>

        <Card title={activeNav === 'pending' ? 'Pending Transcript Approvals' : 'Approval History'}>
          <DataTable
            columns={columns}
            data={activeNav === 'pending' ? pendingList : historyList}
            keyExtractor={(r) => r.id}
            loading={loading}
            emptyMessage="No transcript records in this queue."
          />
        </Card>
      </div>

      <TranscriptPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        transcript={previewItem}
        results={results}
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Transcript — ${rejectTarget?.reference_code}`}
      >
        <form onSubmit={handleRejectConfirm} className="stack-md">
          <InputField
            label="Reason for Rejection"
            required
            placeholder="Specify the academic discrepancy or missing approval..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="row-between">
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busyId === rejectTarget?.id}>
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};
