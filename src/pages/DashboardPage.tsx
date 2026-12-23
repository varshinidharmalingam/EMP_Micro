import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, getDeptName, getEmployeeName, getErrorMessage } from '../utils/format';
import { StatusText } from '../components/StatusText';
import { LeaveRecord } from '../types';

interface AdminStats {
  scope: 'Admin' | 'Manager';
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    inactiveEmployees: number;
    totalDepartments: number;
    totalDesignations: number;
    todayPresent: number;
    todayAbsent: number;
    todayHalfDay: number;
    todayOnLeave: number;
    pendingLeaveRequests: number;
    teamSize?: number;
    monthlyPayrollSummary: {
      month: string;
      year: number;
      totalGross: number;
      totalNet: number;
      totalPf: number;
      totalTax: number;
      employeesPaid: number;
    };
  };
  charts: {
    employeesByDepartment: Array<{ departmentId: string; name: string; count: number; activeCount: number }>;
    attendanceStatistics: Array<{ date: string; Present: number; Absent: number; 'Half Day': number; 'On Leave': number }>;
    employeeStatusDistribution: Array<{ name: string; value: number }>;
    monthlyPayrollOverview: Array<{ label: string; totalGrossPay: number; totalNetPay: number; totalDeductions: number; employeesPaid: number }>;
  };
  recentPendingLeaves: LeaveRecord[];
}

interface EmployeeStats {
  scope: 'Employee';
  personal: {
    todayStatus: string;
    attendanceRate: number;
    attendanceBreakdown: Array<{ status: string; count: number }>;
    leaveSummary: { Pending: number; Approved: number; Rejected: number };
    currentSalary: { basicPay: number; hra: number; specialAllowance: number; totalSalary: number; effectiveFrom: string } | null;
    payrollHistory: Array<{ label: string; grossPay: number; netPay: number; deductions: number }>;
  };
}

const PIE_COLORS = ['#6D28D9', '#CBD5E1'];

function KpiCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-white border border-line rounded-xl px-5 py-4 flex flex-col justify-between">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-muted">{sub}</p>}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { error: showError } = useToast();
  const [data, setData] = useState<AdminStats | EmployeeStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await api.get<AdminStats | EmployeeStats>('/dashboard/stats');
      setData(res.data);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-white rounded-lg border border-line animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-line rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-white border border-line rounded-xl animate-pulse" />
          <div className="h-80 bg-white border border-line rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-line rounded-xl p-10 text-center">
        <p className="text-sm text-ink-muted">Unable to load dashboard metrics.</p>
        <button
          type="button"
          onClick={fetchStats}
          className="mt-4 px-4 py-2 text-sm font-medium bg-brand text-white rounded-lg hover:bg-brand-hover"
        >
          Retry
        </button>
      </div>
    );
  }

  // Personal Dashboard for Employee role
  if (data.scope === 'Employee') {
    const p = data.personal;
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">
              Welcome back, {user?.name?.split(' ')[0]}
            </h1>
            <p className="text-sm text-ink-muted mt-1">
              Your personal attendance, compensation, and leave overview.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchStats}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-line bg-white text-sm font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="Today's Attendance" value={p.todayStatus} sub="Latest daily log" />
          <KpiCard label="Attendance Rate" value={`${p.attendanceRate}%`} sub="Across logged days" />
          <KpiCard label="Pending Leaves" value={p.leaveSummary.Pending} sub={`${p.leaveSummary.Approved} approved · ${p.leaveSummary.Rejected} rejected`} />
          <KpiCard
            label="Fixed Monthly Salary"
            value={p.currentSalary ? formatCurrency(p.currentSalary.totalSalary) : 'Not set'}
            sub={p.currentSalary ? `Effective ${formatDate(p.currentSalary.effectiveFrom)}` : undefined}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-line rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-ink">Payroll Trend</h2>
            <p className="text-xs text-ink-muted mt-0.5">Recent gross pay vs net pay disbursed</p>
            <div className="h-72 mt-5">
              {p.payrollHistory.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={p.payrollHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E0F3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#6E628C' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#6E628C' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                    <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="grossPay" name="Gross Pay" stroke="#8B5CF6" fill="#EDE9FE" strokeWidth={2} />
                    <Area type="monotone" dataKey="netPay" name="Net Pay" stroke="#5B21B6" fill="#DDD6FE" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-ink-muted">No payslips generated yet.</div>
              )}
            </div>
          </section>

          <section className="bg-white border border-line rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-ink">Attendance Breakdown</h2>
            <p className="text-xs text-ink-muted mt-0.5">Counts across all recorded working days</p>
            <div className="h-72 mt-5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={p.attendanceBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E0F3" vertical={false} />
                  <XAxis dataKey="status" tick={{ fontSize: 12, fill: '#6E628C' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6E628C' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Days" fill="#6D28D9" radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link to="/profile" className="bg-white border border-line hover:border-brand/40 rounded-xl p-5 flex items-center justify-between transition-colors">
            <div>
              <p className="font-display font-semibold text-sm text-ink">My Profile</p>
              <p className="text-xs text-ink-muted mt-0.5">Contact details & reporting manager</p>
            </div>
            <ArrowRight className="w-4 h-4 text-brand shrink-0" />
          </Link>
          <Link to="/leaves" className="bg-white border border-line hover:border-brand/40 rounded-xl p-5 flex items-center justify-between transition-colors">
            <div>
              <p className="font-display font-semibold text-sm text-ink">Apply for Leave</p>
              <p className="text-xs text-ink-muted mt-0.5">Submit and track leave status</p>
            </div>
            <ArrowRight className="w-4 h-4 text-brand shrink-0" />
          </Link>
          <Link to="/payroll" className="bg-white border border-line hover:border-brand/40 rounded-xl p-5 flex items-center justify-between transition-colors">
            <div>
              <p className="font-display font-semibold text-sm text-ink">My Payslips</p>
              <p className="text-xs text-ink-muted mt-0.5">View and download PDF payslips</p>
            </div>
            <ArrowRight className="w-4 h-4 text-brand shrink-0" />
          </Link>
        </div>
      </div>
    );
  }

  // Admin / Manager Organization Dashboard
  const { kpis, charts, recentPendingLeaves } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">
            Workforce Overview
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Live metrics aggregated directly from MongoDB collections.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchStats}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-line bg-white text-sm font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Primary KPI Grid — all 9 requested metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        <KpiCard label="Total Employees" value={kpis.totalEmployees} sub={kpis.teamSize !== undefined ? `${kpis.teamSize} direct reports` : 'All workforce records'} />
        <KpiCard label="Active Employees" value={kpis.activeEmployees} sub="Currently active" />
        <KpiCard label="Inactive Employees" value={kpis.inactiveEmployees} sub="Offboarded / inactive" />
        <KpiCard label="Total Departments" value={kpis.totalDepartments} sub={`${kpis.totalDesignations} designations`} />
        <KpiCard label="Today's Present" value={kpis.todayPresent} sub={`${kpis.todayHalfDay} half day`} />
        <KpiCard label="Today's Absent" value={kpis.todayAbsent} sub={`${kpis.todayOnLeave} on leave`} />
        <KpiCard label="Pending Leave Requests" value={kpis.pendingLeaveRequests} sub="Awaiting review" />
        <KpiCard
          label="Monthly Payroll Summary"
          value={formatCurrency(kpis.monthlyPayrollSummary.totalNet)}
          sub={`${kpis.monthlyPayrollSummary.month} ${kpis.monthlyPayrollSummary.year} · ${kpis.monthlyPayrollSummary.employeesPaid} paid`}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 bg-white border border-line rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-ink">Employees by Department</h2>
          <p className="text-xs text-ink-muted mt-0.5">Headcount distribution across active departments</p>
          <div className="h-72 mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.employeesByDepartment} margin={{ left: -12, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0F3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A3F6B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6E628C' }} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #E5E0F3', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="count" name="Total Employees" fill="#6D28D9" radius={[5, 5, 0, 0]} maxBarSize={42} />
                <Bar dataKey="activeCount" name="Active" fill="#C4B5FD" radius={[5, 5, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-5 bg-white border border-line rounded-xl p-6 flex flex-col">
          <h2 className="font-display text-base font-semibold text-ink">Employee Status Distribution</h2>
          <p className="text-xs text-ink-muted mt-0.5">Active vs inactive workforce proportion</p>
          <div className="h-60 mt-4 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.employeeStatusDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {charts.employeeStatusDistribution.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E0F3', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-4 border-t border-line flex items-center justify-around text-sm">
            {charts.employeeStatusDistribution.map((item, idx) => (
              <div key={item.name} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: PIE_COLORS[idx] }} />
                <span className="text-ink-muted">{item.name}:</span>
                <span className="font-mono font-semibold text-ink tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-6 bg-white border border-line rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-ink">Attendance Statistics</h2>
          <p className="text-xs text-ink-muted mt-0.5">Daily headcount by attendance status</p>
          <div className="h-72 mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.attendanceStatistics} margin={{ left: -12, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0F3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#4A3F6B' }} tickFormatter={(d: string) => d.slice(5)} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6E628C' }} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E0F3', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Present" stackId="a" fill="#6D28D9" maxBarSize={36} />
                <Bar dataKey="Half Day" stackId="a" fill="#A78BFA" maxBarSize={36} />
                <Bar dataKey="On Leave" stackId="a" fill="#DDD6FE" maxBarSize={36} />
                <Bar dataKey="Absent" stackId="a" fill="#E11D48" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-line rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-ink">Monthly Payroll Overview</h2>
          <p className="text-xs text-ink-muted mt-0.5">Total gross pay vs net pay expenditure</p>
          <div className="h-72 mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyPayrollOverview} margin={{ left: 0, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E0F3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4A3F6B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6E628C' }} tickFormatter={(v: number) => `₹${Math.round(v / 100000)}L`} />
                <Tooltip
                  formatter={(val) => formatCurrency(Number(val ?? 0))}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E5E0F3', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="totalGrossPay" name="Gross Pay" stroke="#7C3AED" fill="#EDE9FE" strokeWidth={2} />
                <Area type="monotone" dataKey="totalNetPay" name="Net Pay" stroke="#4C1D95" fill="#DDD6FE" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Pending Leave Requests Queue */}
      <section className="bg-white border border-line rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Pending Leave Requests</h2>
            <p className="text-xs text-ink-muted mt-0.5">Recent applications awaiting approval</p>
          </div>
          <Link
            to="/leaves"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-hover transition-colors whitespace-nowrap shrink-0"
          >
            View all
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {recentPendingLeaves.length === 0 ? (
          <p className="px-6 py-10 text-sm text-ink-muted text-center">No pending leave requests right now.</p>
        ) : (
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
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {recentPendingLeaves.map((leave) => (
                  <tr key={leave._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3 font-mono text-xs text-ink-secondary whitespace-nowrap">{leave.leaveId}</td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink whitespace-nowrap">{getEmployeeName(leave.employee)}</p>
                      <p className="text-xs text-ink-muted">{getDeptName(leave.employee?.department)}</p>
                    </td>
                    <td className="px-5 py-3 text-ink-secondary whitespace-nowrap">{leave.leaveType}</td>
                    <td className="px-5 py-3 font-mono text-xs text-ink-secondary whitespace-nowrap">
                      {formatDate(leave.fromDate)} — {formatDate(leave.toDate)}
                    </td>
                    <td className="px-5 py-3 font-mono text-right tabular-nums text-ink">{leave.totalDays}</td>
                    <td className="px-5 py-3"><StatusText status={leave.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
