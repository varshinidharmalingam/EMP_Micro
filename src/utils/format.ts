export const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

export function getMonthLabel(month: number): string {
  return MONTHS.find((m) => m.value === month)?.label ?? `Month ${month}`;
}

export function formatCurrency(amount: number | undefined | null): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(value: string | Date | undefined | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function toInputDate(value: string | Date | undefined | null): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function getInitials(firstName?: string, lastName?: string): string {
  return `${(firstName || '').charAt(0)}${(lastName || '').charAt(0)}`.toUpperCase() || 'EM';
}

export function getErrorMessage(err: unknown): string {
  const anyErr = err as { response?: { data?: { message?: string } }; message?: string };
  return anyErr?.response?.data?.message || anyErr?.message || 'Something went wrong. Please try again.';
}

export function getEmployeeName(emp: unknown): string {
  if (!emp || typeof emp !== 'object') return '—';
  const e = emp as { firstName?: string; lastName?: string };
  return `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || '—';
}

export function getDeptName(dept: unknown): string {
  if (!dept || typeof dept !== 'object') return '—';
  return (dept as { name?: string }).name || '—';
}

export function getDesigTitle(desig: unknown): string {
  if (!desig || typeof desig !== 'object') return '—';
  return (desig as { title?: string }).title || '—';
}
