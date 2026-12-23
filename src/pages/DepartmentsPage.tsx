import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, ArrowUpDown } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Department, Pagination } from '../types';
import { formatDate, getErrorMessage } from '../utils/format';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

export function DepartmentsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const { success, error: showError } = useToast();

  const [rows, setRows] = useState<Department[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'departmentId' | 'name' | 'employeeCount'>('departmentId');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState({ departmentId: '', name: '', location: '', description: '' });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: Department[]; pagination: Pagination }>('/departments', {
        params: { search, sortBy, sortOrder, page, limit: 10 },
      });
      setRows(res.data.data);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, sortBy, sortOrder, page, showError]);

  useEffect(() => {
    const timer = window.setTimeout(loadDepartments, 200);
    return () => window.clearTimeout(timer);
  }, [loadDepartments]);

  const toggleSort = (field: 'departmentId' | 'name' | 'employeeCount') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ departmentId: '', name: '', location: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditing(dept);
    setForm({
      departmentId: dept.departmentId,
      name: dept.name,
      location: dept.location,
      description: dept.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.location.trim()) {
      showError('Department name and location are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...(form.departmentId.trim() ? { departmentId: form.departmentId.trim() } : {}),
        name: form.name.trim(),
        location: form.location.trim(),
        description: form.description.trim(),
      };
      if (editing) {
        await api.put(`/departments/${editing._id}`, payload);
        success(`Department "${payload.name}" updated.`);
      } else {
        await api.post('/departments', payload);
        success(`Department "${payload.name}" created.`);
      }
      setModalOpen(false);
      loadDepartments();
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
      await api.delete(`/departments/${deleteTarget._id}`);
      success(`Department "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadDepartments();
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
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Departments</h1>
          <p className="text-sm text-ink-muted mt-1">
            Organize company units, office locations, and assigned headcount.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Department
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-line rounded-xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by ID, name, or location…"
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-line text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
            />
          </div>
          <p className="text-xs font-mono tabular-nums text-ink-muted">
            {pagination.total} total department{pagination.total === 1 ? '' : 's'}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">
                  <button type="button" onClick={() => toggleSort('departmentId')} className="inline-flex items-center gap-1 hover:text-ink">
                    Department ID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3">
                  <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-ink">
                    Department Name <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3">Location</th>
                <th className="px-5 py-3 text-right">
                  <button type="button" onClick={() => toggleSort('employeeCount')} className="inline-flex items-center gap-1 hover:text-ink ml-auto">
                    Employees <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3">Created Date</th>
                {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>

            {loading ? (
              <TableSkeleton rows={5} cols={isAdmin ? 6 : 5} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={isAdmin ? 6 : 5}>
                    <EmptyState
                      title="No departments found"
                      description={search ? 'Try clearing your search filter.' : 'Create your first department to start assigning employees.'}
                      action={
                        isAdmin && !search ? (
                          <button type="button" onClick={openCreate} className="px-4 py-2 rounded-lg bg-brand text-white text-sm font-medium">
                            Add Department
                          </button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((dept) => (
                  <tr key={dept._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-brand whitespace-nowrap">{dept.departmentId}</td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-ink">{dept.name}</p>
                      {dept.description && <p className="text-xs text-ink-muted line-clamp-1 max-w-xs">{dept.description}</p>}
                    </td>
                    <td className="px-5 py-3.5 text-ink-secondary whitespace-nowrap">{dept.location}</td>
                    <td className="px-5 py-3.5 font-mono text-right tabular-nums text-ink font-medium">{dept.employeeCount ?? 0}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-ink-muted whitespace-nowrap">{formatDate(dept.createdDate)}</td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(dept)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                            aria-label={`Edit ${dept.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(dept)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            aria-label={`Delete ${dept.name}`}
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

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Department' : 'Add Department'}
        subtitle="Department names must be unique across the organization."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Department ID</label>
              <input
                type="text"
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm font-mono focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Department Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Data Science"
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Location *</label>
            <input
              type="text"
              required
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Bengaluru · Tower B"
              className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Brief overview of department responsibilities"
              className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none resize-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Department"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? Departments with assigned employees cannot be deleted until those employees are reassigned.`}
      />
    </div>
  );
}
