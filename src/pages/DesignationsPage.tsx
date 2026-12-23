import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, ArrowUpDown } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Designation, Pagination } from '../types';
import { formatCurrency, getErrorMessage } from '../utils/format';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

export function DesignationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const { success, error: showError } = useToast();

  const [rows, setRows] = useState<Designation[]>([]);
  const [grades, setGrades] = useState<string[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [sortBy, setSortBy] = useState<'designationId' | 'title' | 'minBasicPay' | 'maxBasicPay'>('designationId');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Designation | null>(null);
  const [form, setForm] = useState({
    designationId: '',
    title: '',
    grade: '',
    minBasicPay: '',
    maxBasicPay: '',
  });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Designation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDesignations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: Designation[]; grades: string[]; pagination: Pagination }>('/designations', {
        params: { search, grade: gradeFilter, sortBy, sortOrder, page, limit: 10 },
      });
      setRows(res.data.data);
      setGrades(res.data.grades || []);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, gradeFilter, sortBy, sortOrder, page, showError]);

  useEffect(() => {
    const timer = window.setTimeout(loadDesignations, 200);
    return () => window.clearTimeout(timer);
  }, [loadDesignations]);

  const toggleSort = (field: typeof sortBy) => {
    if (sortBy === field) setSortOrder((p) => (p === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ designationId: '', title: '', grade: 'G3', minBasicPay: '', maxBasicPay: '' });
    setModalOpen(true);
  };

  const openEdit = (d: Designation) => {
    setEditing(d);
    setForm({
      designationId: d.designationId,
      title: d.title,
      grade: d.grade,
      minBasicPay: String(d.minBasicPay),
      maxBasicPay: String(d.maxBasicPay),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const minPay = Number(form.minBasicPay);
    const maxPay = Number(form.maxBasicPay);
    if (!form.title.trim() || !form.grade.trim()) {
      showError('Title and grade are required.');
      return;
    }
    if (!Number.isFinite(minPay) || !Number.isFinite(maxPay) || minPay < 0 || maxPay < 0) {
      showError('Pay values must be valid non-negative numbers.');
      return;
    }
    if (minPay > maxPay) {
      showError('Minimum basic pay cannot exceed maximum basic pay.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(form.designationId.trim() ? { designationId: form.designationId.trim() } : {}),
        title: form.title.trim(),
        grade: form.grade.trim().toUpperCase(),
        minBasicPay: minPay,
        maxBasicPay: maxPay,
      };
      if (editing) {
        await api.put(`/designations/${editing._id}`, payload);
        success(`Designation "${payload.title}" updated.`);
      } else {
        await api.post('/designations', payload);
        success(`Designation "${payload.title}" created.`);
      }
      setModalOpen(false);
      loadDesignations();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/designations/${deleteTarget._id}`);
      success(`Designation "${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
      loadDesignations();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Designations</h1>
          <p className="text-sm text-ink-muted mt-1">
            Define job titles, compensation grades, and basic pay guardrails.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Designation
          </button>
        )}
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, ID, or grade…"
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-line text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
            />
          </div>
          <select
            value={gradeFilter}
            onChange={(e) => {
              setGradeFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by grade"
            className="px-3.5 py-2 rounded-lg border border-line text-sm text-ink bg-white focus:border-brand outline-none"
          >
            <option value="">All Grades</option>
            {grades.map((g) => (
              <option key={g} value={g}>Grade {g}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">
                  <button type="button" onClick={() => toggleSort('designationId')} className="inline-flex items-center gap-1 hover:text-ink">
                    ID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3">
                  <button type="button" onClick={() => toggleSort('title')} className="inline-flex items-center gap-1 hover:text-ink">
                    Designation Title <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3">Grade</th>
                <th className="px-5 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('minBasicPay')} className="inline-flex items-center gap-1 hover:text-ink ml-auto">
                    Min Basic Pay <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('maxBasicPay')} className="inline-flex items-center gap-1 hover:text-ink ml-auto">
                    Max Basic Pay <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3 text-right">Employees</th>
                {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>

            {loading ? (
              <TableSkeleton rows={5} cols={isAdmin ? 7 : 6} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={isAdmin ? 7 : 6}>
                    <EmptyState
                      title="No designations found"
                      description="Adjust your search or grade filter, or add a new designation."
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((desig) => (
                  <tr key={desig._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-brand whitespace-nowrap">{desig.designationId}</td>
                    <td className="px-5 py-3.5 font-medium text-ink whitespace-nowrap">{desig.title}</td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-ink-secondary">{desig.grade}</td>
                    <td className="px-5 py-3.5 font-mono text-right tabular-nums text-ink">{formatCurrency(desig.minBasicPay)}</td>
                    <td className="px-5 py-3.5 font-mono text-right tabular-nums text-ink">{formatCurrency(desig.maxBasicPay)}</td>
                    <td className="px-5 py-3.5 font-mono text-right tabular-nums text-ink-secondary">{desig.employeeCount ?? 0}</td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(desig)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                            aria-label={`Edit ${desig.title}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(desig)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            aria-label={`Delete ${desig.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>

        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Designation' : 'Add Designation'}
        subtitle="Salaries assigned to employees must fall within this basic pay range."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Designation ID</label>
              <input
                type="text"
                value={form.designationId}
                onChange={(e) => setForm({ ...form, designationId: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm font-mono focus:border-brand outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Grade *</label>
              <input
                type="text"
                required
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
                placeholder="e.g. G3"
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm font-mono uppercase focus:border-brand outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Designation Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Staff Software Engineer"
              className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm focus:border-brand outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Minimum Basic Pay (₹) *</label>
              <input
                type="number"
                required
                min={0}
                value={form.minBasicPay}
                onChange={(e) => setForm({ ...form, minBasicPay: e.target.value })}
                placeholder="35000"
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm font-mono tabular-nums focus:border-brand outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Maximum Basic Pay (₹) *</label>
              <input
                type="number"
                required
                min={0}
                value={form.maxBasicPay}
                onChange={(e) => setForm({ ...form, maxBasicPay: e.target.value })}
                placeholder="85000"
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm font-mono tabular-nums focus:border-brand outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg">
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Designation'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Designation"
        description={`Delete "${deleteTarget?.title}"? Designations currently assigned to employees cannot be removed.`}
      />
    </div>
  );
}
