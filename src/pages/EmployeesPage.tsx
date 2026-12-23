import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Eye, X } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Department, Designation, Employee, Pagination, PhoneNumber } from '../types';
import { formatDate, getDeptName, getDesigTitle, getEmployeeName, getErrorMessage, toInputDate } from '../utils/format';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';
import { Avatar } from '../components/Avatar';
import { StatusText } from '../components/StatusText';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

interface EmployeeFormState {
  employeeId: string;
  firstName: string;
  lastName: string;
  gender: 'Male' | 'Female' | 'Other';
  email: string;
  dateOfBirth: string;
  dateOfJoining: string;
  status: 'Active' | 'Inactive';
  department: string;
  designation: string;
  manager: string;
  address: string;
  phoneNumbers: PhoneNumber[];
}

const initialForm: EmployeeFormState = {
  employeeId: '',
  firstName: '',
  lastName: '',
  gender: 'Female',
  email: '',
  dateOfBirth: '1995-01-15',
  dateOfJoining: new Date().toISOString().slice(0, 10),
  status: 'Active',
  department: '',
  designation: '',
  manager: '',
  address: '',
  phoneNumbers: [{ label: 'Mobile', number: '', isPrimary: true }],
};

export function EmployeesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const isManager = user?.role === 'Manager';
  const { success, error: showError } = useToast();

  const [rows, setRows] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [allManagers, setAllManagers] = useState<Employee[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 10, total: 0, totalPages: 1 });

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [desigFilter, setDesigFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [teamScope, setTeamScope] = useState<'all' | 'team'>(isManager ? 'team' : 'all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeFormState>(initialForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const [deptRes, desigRes, empRes] = await Promise.all([
        api.get<{ data: Department[] }>('/departments', { params: { all: 'true' } }),
        api.get<{ data: Designation[] }>('/designations', { params: { all: 'true' } }),
        api.get<{ data: Employee[] }>('/employees', { params: { all: 'true' } }),
      ]);
      setDepartments(deptRes.data.data);
      setDesignations(desigRes.data.data);
      setAllManagers(empRes.data.data);
    } catch (err) {
      showError(getErrorMessage(err));
    }
  }, [showError]);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: Employee[]; pagination: Pagination }>('/employees', {
        params: {
          search,
          department: deptFilter,
          designation: desigFilter,
          status: statusFilter,
          scope: isManager ? teamScope : undefined,
          page,
          limit: 10,
        },
      });
      setRows(res.data.data);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, desigFilter, statusFilter, isManager, teamScope, page, showError]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    const timer = window.setTimeout(loadEmployees, 200);
    return () => window.clearTimeout(timer);
  }, [loadEmployees]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...initialForm,
      department: departments[0]?._id ?? '',
      designation: designations[0]?._id ?? '',
      phoneNumbers: [{ label: 'Mobile', number: '', isPrimary: true }],
    });
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      employeeId: emp.employeeId,
      firstName: emp.firstName,
      lastName: emp.lastName,
      gender: emp.gender,
      email: emp.email,
      dateOfBirth: toInputDate(emp.dateOfBirth),
      dateOfJoining: toInputDate(emp.dateOfJoining),
      status: emp.status,
      department: typeof emp.department === 'object' ? emp.department._id : emp.department,
      designation: typeof emp.designation === 'object' ? emp.designation._id : emp.designation,
      manager: emp.manager ? (typeof emp.manager === 'object' ? emp.manager._id : emp.manager) : '',
      address: emp.address || '',
      phoneNumbers:
        emp.phoneNumbers?.length > 0
          ? emp.phoneNumbers.map((p) => ({ label: p.label, number: p.number, isPrimary: p.isPrimary }))
          : [{ label: 'Mobile', number: '', isPrimary: true }],
    });
    setModalOpen(true);
  };

  const addPhoneRow = () => {
    setForm((prev) => ({
      ...prev,
      phoneNumbers: [...prev.phoneNumbers, { label: 'Work', number: '', isPrimary: false }],
    }));
  };

  const updatePhoneRow = (index: number, patch: Partial<PhoneNumber>) => {
    setForm((prev) => ({
      ...prev,
      phoneNumbers: prev.phoneNumbers.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    }));
  };

  const removePhoneRow = (index: number) => {
    setForm((prev) => ({
      ...prev,
      phoneNumbers: prev.phoneNumbers.filter((_, i) => i !== index),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (new Date(form.dateOfJoining) <= new Date(form.dateOfBirth)) {
      showError('Date of joining must be after date of birth.');
      return;
    }
    const invalidPhone = form.phoneNumbers.find((p) => !/^\d{10}$/.test(p.number.trim()));
    if (invalidPhone) {
      showError('Every phone number must contain exactly 10 digits.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(form.employeeId.trim() ? { employeeId: form.employeeId.trim() } : {}),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        gender: form.gender,
        email: form.email.trim(),
        dateOfBirth: form.dateOfBirth,
        dateOfJoining: form.dateOfJoining,
        status: form.status,
        department: form.department,
        designation: form.designation,
        manager: form.manager || null,
        address: form.address.trim(),
        phoneNumbers: form.phoneNumbers.map((p, idx) => ({
          label: p.label,
          number: p.number.trim(),
          isPrimary: idx === 0,
        })),
      };

      if (editing) {
        await api.put(`/employees/${editing._id}`, payload);
        success(`${payload.firstName} ${payload.lastName} updated.`);
      } else {
        await api.post('/employees', payload);
        success(`${payload.firstName} ${payload.lastName} added.`);
      }
      setModalOpen(false);
      loadEmployees();
      loadMetadata();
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
      await api.delete(`/employees/${deleteTarget._id}`);
      success(`Employee ${deleteTarget.firstName} ${deleteTarget.lastName} deleted.`);
      setDeleteTarget(null);
      loadEmployees();
      loadMetadata();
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
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Employees</h1>
          <p className="text-sm text-ink-muted mt-1">
            Directory of personnel, department assignments, reporting lines, and contact numbers.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-auto">
          {isManager && (
            <div className="flex items-center p-1 bg-surface-subtle rounded-lg border border-line">
              <button
                type="button"
                onClick={() => { setTeamScope('team'); setPage(1); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  teamScope === 'team' ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                My Team
              </button>
              <button
                type="button"
                onClick={() => { setTeamScope('all'); setPage(1); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  teamScope === 'all' ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                All Staff
              </button>
            </div>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Employee
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search name, ID, or email…"
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-line text-sm focus:border-brand outline-none"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}
            aria-label="Filter by department"
            className="px-3 py-2 rounded-lg border border-line text-sm bg-white focus:border-brand outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
          </select>
          <select
            value={desigFilter}
            onChange={(e) => { setDesigFilter(e.target.value); setPage(1); }}
            aria-label="Filter by designation"
            className="px-3 py-2 rounded-lg border border-line text-sm bg-white focus:border-brand outline-none"
          >
            <option value="">All Designations</option>
            {designations.map((d) => <option key={d._id} value={d._id}>{d.title}</option>)}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            aria-label="Filter by status"
            className="px-3 py-2 rounded-lg border border-line text-sm bg-white focus:border-brand outline-none"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Department & Role</th>
                <th className="px-5 py-3">Manager</th>
                <th className="px-5 py-3">Phones</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>

            {loading ? (
              <TableSkeleton rows={6} cols={7} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      title="No employees match your filters"
                      description="Clear your filters or add a new employee record."
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((emp) => (
                  <tr key={emp._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar src={emp.avatarUrl} firstName={emp.firstName} lastName={emp.lastName} size="md" />
                        <div className="min-w-0">
                          <Link
                            to={`/employees/${emp._id}`}
                            className="font-medium text-ink hover:text-brand transition-colors block whitespace-nowrap"
                          >
                            {emp.firstName} {emp.lastName}
                          </Link>
                          <p className="text-xs text-ink-muted font-mono whitespace-nowrap">
                            {emp.employeeId} · {emp.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-ink whitespace-nowrap">{getDeptName(emp.department)}</p>
                      <p className="text-xs text-ink-muted whitespace-nowrap">{getDesigTitle(emp.designation)}</p>
                    </td>
                    <td className="px-5 py-3.5 text-ink-secondary whitespace-nowrap">
                      {emp.manager ? getEmployeeName(emp.manager) : '—'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-ink-secondary whitespace-nowrap">
                      {emp.phoneNumbers?.[0]?.number ?? '—'}
                      {emp.phoneNumbers?.length > 1 && (
                        <span className="text-ink-muted"> (+{emp.phoneNumbers.length - 1})</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-ink-muted whitespace-nowrap">
                      {formatDate(emp.dateOfJoining)}
                    </td>
                    <td className="px-5 py-3.5"><StatusText status={emp.status} /></td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/employees/${emp._id}`}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                          aria-label={`View ${emp.firstName} ${emp.lastName}`}
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(emp)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                              aria-label={`Edit ${emp.firstName} ${emp.lastName}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(emp)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              aria-label={`Delete ${emp.firstName} ${emp.lastName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>

        <PaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      {/* Add / Edit Employee Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Employee' : 'Add Employee'}
        subtitle="All phone numbers must be 10 digits and email must be unique."
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Employee ID</label>
              <input
                type="text"
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                placeholder="Auto if blank"
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">First Name *</label>
              <input
                type="text"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Last Name *</label>
              <input
                type="text"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Email Address *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Gender *</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as EmployeeFormState['gender'] })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Date of Birth *</label>
              <input
                type="date"
                required
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Date of Joining *</label>
              <input
                type="date"
                required
                value={form.dateOfJoining}
                onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Department *</label>
              <select
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                <option value="">Select department</option>
                {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Designation *</label>
              <select
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                <option value="">Select designation</option>
                {designations.map((d) => <option key={d._id} value={d._id}>{d.title} ({d.grade})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Reporting Manager</label>
              <select
                value={form.manager}
                onChange={(e) => setForm({ ...form, manager: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                <option value="">None (Top level)</option>
                {allManagers
                  .filter((m) => m._id !== editing?._id)
                  .map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.firstName} {m.lastName} ({m.employeeId})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="City, Area"
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm outline-none focus:border-brand"
            />
          </div>

          {/* Multiple Phone Numbers */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-ink-secondary">Phone Numbers (10 digits) *</label>
              <button
                type="button"
                onClick={addPhoneRow}
                className="text-xs font-semibold text-brand hover:text-brand-hover"
              >
                + Add another number
              </button>
            </div>
            <div className="space-y-2">
              {form.phoneNumbers.map((phone, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={phone.label}
                    onChange={(e) => updatePhoneRow(idx, { label: e.target.value as PhoneNumber['label'] })}
                    className="w-32 px-2.5 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
                  >
                    <option value="Mobile">Mobile</option>
                    <option value="Work">Work</option>
                    <option value="Home">Home</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phone.number}
                    onChange={(e) => updatePhoneRow(idx, { number: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    placeholder="9845012345"
                    className="flex-1 px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
                  />
                  {form.phoneNumbers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePhoneRow(idx)}
                      className="p-2 text-ink-muted hover:text-rose-600 rounded-lg hover:bg-rose-50"
                      aria-label="Remove phone number"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg">
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Employee'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Employee"
        description={`Delete ${deleteTarget?.firstName} ${deleteTarget?.lastName}? Their associated salary, attendance, leave, and payroll records will also be removed.`}
      />
    </div>
  );
}
