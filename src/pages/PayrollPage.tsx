import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Eye, Download, Printer, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Pagination, Payroll, Salary } from '../types';
import { formatCurrency, formatDate, getDeptName, getDesigTitle, getEmployeeName, getErrorMessage, getMonthLabel, MONTHS } from '../utils/format';
import { downloadPayslipPdf } from '../utils/payslipPdf';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';
import { EmptyState, TableSkeleton } from '../components/EmptyState';

interface PayrollSummary {
  totalGross: number;
  totalNet: number;
  totalPf: number;
  totalTax: number;
  count: number;
}

export function PayrollPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const { success, error: showError } = useToast();

  const now = new Date();
  const [rows, setRows] = useState<Payroll[]>([]);
  const [salaries, setSalaries] = useState<Salary[]>([]);
  const [summary, setSummary] = useState<PayrollSummary>({ totalGross: 0, totalNet: 0, totalPf: 0, totalTax: 0, count: 0 });
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 12, total: 0, totalPages: 1 });

  const [monthFilter, setMonthFilter] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>(String(now.getUTCFullYear()));
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    salaryId: '',
    payMonth: now.getUTCMonth() + 1,
    payYear: now.getUTCFullYear(),
    workingDays: 22,
    unpaidLeaveDays: 0,
    paidDate: now.toISOString().slice(0, 10),
  });
  const [generating, setGenerating] = useState(false);

  const [viewPayslip, setViewPayslip] = useState<Payroll | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Payroll | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPayrolls = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 12 };
      if (monthFilter) params.payMonth = monthFilter;
      if (yearFilter) params.payYear = yearFilter;

      const res = await api.get<{ data: Payroll[]; summary: PayrollSummary; pagination: Pagination }>('/payroll', { params });
      setRows(res.data.data);
      setSummary(res.data.summary);
      setPagination(res.data.pagination);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [monthFilter, yearFilter, page, showError]);

  useEffect(() => {
    loadPayrolls();
  }, [loadPayrolls]);

  useEffect(() => {
    if (!isAdmin) return;
    api.get<{ data: Salary[] }>('/salaries', { params: { currentOnly: 'true', all: 'true' } })
      .then((res) => {
        setSalaries(res.data.data);
        if (res.data.data[0]) {
          setGenForm((prev) => ({ ...prev, salaryId: prev.salaryId || res.data.data[0]._id }));
        }
      })
      .catch(() => {});
  }, [isAdmin]);

  // Live preview using the exact specification formula
  const selectedSalary = salaries.find((s) => s._id === genForm.salaryId);
  const workingDays = Math.max(1, Number(genForm.workingDays) || 22);
  const unpaid = Math.min(workingDays, Math.max(0, Number(genForm.unpaidLeaveDays) || 0));
  const daysPresent = workingDays - unpaid;
  const fixedTotal = selectedSalary
    ? selectedSalary.basicPay + selectedSalary.hra + selectedSalary.specialAllowance
    : 0;
  const previewGross = Math.round(((fixedTotal * daysPresent) / workingDays) * 100) / 100;
  const previewPf = selectedSalary ? Math.round(selectedSalary.basicPay * 0.12 * 100) / 100 : 0;
  const previewTaxRate = previewGross > 100000 ? 0.1 : previewGross >= 50000 ? 0.05 : 0;
  const previewTax = Math.round(previewGross * previewTaxRate * 100) / 100;
  const previewNet = Math.round((previewGross - previewPf - previewTax) * 100) / 100;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genForm.salaryId) {
      showError('Select an employee salary structure.');
      return;
    }
    setGenerating(true);
    try {
      await api.post('/payroll/generate', {
        salaryId: genForm.salaryId,
        payMonth: Number(genForm.payMonth),
        payYear: Number(genForm.payYear),
        workingDays: Number(genForm.workingDays),
        unpaidLeaveDays: Number(genForm.unpaidLeaveDays),
        paidDate: genForm.paidDate,
      });
      success(`Payroll generated for ${getMonthLabel(genForm.payMonth)} ${genForm.payYear}.`);
      setGenOpen(false);
      loadPayrolls();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/payroll/${deleteTarget._id}`);
      success(`Payroll ${deleteTarget.payrollId} deleted.`);
      setDeleteTarget(null);
      loadPayrolls();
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
          <h1 className="font-display text-2xl font-semibold text-ink tracking-tight">Payroll & Payslips</h1>
          <p className="text-sm text-ink-muted mt-1">
            Automated gross, PF (12% basic), progressive tax (0% / 5% / 10%), and net pay calculations.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setGenOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Generate Monthly Payroll
          </button>
        )}
      </div>

      {/* Expenditure Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-line rounded-xl px-5 py-4">
          <p className="text-xs text-ink-muted">Total Gross Expenditure</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">{formatCurrency(summary.totalGross)}</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-5 py-4">
          <p className="text-xs text-ink-muted">Total Net Disbursed</p>
          <p className="mt-1 font-mono text-xl font-semibold text-brand tabular-nums">{formatCurrency(summary.totalNet)}</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-5 py-4">
          <p className="text-xs text-ink-muted">Provident Fund (12%)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">{formatCurrency(summary.totalPf)}</p>
        </div>
        <div className="bg-white border border-line rounded-xl px-5 py-4">
          <p className="text-xs text-ink-muted">Tax Deducted</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">{formatCurrency(summary.totalTax)}</p>
        </div>
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <select
              value={monthFilter}
              onChange={(e) => { setMonthFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 rounded-lg border border-line text-sm bg-white outline-none focus:border-brand"
            >
              <option value="">All Months</option>
              {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <input
              type="number"
              value={yearFilter}
              onChange={(e) => { setYearFilter(e.target.value); setPage(1); }}
              placeholder="Year"
              className="w-24 px-3 py-2 rounded-lg border border-line text-sm font-mono outline-none focus:border-brand"
            />
          </div>
          <p className="text-xs font-mono tabular-nums text-ink-muted">{summary.count} payslip{summary.count === 1 ? '' : 's'} matched</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs font-medium text-ink-muted">
                <th className="px-5 py-3">Payroll ID</th>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Period</th>
                <th className="px-5 py-3 text-right">Days</th>
                <th className="px-5 py-3 text-right">Gross Pay</th>
                <th className="px-5 py-3 text-right">PF</th>
                <th className="px-5 py-3 text-right">Tax</th>
                <th className="px-5 py-3 text-right">Net Pay</th>
                <th className="px-5 py-3 text-right">Payslip</th>
              </tr>
            </thead>
            {loading ? (
              <TableSkeleton rows={6} cols={9} />
            ) : rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      title="No payroll records found"
                      description="Clear the month filter or generate monthly payroll for an employee."
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-line text-sm">
                {rows.map((pay) => (
                  <tr key={pay._id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-brand whitespace-nowrap">{pay.payrollId}</td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-ink whitespace-nowrap">{getEmployeeName(pay.employee)}</p>
                      <p className="text-xs text-ink-muted whitespace-nowrap">{getDeptName(pay.employee?.department)}</p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-ink-secondary">
                      {getMonthLabel(pay.payMonth).slice(0, 3)} {pay.payYear}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-ink-secondary">
                      {pay.daysPresent}/{pay.workingDays}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink">{formatCurrency(pay.grossPay)}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink-muted">{formatCurrency(pay.pfDeduction)}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-ink-muted">{formatCurrency(pay.taxDeduction)}</td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-brand tabular-nums">{formatCurrency(pay.netPay)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewPayslip(pay)}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                          title="View payslip"
                          aria-label="View payslip"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadPayslipPdf(pay)}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-brand hover:bg-brand-soft transition-colors"
                          title="Download PDF"
                          aria-label="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(pay)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            aria-label="Delete payroll"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Generate Payroll Modal */}
      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate Monthly Payroll"
        subtitle="Automatically computes prorated gross pay, 12% basic PF, progressive tax, and net pay."
        maxWidth="lg"
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Employee (Active Salary) *</label>
            <select
              required
              value={genForm.salaryId}
              onChange={(e) => setGenForm({ ...genForm, salaryId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
            >
              {salaries.map((s) => (
                <option key={s._id} value={s._id}>
                  {getEmployeeName(s.employee)} ({s.employee?.employeeId}) — {formatCurrency(s.totalSalary)} fixed
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Month</label>
              <select
                value={genForm.payMonth}
                onChange={(e) => setGenForm({ ...genForm, payMonth: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-line-strong text-sm bg-white outline-none focus:border-brand"
              >
                {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Year</label>
              <input
                type="number"
                required
                min={2000}
                max={2100}
                value={genForm.payYear}
                onChange={(e) => setGenForm({ ...genForm, payYear: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Working Days</label>
              <input
                type="number"
                required
                min={1}
                max={31}
                value={genForm.workingDays}
                onChange={(e) => setGenForm({ ...genForm, workingDays: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-secondary mb-1.5">Unpaid Leave</label>
              <input
                type="number"
                required
                min={0}
                max={workingDays}
                value={genForm.unpaidLeaveDays}
                onChange={(e) => setGenForm({ ...genForm, unpaidLeaveDays: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-secondary mb-1.5">Paid Date</label>
            <input
              type="date"
              required
              value={genForm.paidDate}
              onChange={(e) => setGenForm({ ...genForm, paidDate: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-line-strong text-sm font-mono outline-none focus:border-brand"
            />
          </div>

          {/* Live Formula Breakdown Preview */}
          {selectedSalary && (
            <div className="rounded-xl bg-canvas border border-line p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-muted">Days Present ({workingDays} − {unpaid})</span>
                <span className="font-mono font-medium tabular-nums">{daysPresent} days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Gross Pay ({formatCurrency(fixedTotal)} × {daysPresent}/{workingDays})</span>
                <span className="font-mono font-medium tabular-nums">{formatCurrency(previewGross)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Provident Fund (12% of {formatCurrency(selectedSalary.basicPay)})</span>
                <span className="font-mono text-rose-700 tabular-nums">− {formatCurrency(previewPf)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Tax Deduction ({Math.round(previewTaxRate * 100)}% slab)</span>
                <span className="font-mono text-rose-700 tabular-nums">− {formatCurrency(previewTax)}</span>
              </div>
              <div className="pt-2 border-t border-line flex justify-between items-baseline">
                <span className="font-semibold text-ink">Estimated Net Pay</span>
                <span className="font-mono text-xl font-semibold text-brand tabular-nums">{formatCurrency(previewNet)}</span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-4 border-t border-line">
            <button type="button" onClick={() => setGenOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-subtle rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={generating} className="px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-lg">
              {generating ? 'Generating…' : 'Generate Payroll'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Individual Payslip Preview Modal */}
      <Modal
        open={Boolean(viewPayslip)}
        onClose={() => setViewPayslip(null)}
        title="Official Salary Payslip"
        subtitle={viewPayslip ? `${viewPayslip.payrollId} · ${getMonthLabel(viewPayslip.payMonth)} ${viewPayslip.payYear}` : undefined}
        maxWidth="lg"
      >
        {viewPayslip && (
          <div className="space-y-5">
            <div className="rounded-lg bg-[#24104A] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <p className="font-display font-semibold text-base">Employee Management System</p>
                <p className="text-xs text-violet-200">{getEmployeeName(viewPayslip.employee)} · {viewPayslip.employee?.employeeId}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm font-semibold">{getMonthLabel(viewPayslip.payMonth)} {viewPayslip.payYear}</p>
                <p className="text-xs text-violet-200">Paid {formatDate(viewPayslip.paidDate)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-line pb-4">
              <div>
                <p className="text-ink-muted">Department</p>
                <p className="font-medium text-ink mt-0.5">{getDeptName(viewPayslip.employee?.department)}</p>
              </div>
              <div>
                <p className="text-ink-muted">Designation</p>
                <p className="font-medium text-ink mt-0.5">{getDesigTitle(viewPayslip.employee?.designation)}</p>
              </div>
              <div>
                <p className="text-ink-muted">Attendance</p>
                <p className="font-mono font-medium text-ink mt-0.5">{viewPayslip.daysPresent}/{viewPayslip.workingDays} days</p>
              </div>
              <div>
                <p className="text-ink-muted">Unpaid Leave</p>
                <p className="font-mono font-medium text-ink mt-0.5">{viewPayslip.unpaidLeaveDays} day(s)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-ink-muted pb-1.5 border-b border-line">Earnings</h3>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Basic Pay (Fixed)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.basicPaySnapshot)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">HRA</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.hraSnapshot)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Special Allowance</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.specialAllowanceSnapshot)}</span>
                </div>
                <div className="flex justify-between font-semibold pt-2 border-t border-line">
                  <span>Gross Pay (Prorated)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.grossPay)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-ink-muted pb-1.5 border-b border-line">Deductions</h3>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Provident Fund (12% Basic)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.pfDeduction)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Income Tax</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.taxDeduction)}</span>
                </div>
                <div className="flex justify-between font-semibold pt-2 border-t border-line mt-6">
                  <span>Total Deductions</span>
                  <span className="font-mono tabular-nums">{formatCurrency(viewPayslip.pfDeduction + viewPayslip.taxDeduction)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-brand-soft px-5 py-3.5 flex items-center justify-between">
              <span className="font-display font-semibold text-sm text-brand-deep">Net Payable Amount</span>
              <span className="font-mono text-2xl font-semibold text-brand-deep tabular-nums">
                {formatCurrency(viewPayslip.netPay)}
              </span>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-line text-sm font-medium text-ink-secondary hover:bg-surface-subtle"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                type="button"
                onClick={() => downloadPayslipPdf(viewPayslip)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-medium"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Payroll Record"
        description={`Delete payroll record ${deleteTarget?.payrollId}? This will allow regenerating payroll for the same salary and month.`}
      />
    </div>
  );
}
