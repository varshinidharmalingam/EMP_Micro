import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Attendance, Employee, Pagination } from '../types';
import { formatDate, getDeptName, getEmployeeName, getErrorMessage, MONTHS } from '../utils/format';
import { Modal } from '../components/Modal';
import { PaginationBar } from '../components/PaginationBar';
import { StatusText } from '../components/StatusText';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  halfDay: number;
  onLeave: number;
  percentage: number;
}

export function AttendancePage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'Admin' || user?.role === 'Manager';
  const { success, error: showError } = useToast();

  const now = new Date();
  const [rows, setRows] = useState<Attendance[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary>({ total: 0, present: 0, absent: 0, halfDay: 0, onLeave: 0, percentage: 0 });
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 15, total: 0, totalPages: 1 });

  const [mode, setMode] = useState<'all' | 'daily' | 'monthly'>('all');
  const [dateFilter, setDateFilter] = useState(now.toISOString().slice(0, 10));
  const [monthFilter, setMonthFilter] = useState(now.getUTCMonth() + 1);
  const [yearFilter, setYearFilter] = useState(now.getUTCFullYear());
  const [empFilter, setEmpFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Attendance | null>(null);
  const [form, setForm] = useState({
    employee: '',
    attendanceDate: now.toISOString().slice(0, 10),
    checkInTime: '09:00',
    checkOutTime: '18:00',
    status: 'Present' as Attendance['status'],
    remarks: '',
  });
  const [saving, setSaving] = useState(false);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 15 };
      if (empFilter) params.employee = empFilter;
      if (statusFilter) params.status = statusFilter;
      if (mode === 'daily' && dateFilter) params.date = dateFilter;
      if (mode === 'monthly') {
        params.month = monthFilter;
        params.year = yearFilter;
      }

      const res = await api.get<{ data: Attendance[]; summary: AttendanceSummary; pagination: Pagination }>('/attendance', { params });
      setRows(res.data.data);
      setSummary(res.data.summary);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [empFilter, statusFilter, mode, dateFilter, monthFilter, yearFilter, page, showError]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useEffect(() => {
    if (!canEdit) return;
    api.get<{ data: Employee[] }>('/employees', { params: { all: 'true', status: 'Active' } })
      .then((res) => setEmployees(res.data.data))
      .catch(() => {});
  }, [canEdit]);

  const openMark = () => {
    setEditing(null);
    setForm({
      employee: employees[0]?._id ?? '',
      attendanceDate: new Date().toISOString().slice(0, 10),
      checkInTime: '09:00',
      checkOutTime: '18:00',
      status: 'Present',
      remarks: '',
    });
    setModalOpen(true);
  };

  const openEdit = (record: Attendance) => {
    setEditing(record);
    setForm({
      employee: record.employee._id,
      attendanceDate: new Date(record.attendanceDate).toISOString().slice(0, 10),
      checkInTime: record.checkInTime || '09:00',
      checkOutTime: record.checkOutTime || '18:00',
      status: record.status,
      remarks: record.remarks || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const needsTimes = form.status === 'Present' || form.status === 'Half Day';
    if (needsTimes && form.checkInTime && form.checkOutTime && form.checkOutTime <= form.checkInTime) {
      showError('Check-out time must be later than check-in time.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/attendance/${editing._id}`, {
          status: form.status,
          checkInTime: needsTimes ? form.checkInTime : '',
          checkOutTime: needsTimes ? form.checkOutTime : '',
          remarks: form.remarks,
        });
        success('Attendance updated.');
      } else {
        await api.post('/attendance', {
          employee: form.employee,
          attendanceDate: form.attendanceDate,
          status: form.status,
          checkInTime: needsTimes ? form.checkInTime : '',
          checkOutTime: needsTimes ? form.checkOutTime : '',
          remarks: form.remarks,
        });
        success('Attendance marked.');
      }
      setModalOpen(false);
      loadAttendance();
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
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Attendance</h1>
          <p className="text-sm text-ink-muted mt-1">
            Daily check-in tracking, monthly views, and attendance rate summaries.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openMark}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Mark Attendance
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-line rounded-xl px-4 py-3.5">
          <p className="text-xs text-ink-muted">Attendance Rate</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-brand tabular-nums">{summary.percentage}%</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-4 py-3.5">
          <p className="text-xs text-ink-muted">Present</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">{summary.present}</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-4 py-3.5">
          <p className="text-xs text-ink-muted">Half Day</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">{summary.halfDay}</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-4 py-3.5">
          <p className="text-xs text-ink-muted">On Leave</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">{summary.onLeave}</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-4 py-3.5">
          <p className="text-xs text-ink-muted">Absent</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">{summary.absent}</p>
        </div>
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-line flex flex-wrap items-center gap-3">
          <div className="flex items-center p-1 bg-surface-subtle rounded-lg border border-line">
            {(['all', 'daily', 'monthly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setPage(1); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  mode === m ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {mode === 'daily' && (
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => { setDateFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 rounded-lg border border-line text-sm font-mono outline-none focus:border-brand"
            />
          )}

          {mode === 'monthly' && (
            <>
              <select
                value={monthFilter}
                onChange={(e) => { setMonthFilter(Number(e.target.value)); setPage(1); }}
                className="px-3 py-2 rounded-lg border border-line text-sm bg-white outline-none focus:border-brand"
              >
                {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              <input
                type="number"
                value={yearFilter}
                onChange={(e) => { setYearFilter(Number(e.target.value)); setPage(1); }}
                className="w-24 px-3 py-2 rounded-lg border border-line text-sm font-mono outline-none focus:border-brand"
              />
            </>
          )}

          {canEdit && (
            <select
              value={empFilter}
              onChange={(e) => { setEmpFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 rounded-lg border border-line text-sm bg-white outline-none focus:border-brand"
            >
              <option value="">All Employees</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 rounded-lg border border-line text-sm bg-white outline-none focus:border-brand"
          >
            <option value="">All Statuses</option>
            <option value="Present">Present</option>
            <option value="Absent">Absent</option>
            <option value="Half Day">Half Day</option>
            <option value="On Leave">On Leave</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Check-in</th>
                <th className="px-5 py-3">Check-out</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Remarks</th>
                {canEdit && <th className="px-5 py-3 text-right">Edit</th>}
              </tr>
            </thead>
            {loading ? (
              <TableSkeleton rows={6} cols={canEdit ? 7 : 6} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={canEdit ? 7 : 6}>
                    <EmptyState
                      title="No attendance records found"
                      description="Switch to All view or mark today's attendance."
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((rec) => (
                  <tr key={rec._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3 font-mono text-xs text-ink whitespace-nowrap">{formatDate(rec.attendanceDate)}</td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink whitespace-nowrap">{getEmployeeName(rec.employee)}</p>
                      <p className="text-xs text-ink-muted whitespace-nowrap">
                        {rec.employee?.employeeId} · {getDeptName(rec.employee?.department)}
                      </p>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-ink-secondary">{rec.checkInTime || '—'}</td>
                    <td className="px-5 py-3 font-mono text-xs text-ink-secondary">{rec.checkOutTime || '—'}</td>
                    <td className="px-5 py-3"><StatusText status={rec.status} /></td>
                    <td className="px-5 py-3 text-xs text-ink-muted max-w-xs truncate">{rec.remarks || '—'}</td>
                    {canEdit && (
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                          aria-label="Edit attendance"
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
        title={editing ? 'Update Attendance' : 'Mark Attendance'}
        subtitle="Only one attendance record is allowed per employee per day."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Employee *</label>
              <select
                required
                disabled={Boolean(editing)}
                value={form.employee}
                onChange={(e) => setForm({ ...form, employee: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white disabled:bg-canvas outline-none focus:border-brand"
              >
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Date *</label>
              <input
                type="date"
                required
                disabled={Boolean(editing)}
                value={form.attendanceDate}
                onChange={(e) => setForm({ ...form, attendanceDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono disabled:bg-canvas outline-none focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Status *</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as Attendance['status'] })}
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
            >
              <option value="Present">Present</option>
              <option value="Half Day">Half Day</option>
              <option value="Absent">Absent</option>
              <option value="On Leave">On Leave</option>
            </select>
          </div>

          {(form.status === 'Present' || form.status === 'Half Day') && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1.5">Check-in Time</label>
                <input
                  type="time"
                  value={form.checkInTime}
                  onChange={(e) => setForm({ ...form, checkInTime: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1.5">Check-out Time</label>
                <input
                  type="time"
                  value={form.checkOutTime}
                  onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Remarks</label>
            <input
              type="text"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Optional note"
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg">
              {saving ? 'Saving…' : editing ? 'Update Record' : 'Save Attendance'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
