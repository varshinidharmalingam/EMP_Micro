import { CheckCircle2, Clock, XCircle, MinusCircle, CalendarOff } from 'lucide-react';

interface StatusTextProps {
  status: string;
}

/**
 * Unboxed semantic status label (zero-pill discipline) pairing explicit icon + text label
 * so state is never communicated by color alone.
 */
export function StatusText({ status }: StatusTextProps) {
  switch (status) {
    case 'Active':
    case 'Present':
    case 'Approved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {status}
        </span>
      );
    case 'Pending':
    case 'Half Day':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {status}
        </span>
      );
    case 'On Leave':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand whitespace-nowrap">
          <CalendarOff className="w-3.5 h-3.5 shrink-0" />
          {status}
        </span>
      );
    case 'Rejected':
    case 'Absent':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          {status}
        </span>
      );
    case 'Inactive':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted whitespace-nowrap">
          <MinusCircle className="w-3.5 h-3.5 shrink-0" />
          {status}
        </span>
      );
  }
}
