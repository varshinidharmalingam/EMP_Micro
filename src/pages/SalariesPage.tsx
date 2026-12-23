import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Designation, Employee, Pagination, Salary } from '../types';
import { formatCurrency, formatDate, getDeptName, getDesigTitle, getEmployeeName, getErrorMessage, toInputDate } from '../utils/format';
import { Modal } from '../components/Modal';
import { PaginationBar } from '../components/PaginationBar';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

export function SalariesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const { success, error: showError } = useToast();

  const [rows, setRows] = useState<Salary[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [empFilter, setEmpFilter] = useState('');
  const [currentOnly, setCurrentOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Salary | null>(null);
  const [form, setForm] = useState({
    employee: '',
    basicPay: '',
    hra: '',
    specialAllowance: '',
    effectiveFrom: new Date().toISOString().slice(0, 10),
    revisionNote: '',
  });
  const [saving, setSaving] = useState(false);

  const loadSalaries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: Salary[]; pagination: Pagination }>('/salaries', {
        params: { employee: empFilter, currentOnly: currentOnly ? 'true' : undefined, page, limit: 12 },
      });
      setRows(res.data.data);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [empFilter, currentOnly, page, showError]);

  useEffect(() => {
    loadSalaries();
  }, [loadSalaries]);

  useEffect(() => {
    if (!isAdmin) return;
    api.get<{ data: Employee[] }>('/employees', { params: { all: 'true' } })
      .then((res) => setEmployees(res.data.data))
      .catch(() => {});
  }, [isAdmin]);

  const selectedEmp = employees.find((e) => e._id === form.employee) || editing?.employee;
  const selectedDesig = selectedEmp && typeof selectedEmp.designation === 'object' ? (selectedEmp.designation as Designation) : null;

  const computedTotal =
    (Number(form.basicPay) || 0) + (Number(form.hra) || 0) + (Number(form.specialAllowance) || 0);

  const openCreate = () => {
    setEditing(null);
    setForm({
      employee: employees[0]?._id ?? '',
      basicPay: '',
      hra: '',
      specialAllowance: '',
      effectiveFrom: new Date().toISOString().slice(0, 10),
      revisionNote: 'Annual Salary Revision',
    });
    setModalOpen(true);
  };

  const openEdit = (sal: Salary) => {
    setEditing(sal);
    setForm({
      employee: sal.employee._id,
      basicPay: String(sal.basicPay),
      hra: String(sal.hra),
      specialAllowance: String(sal.specialAllowance),
      effectiveFrom: toInputDate(sal.effectiveFrom),
      revisionNote: sal.revisionNote || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const basicPay = Number(form.basicPay);
    const hra = Number(form.hra);
    const specialAllowance = Number(form.specialAllowance);

    if (basicPay <= 0) {
      showError('Basic pay must be positive.');
      return;
    }
    if (selectedDesig && (basicPay < selectedDesig.minBasicPay || basicPay > selectedDesig.maxBasicPay)) {
      showError(
        `Basic pay must fall within ${selectedDesig.title} range (${formatCurrency(selectedDesig.minBasicPay)} – ${formatCurrency(selectedDesig.maxBasicPay)}).`
      );
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/salaries/${editing._id}`, { basicPay, hra, specialAllowance, effectiveFrom: form.effectiveFrom, revisionNote: form.revisionNote });
        success('Salary record updated.');
      } else {
        await api.post('/salaries', { employee: form.employee, basicPay, hra, specialAllowance, effectiveFrom: form.effectiveFrom, revisionNote: form.revisionNote });
        success('New salary revision recorded.');
      }
      setModalOpen(false);
      loadSalaries();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Salary Management</h1>
          <p className="text-sm text-ink-muted mt-1">
            Compensation structures, designation band validation, and revision history.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Salary Revision
          </button>
        )}
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        {isAdmin && (
          <div className="p-4 border-b border-line flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <select
              value={empFilter}
              onChange={(e) => { setEmpFilter(e.target.value); setPage(1); }}
              aria-label="Filter by employee"
              className="px-3.5 py-2 rounded-lg border border-line text-sm bg-white max-w-xs outline-none focus:border-brand"
            >
              <option value="">All Employees</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.firstName} {emp.lastName} ({emp.employeeId})
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-sm text-ink-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={currentOnly}
                onChange={(e) => { setCurrentOnly(e.target.checked); setPage(1); }}
                className="rounded border-line-strong text-brand focus:ring-brand"
              />
              Show current active salaries only
            </label>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">Salary ID</th>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3 text-right">Basic Pay</th>
                <th className="px-5 py-3 text-right">HRA</th>
                <th className="px-5 py-3 text-right">Special Allowance</th>
                <th className="px-5 py-3 text-right">Total Salary</th>
                <th className="px-5 py-3">Effective From</th>
                <th className="px-5 py-3">Revision</th>
                {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>

            {loading ? (
              <TableSkeleton rows={6} cols={isAdmin ? 9 : 8} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={isAdmin ? 9 : 8}>
                    <EmptyState
                      title="No salary records found"
                      description="Add a salary structure to enable automated monthly payroll calculation."
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((sal) => (
                  <tr key={sal._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs text-brand font-medium whitespace-nowrap">{sal.salaryId}</td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-ink whitespace-nowrap">{getEmployeeName(sal.employee)}</p>
                      <p className="text-xs text-ink-muted whitespace-nowrap">
                        {getDeptName(sal.employee?.department)} · {getDesigTitle(sal.employee?.designation)}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink">{formatCurrency(sal.basicPay)}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink-secondary">{formatCurrency(sal.hra)}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink-secondary">{formatCurrency(sal.specialAllowance)}</td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-ink tabular-nums">{formatCurrency(sal.totalSalary)}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-ink-muted whitespace-nowrap">{formatDate(sal.effectiveFrom)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${sal.isCurrent ? 'text-emerald-700' : 'text-ink-muted'}`}>
                        {sal.isCurrent ? 'Current' : 'Historical'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(sal)}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                          aria-label={`Edit ${sal.salaryId}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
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
        title={editing ? 'Update Salary Record' : 'Add Salary Revision'}
        subtitle="Adding a new revision marks the employee's previous salary as historical."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Employee *</label>
            <select
              required
              disabled={Boolean(editing)}
              value={form.employee}
              onChange={(e) => setForm({ ...form, employee: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border border-line-strong text-sm bg-white disabled:bg-canvas outline-none focus:border-brand"
            >
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.firstName} {e.lastName} ({e.employeeId})
                </option>
              ))}
            </select>
            {selectedDesig && (
              <p className="text-xs text-ink-muted mt-1.5">
                {selectedDesig.title} basic pay band:{' '}
                <span className="font-mono font-medium text-ink">
                  {formatCurrency(selectedDesig.minBasicPay)} – {formatCurrency(selectedDesig.maxBasicPay)}
                </span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Basic Pay (₹) *</label>
              <input
                type="number"
                required
                min={1}
                value={form.basicPay}
                onChange={(e) => setForm({ ...form, basicPay: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono tabular-nums outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">HRA (₹) *</label>
              <input
                type="number"
                required
                min={0}
                value={form.hra}
                onChange={(e) => setForm({ ...form, hra: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono tabular-nums outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Special Allowance (₹) *</label>
              <input
                type="number"
                required
                min={0}
                value={form.specialAllowance}
                onChange={(e) => setForm({ ...form, specialAllowance: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono tabular-nums outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="rounded-lg bg-surface-subtle border border-line px-4 py-3 flex items-center justify-between text-sm">
            <span className="text-ink-secondary font-medium">Total Fixed Monthly Salary</span>
            <span className="font-mono font-semibold text-lg text-brand tabular-nums">
              {formatCurrency(computedTotal)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Effective From *</label>
              <input
                type="date"
                required
                value={form.effectiveFrom}
                onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Revision Note</label>
              <input
                type="text"
                value={form.revisionNote}
                onChange={(e) => setForm({ ...form, revisionNote: e.target.value })}
                placeholder="e.g. FY26 Promotion"
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg">
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Save Revision'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
