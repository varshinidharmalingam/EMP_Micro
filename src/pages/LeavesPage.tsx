import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Check, X, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Employee, LeaveRecord, Pagination } from '../types';
import { formatDate, getDeptName, getEmployeeName, getErrorMessage } from '../utils/format';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';
import { StatusText } from '../components/StatusText';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

export function LeavesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const isManager = user?.role === 'Manager';
  const canReview = isAdmin || isManager;
  const { success, error: showError } = useToast();

  const [rows, setRows] = useState<LeaveRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    employee: '',
    leaveType: 'Casual' as LeaveRecord['leaveType'],
    fromDate: today,
    toDate: today,
    reason: '',
  });
  const [saving, setSaving] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<{ record: LeaveRecord; action: 'Approved' | 'Rejected' } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<LeaveRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: LeaveRecord[]; pagination: Pagination }>('/leaves', {
        params: { status: statusFilter, leaveType: typeFilter, page, limit: 12 },
      });
      setRows(res.data.data);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, page, showError]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  useEffect(() => {
    if (!isAdmin) return;
    api.get<{ data: Employee[] }>('/employees', { params: { all: 'true', status: 'Active' } })
      .then((res) => setEmployees(res.data.data))
      .catch(() => {});
  }, [isAdmin]);

  const openApply = () => {
    setForm({
      employee: user?.employee?._id || employees[0]?._id || '',
      leaveType: 'Casual',
      fromDate: today,
      toDate: today,
      reason: '',
    });
    setModalOpen(true);
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.toDate < form.fromDate) {
      showError('To Date cannot be earlier than From Date.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/leaves', {
        ...(isAdmin && form.employee ? { employee: form.employee } : {}),
        leaveType: form.leaveType,
        fromDate: form.fromDate,
        toDate: form.toDate,
        reason: form.reason.trim(),
      });
      success('Leave request submitted with Pending status.');
      setModalOpen(false);
      loadLeaves();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      await api.patch(`/leaves/${reviewTarget.record._id}/review`, {
        status: reviewTarget.action,
        reviewNote: reviewNote.trim(),
      });
      success(`Leave request ${reviewTarget.action.toLowerCase()}.`);
      setReviewTarget(null);
      setReviewNote('');
      loadLeaves();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setReviewing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/leaves/${deleteTarget._id}`);
      success('Leave request removed.');
      setDeleteTarget(null);
      loadLeaves();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const canActOnRow = (rec: LeaveRecord) => {
    if (rec.status !== 'Pending') return false;
    if (isAdmin) return true;
    if (isManager && user?.employee?._id) {
      const mgr = rec.employee?.manager;
      const mgrId = typeof mgr === 'object' && mgr ? mgr._id : mgr;
      return mgrId === user.employee._id;
    }
    return false;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Leave Management</h1>
          <p className="text-sm text-ink-muted mt-1">
            {isAdmin
              ? 'View and review all employee leave requests.'
              : isManager
                ? 'Review team leave requests and manage your own applications.'
                : 'Apply for leave and track approval status.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openApply}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Apply for Leave
        </button>
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-wrap items-center gap-3">
          <div className="flex items-center p-1 bg-surface-subtle rounded-lg border border-line">
            {['', 'Pending', 'Approved', 'Rejected'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => { setStatusFilter(st); setPage(1); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {st || 'All Statuses'}
              </button>
            ))}
          </div>
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 rounded-lg border border-line text-sm bg-white outline-none focus:border-brand"
          >
            <option value="">All Leave Types</option>
            <option value="Casual">Casual</option>
            <option value="Sick">Sick</option>
            <option value="Earned">Earned</option>
            <option value="Loss of Pay">Loss of Pay</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">Leave ID</th>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Period</th>
                <th className="px-5 py-3 text-right">Days</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Applied</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>

            {loading ? (
              <TableSkeleton rows={5} cols={8} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      title="No leave requests found"
                      description="Submit a new leave request or clear active filters."
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((rec) => {
                  const canDelete = isAdmin || (rec.status === 'Pending' && rec.employee?._id === user?.employee?._id);
                  return (
                    <tr key={rec._id} className="hover:bg-canvas/50 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-xs font-medium text-brand whitespace-nowrap">{rec.leaveId}</td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-ink whitespace-nowrap">{getEmployeeName(rec.employee)}</p>
                        <p className="text-xs text-ink-muted whitespace-nowrap">{getDeptName(rec.employee?.department)}</p>
                      </td>
                      <td className="px-5 py-3.5 text-ink-secondary whitespace-nowrap">
                        <p>{rec.leaveType}</p>
                        {rec.reason && <p className="text-xs text-ink-muted truncate max-w-[180px]">{rec.reason}</p>}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-ink-secondary whitespace-nowrap">
                        {formatDate(rec.fromDate)} — {formatDate(rec.toDate)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-right tabular-nums text-ink">{rec.totalDays}</td>
                      <td className="px-5 py-3.5"><StatusText status={rec.status} /></td>
                      <td className="px-5 py-3.5 font-mono text-xs text-ink-muted whitespace-nowrap">{formatDate(rec.appliedDate)}</td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canReview && canActOnRow(rec) && (
                            <>
                              <button
                                type="button"
                                onClick={() => { setReviewTarget({ record: rec, action: 'Approved' }); setReviewNote(''); }}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors"
                                title="Approve leave"
                                aria-label="Approve leave"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => { setReviewTarget({ record: rec, action: 'Rejected' }); setReviewNote(''); }}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                                title="Reject leave"
                                aria-label="Reject leave"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              aria-label="Delete leave request"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </div>

        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      {/* Apply Leave Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Apply for Leave"
        subtitle="New applications begin in Pending status until reviewed."
      >
        <form onSubmit={handleApply} className="space-y-4">
          {isAdmin && (
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Employee</label>
              <select
                value={form.employee}
                onChange={(e) => setForm({ ...form, employee: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Leave Type *</label>
            <select
              value={form.leaveType}
              onChange={(e) => setForm({ ...form, leaveType: e.target.value as LeaveRecord['leaveType'] })}
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
            >
              <option value="Casual">Casual</option>
              <option value="Sick">Sick</option>
              <option value="Earned">Earned</option>
              <option value="Loss of Pay">Loss of Pay</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">From Date *</label>
              <input
                type="date"
                required
                value={form.fromDate}
                onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">To Date *</label>
              <input
                type="date"
                required
                min={form.fromDate}
                value={form.toDate}
                onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Reason</label>
            <textarea
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Briefly describe the reason for leave"
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand resize-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg">
              {saving ? 'Submitting…' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget?.action === 'Approved' ? 'Approve Leave Request' : 'Reject Leave Request'}
        subtitle={reviewTarget ? `${getEmployeeName(reviewTarget.record.employee)} · ${reviewTarget.record.leaveType} (${reviewTarget.record.totalDays} days)` : undefined}
        maxWidth="sm"
      >
        <form onSubmit={handleReview} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Review Note (optional)</label>
            <textarea
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Add feedback or handover instructions"
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand resize-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-line">
            <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={reviewing}
              className={`px-4 py-2 text-sm font-medium text-white rounded-lg disabled:opacity-60 ${
                reviewTarget?.action === 'Approved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {reviewing ? 'Updating…' : reviewTarget?.action === 'Approved' ? 'Confirm Approval' : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Leave Request"
        description={`Remove leave record ${deleteTarget?.leaveId}? This action cannot be undone.`}
      />
    </div>
  );
}
