import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Payroll } from '../types';
import { formatDate, getDeptName, getDesigTitle, getEmployeeName, getMonthLabel } from './format';

function pdfCurrency(val: number): string {
  return `INR ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val)}`;
}

export function downloadPayslipPdf(payroll: Payroll): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const emp = payroll.employee;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(46, 16, 101); // Deep violet #2E1065
  doc.rect(0, 0, pageWidth, 86, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('EMPLOYEE MANAGEMENT SYSTEM', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Official Salary Payslip', 40, 58);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`${getMonthLabel(payroll.payMonth)} ${payroll.payYear}`, pageWidth - 40, 42, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Ref: ${payroll.payrollId}`, pageWidth - 40, 58, { align: 'right' });

  // Employee details table
  doc.setTextColor(28, 20, 51);
  autoTable(doc, {
    startY: 110,
    theme: 'plain',
    styles: { fontSize: 9.5, cellPadding: 5, textColor: [28, 20, 51] },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: [74, 63, 107], cellWidth: 110 },
      1: { cellWidth: 150 },
      2: { fontStyle: 'bold', textColor: [74, 63, 107], cellWidth: 115 },
      3: { cellWidth: 140 },
    },
    body: [
      ['Employee Name', getEmployeeName(emp), 'Employee ID', emp?.employeeId ?? '—'],
      ['Department', getDeptName(emp?.department), 'Designation', getDesigTitle(emp?.designation)],
      ['Email', emp?.email ?? '—', 'Paid Date', formatDate(payroll.paidDate)],
      ['Working Days', String(payroll.workingDays), 'Days Present', String(payroll.daysPresent)],
      ['Unpaid Leave', String(payroll.unpaidLeaveDays), 'Pay Period', `${getMonthLabel(payroll.payMonth)} ${payroll.payYear}`],
    ],
  });

  const earningsStartY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 220) + 20;

  // Earnings & Deductions breakdown
  autoTable(doc, {
    startY: earningsStartY,
    head: [['Earnings Component', 'Amount', 'Deduction Component', 'Amount']],
    body: [
      ['Basic Pay (Fixed)', pdfCurrency(payroll.basicPaySnapshot), 'Provident Fund (12% Basic)', pdfCurrency(payroll.pfDeduction)],
      ['House Rent Allowance (HRA)', pdfCurrency(payroll.hraSnapshot), 'Income Tax', pdfCurrency(payroll.taxDeduction)],
      ['Special Allowance', pdfCurrency(payroll.specialAllowanceSnapshot), 'Unpaid Leave Proration', `${payroll.unpaidLeaveDays} day(s)`],
      [
        'Gross Pay (Prorated)',
        pdfCurrency(payroll.grossPay),
        'Total Deductions',
        pdfCurrency(payroll.pfDeduction + payroll.taxDeduction),
      ],
    ],
    headStyles: { fillColor: [109, 40, 217], textColor: [255, 255, 255], fontSize: 9.5, cellPadding: 8 },
    bodyStyles: { fontSize: 9.5, cellPadding: 8, textColor: [28, 20, 51] },
    alternateRowStyles: { fillColor: [247, 245, 252] },
    columnStyles: {
      1: { halign: 'right' },
      3: { halign: 'right' },
    },
  });

  const netY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 360) + 24;

  // Net Pay box
  doc.setFillColor(239, 233, 254);
  doc.roundedRect(40, netY, pageWidth - 80, 54, 6, 6, 'F');
  doc.setTextColor(46, 16, 101);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('NET PAYABLE AMOUNT', 58, netY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(74, 63, 107);
  doc.text('Gross Pay minus Provident Fund and Tax Deduction', 58, netY + 40);

  doc.setTextColor(46, 16, 101);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(pdfCurrency(payroll.netPay), pageWidth - 58, netY + 33, { align: 'right' });

  // Footer note
  doc.setTextColor(110, 98, 140);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    'This is a computer-generated payslip issued by Employee Management System. No signature is required.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 40,
    { align: 'center' }
  );

  doc.save(`Payslip_${payroll.payrollId}.pdf`);
}
