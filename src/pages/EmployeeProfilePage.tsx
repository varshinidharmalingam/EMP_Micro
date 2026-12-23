import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Lock } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Attendance, Employee, LeaveRecord, Payroll, Salary } from '../types';
import { formatCurrency, formatDate, getDeptName, getDesigTitle, getEmployeeName, getErrorMessage, getMonthLabel } from '../utils/format';
import { Avatar } from '../components/Avatar';
import { StatusText } from '../components/StatusText';
import { downloadPayslipPdf } from '../utils/payslipPdf';

interface ProfileResponse {
  employee: Employee;
  currentSalary: Salary | null;
  salaryHistory: Salary[];
  directReports: Array<Pick<Employee, '_id' | 'employeeId' | 'firstName' | 'lastName' | 'status' | 'avatarUrl' | 'designation'>>;
  recentAttendance: Attendance[];
  leaveHistory: LeaveRecord[];
  recentPayrolls: Payroll[];
}

export function EmployeeProfilePage({ isSelf = false }: { isSelf?: boolean }) {
  const { id: paramId } = useParams();
  const { user } = useAuth();
  const { success, error: showError } = useToast();

  const targetId = isSelf ? user?.employee?._id : paramId;
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    if (!targetId) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    api
      .get<{ data: ProfileResponse }>(`/employees/${targetId}/profile`)
      .then((res) => {
        if (mounted) setData(res.data.data);
      })
      .catch((err) => {
        if (mounted) showError(getErrorMessage(err));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, [targetId, showError]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showError('New password must be at least 6 characters.');
      return;
    }
    setChangingPwd(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      success('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setChangingPwd(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 bg-white border border-line rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-white border border-line rounded-xl animate-pulse" />
          <div className="h-64 bg-white border border-line rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-line rounded-xl p-10 text-center">
        <p className="text-sm text-ink-muted">No employee profile is available for this record.</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const { employee, currentSalary, salaryHistory, directReports, recentAttendance, leaveHistory, recentPayrolls } = data;

  return (
    <div className="space-y-6">
      {!isSelf && (
        <Link
          to="/employees"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Employees
        </Link>
      )}

      {/* Profile Header */}
      <section className="bg-white border border-line rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <Avatar src={employee.avatarUrl} firstName={employee.firstName} lastName={employee.lastName} size="xl" />
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">
                {employee.firstName} {employee.lastName}
              </h1>
              <StatusText status={employee.status} />
            </div>
            <p className="text-sm text-ink-secondary mt-1">
              {getDesigTitle(employee.designation)} · {getDeptName(employee.department)}
            </p>
            <p className="text-xs font-mono text-ink-muted mt-1">
              {employee.employeeId} · {employee.email}
            </p>
          </div>
        </div>
        {currentSalary && (
          <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-line pt-4 sm:pt-0 sm:pl-6">
            <p className="text-xs text-ink-muted">Current Monthly Fixed Pay</p>
            <p className="font-mono text-2xl font-semibold text-brand tabular-nums mt-1">
              {formatCurrency(currentSalary.totalSalary)}
            </p>
            <p className="text-xs text-ink-muted mt-0.5">Effective {formatDate(currentSalary.effectiveFrom)}</p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Personal & Contact Info */}
        <section className="lg:col-span-5 bg-white border border-line rounded-xl p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-ink">Employee Details</h2>
          <dl className="divide-y divide-line text-sm">
            {[
              ['Gender', employee.gender],
              ['Date of Birth', formatDate(employee.dateOfBirth)],
              ['Date of Joining', formatDate(employee.dateOfJoining)],
              ['Reporting Manager', employee.manager ? getEmployeeName(employee.manager) : 'None (Top level)'],
              ['Location', typeof employee.department === 'object' ? employee.department.location : '—'],
              ['Address', employee.address || '—'],
            ].map(([label, val]) => (
              <div key={label} className="py-2.5 flex justify-between gap-4">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="text-ink font-medium text-right">{val}</dd>
              </div>
            ))}
          </dl>

          <div className="pt-2">
            <h3 className="text-xs font-semibold text-ink-muted mb-2.5">Contact Numbers</h3>
            <div className="space-y-2">
              {employee.phoneNumbers.map((p, idx) => (
                <div key={idx} className="flex items-center justify-between text-sm py-1.5 border-b border-line/60 last:border-b-0">
                  <span className="text-ink-secondary">{p.label}{p.isPrimary ? ' · Primary' : ''}</span>
                  <span className="font-mono text-ink tabular-nums">{p.number}</span>
                </div>
              ))}
            </div>
          </div>

          {directReports.length > 0 && (
            <div className="pt-2">
              <h3 className="text-xs font-semibold text-ink-muted mb-2.5">Direct Reports ({directReports.length})</h3>
              <div className="space-y-2">
                {directReports.map((rep) => (
                  <Link
                    key={rep._id}
                    to={`/employees/${rep._id}`}
                    className="flex items-center gap-2.5 py-1.5 hover:text-brand transition-colors"
                  >
                    <Avatar src={rep.avatarUrl} firstName={rep.firstName} lastName={rep.lastName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{rep.firstName} {rep.lastName}</p>
                      <p className="text-xs text-ink-muted">{getDesigTitle(rep.designation)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right column: Salary History + Payslips + Password Change */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-line rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-line">
              <h2 className="font-display text-base font-semibold text-ink">Salary Revision History</h2>
            </div>
            {salaryHistory.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">No salary structures recorded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                      <th className="px-5 py-2.5">Effective</th>
                      <th className="px-5 py-2.5 text-right">Basic</th>
                      <th className="px-5 py-2.5 text-right">HRA</th>
                      <th className="px-5 py-2.5 text-right">Allowance</th>
                      <th className="px-5 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {salaryHistory.map((s) => (
                      <tr key={s._id}>
                        <td className="px-5 py-3">
                          <p className="font-mono text-xs text-ink">{formatDate(s.effectiveFrom)}</p>
                          <p className="text-xs text-ink-muted">{s.isCurrent ? 'Current' : 'Previous'} · {s.salaryId}</p>
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{formatCurrency(s.basicPay)}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{formatCurrency(s.hra)}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{formatCurrency(s.specialAllowance)}</td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-brand tabular-nums">{formatCurrency(s.totalSalary)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white border border-line rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-line">
              <h2 className="font-display text-base font-semibold text-ink">Recent Payslips</h2>
            </div>
            {recentPayrolls.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted">No payslips generated yet.</p>
            ) : (
              <div className="divide-y divide-line">
                {recentPayrolls.map((p) => (
                  <div key={p._id} className="px-6 py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-medium text-ink">{getMonthLabel(p.payMonth)} {p.payYear}</p>
                      <p className="text-xs font-mono text-ink-muted">{p.payrollId} · {p.daysPresent}/{p.workingDays} days</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono font-semibold text-ink tabular-nums">{formatCurrency(p.netPay)}</span>
                      <button
                        type="button"
                        onClick={() => downloadPayslipPdf({ ...p, employee })}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:text-brand-hover"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {isSelf && (
            <section className="bg-white border border-line rounded-xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <Lock className="w-4 h-4 text-brand" />
                <h2 className="font-display text-base font-semibold text-ink">Change Account Password</h2>
              </div>
              <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-ink-secondary mb-1.5">Current Password</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm focus:border-brand outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink-secondary mb-1.5">New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm focus:border-brand outline-none"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={changingPwd}
                    className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white text-sm font-medium"
                  >
                    {changingPwd ? 'Updating…' : 'Update Password'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </div>

      {/* Bottom Row: Attendance & Leave */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-line rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-line">
            <h2 className="font-display text-base font-semibold text-ink">Recent Attendance</h2>
          </div>
          {recentAttendance.length === 0 ? (
            <p className="p-6 text-sm text-ink-muted">No attendance records logged.</p>
          ) : (
            <div className="divide-y divide-line text-sm">
              {recentAttendance.slice(0, 6).map((a) => (
                <div key={a._id} className="px-6 py-2.5 flex items-center justify-between gap-4">
                  <span className="font-mono text-xs text-ink">{formatDate(a.attendanceDate)}</span>
                  <span className="font-mono text-xs text-ink-muted">
                    {a.checkInTime && a.checkOutTime ? `${a.checkInTime} – ${a.checkOutTime}` : '—'}
                  </span>
                  <StatusText status={a.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-line rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-line">
            <h2 className="font-display text-base font-semibold text-ink">Leave History</h2>
          </div>
          {leaveHistory.length === 0 ? (
            <p className="p-6 text-sm text-ink-muted">No leave applications submitted.</p>
          ) : (
            <div className="divide-y divide-line text-sm">
              {leaveHistory.slice(0, 6).map((l) => (
                <div key={l._id} className="px-6 py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-ink">{l.leaveType} ({l.totalDays}d)</p>
                    <p className="font-mono text-xs text-ink-muted">{formatDate(l.fromDate)} – {formatDate(l.toDate)}</p>
                  </div>
                  <StatusText status={l.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
