export interface PayrollCalculationInput {
  basicPay: number;
  hra: number;
  specialAllowance: number;
  workingDays: number;
  unpaidLeaveDays: number;
}

export interface PayrollCalculationResult {
  daysPresent: number;
  grossPay: number;
  pfDeduction: number;
  taxDeduction: number;
  netPay: number;
  taxRate: number;
}

/**
 * Exact payroll calculation rules specified in the project specification:
 * - Days Present = Working Days - Unpaid Leave Days
 * - Gross Pay = (Basic Pay + HRA + Special Allowance) * Days Present / Working Days
 * - Provident Fund = 12% of Basic Pay
 * - Tax:
 *     - 10% of Gross Pay if Gross Pay > 100000
 *     - 5% of Gross Pay if Gross Pay >= 50000
 *     - Otherwise 0
 * - Net Pay = Gross Pay - PF Deduction - Tax Deduction
 */
export function calculatePayroll(input: PayrollCalculationInput): PayrollCalculationResult {
  const { basicPay, hra, specialAllowance, workingDays, unpaidLeaveDays } = input;

  if (workingDays <= 0) {
    throw new Error('Working days must be greater than zero.');
  }
  if (unpaidLeaveDays < 0 || unpaidLeaveDays > workingDays) {
    throw new Error('Unpaid leave days must be between 0 and working days.');
  }

  const daysPresent = workingDays - unpaidLeaveDays;
  const totalFixedSalary = basicPay + hra + specialAllowance;
  const grossPay = round2((totalFixedSalary * daysPresent) / workingDays);
  const pfDeduction = round2(basicPay * 0.12);

  let taxRate = 0;
  if (grossPay > 100000) {
    taxRate = 0.10;
  } else if (grossPay >= 50000) {
    taxRate = 0.05;
  }

  const taxDeduction = round2(grossPay * taxRate);
  const netPay = round2(grossPay - pfDeduction - taxDeduction);

  return {
    daysPresent,
    grossPay,
    pfDeduction,
    taxDeduction,
    netPay,
    taxRate,
  };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
