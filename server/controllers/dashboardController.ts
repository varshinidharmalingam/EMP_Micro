import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Department } from '../models/Department';
import { Designation } from '../models/Designation';
import { Employee } from '../models/Employee';
import { Attendance } from '../models/Attendance';
import { LeaveRecord } from '../models/LeaveRecord';
import { Payroll } from '../models/Payroll';
import { Salary } from '../models/Salary';
import { getMonthName, normalizeUtcDate } from '../utils/helpers';

export async function getDashboardStats(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const todayUtc = normalizeUtcDate(new Date());
  const now = new Date();
  const currentMonth = now.getUTCMonth() + 1;
  const currentYear = now.getUTCFullYear();

  // Employee personal dashboard scope
  if (user.role === 'Employee' && user.employeeId) {
    const empObjId = new mongoose.Types.ObjectId(user.employeeId);
    const [attendanceAgg, leaveAgg, latestSalary, recentPayrolls, todayAttendance] = await Promise.all([
      Attendance.aggregate([
        { $match: { employee: empObjId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LeaveRecord.aggregate([
        { $match: { employee: empObjId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Salary.findOne({ employee: empObjId, isCurrent: true }).lean(),
      Payroll.find({ employee: empObjId })
        .sort({ payYear: -1, payMonth: -1 })
        .limit(6)
        .lean(),
      Attendance.findOne({ employee: empObjId, attendanceDate: todayUtc }).lean(),
    ]);

    const attMap: Record<string, number> = { Present: 0, Absent: 0, 'Half Day': 0, 'On Leave': 0 };
    for (const row of attendanceAgg) attMap[row._id] = row.count;
    const totalAtt = Object.values(attMap).reduce((a, b) => a + b, 0);
    const attendanceRate = totalAtt > 0 ? Math.round(((attMap.Present + attMap['Half Day'] * 0.5) / totalAtt) * 1000) / 10 : 0;

    const leaveMap: Record<string, number> = { Pending: 0, Approved: 0, Rejected: 0 };
    for (const row of leaveAgg) leaveMap[row._id] = row.count;

    res.status(200).json({
      success: true,
      scope: 'Employee',
      personal: {
        todayStatus: todayAttendance?.status || 'Not Marked',
        attendanceRate,
        attendanceBreakdown: Object.entries(attMap).map(([status, count]) => ({ status, count })),
        leaveSummary: leaveMap,
        currentSalary: latestSalary,
        payrollHistory: [...recentPayrolls].reverse().map((p) => ({
          label: `${getMonthName(p.payMonth).slice(0, 3)} ${p.payYear}`,
          grossPay: p.grossPay,
          netPay: p.netPay,
          deductions: Math.round((p.pfDeduction + p.taxDeduction) * 100) / 100,
        })),
      },
    });
    return;
  }

  // Admin / Manager organization-wide (with team stats for Manager)
  const [
    totalEmployees,
    statusAgg,
    totalDepartments,
    totalDesignations,
    todayAttAgg,
    pendingLeavesCount,
    deptDistribution,
    attendanceTrendAgg,
    monthlyPayrollAgg,
    recentPendingLeaves,
    latestMonthPayroll,
  ] = await Promise.all([
    Employee.countDocuments(),
    Employee.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Department.countDocuments(),
    Designation.countDocuments(),
    Attendance.aggregate([
      { $match: { attendanceDate: todayUtc } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    user.role === 'Manager' && user.employeeId
      ? Employee.find({ manager: new mongoose.Types.ObjectId(user.employeeId) })
          .select('_id')
          .lean()
          .then((reports) =>
            LeaveRecord.countDocuments({
              employee: { $in: reports.map((r) => r._id) },
              status: 'Pending',
            })
          )
      : LeaveRecord.countDocuments({ status: 'Pending' }),
    Department.aggregate([
      {
        $lookup: {
          from: 'employees',
          localField: '_id',
          foreignField: 'department',
          as: 'employees',
        },
      },
      {
        $project: {
          _id: 0,
          departmentId: 1,
          name: 1,
          location: 1,
          count: { $size: '$employees' },
          activeCount: {
            $size: {
              $filter: {
                input: '$employees',
                as: 'emp',
                cond: { $eq: ['$$emp.status', 'Active'] },
              },
            },
          },
        },
      },
      { $sort: { count: -1, name: 1 } },
    ]),
    Attendance.aggregate([
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$attendanceDate' } },
            status: '$status',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.date': -1 } },
    ]),
    Payroll.aggregate([
      {
        $group: {
          _id: { year: '$payYear', month: '$payMonth' },
          totalGrossPay: { $sum: '$grossPay' },
          totalNetPay: { $sum: '$netPay' },
          totalPf: { $sum: '$pfDeduction' },
          totalTax: { $sum: '$taxDeduction' },
          employeesPaid: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 6 },
    ]),
    LeaveRecord.find({ status: 'Pending' })
      .populate({
        path: 'employee',
        select: 'employeeId firstName lastName department avatarUrl manager',
        populate: { path: 'department', select: 'name' },
      })
      .sort({ appliedDate: -1 })
      .limit(5)
      .lean(),
    Payroll.aggregate([
      { $match: { payMonth: currentMonth, payYear: currentYear } },
      {
        $group: {
          _id: null,
          totalGross: { $sum: '$grossPay' },
          totalNet: { $sum: '$netPay' },
          totalPf: { $sum: '$pfDeduction' },
          totalTax: { $sum: '$taxDeduction' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  let activeEmployees = 0;
  let inactiveEmployees = 0;
  for (const row of statusAgg) {
    if (row._id === 'Active') activeEmployees = row.count;
    if (row._id === 'Inactive') inactiveEmployees = row.count;
  }

  let todayPresent = 0;
  let todayAbsent = 0;
  let todayHalfDay = 0;
  let todayOnLeave = 0;
  for (const row of todayAttAgg) {
    if (row._id === 'Present') todayPresent = row.count;
    else if (row._id === 'Absent') todayAbsent = row.count;
    else if (row._id === 'Half Day') todayHalfDay = row.count;
    else if (row._id === 'On Leave') todayOnLeave = row.count;
  }

  // Group attendance stats by date (last 5 dates)
  const attByDate = new Map<string, { date: string; Present: number; Absent: number; 'Half Day': number; 'On Leave': number }>();
  for (const row of attendanceTrendAgg) {
    const d = row._id.date as string;
    if (!attByDate.has(d)) {
      if (attByDate.size >= 7) continue;
      attByDate.set(d, { date: d, Present: 0, Absent: 0, 'Half Day': 0, 'On Leave': 0 });
    }
    const bucket = attByDate.get(d)!;
    const status = row._id.status as 'Present' | 'Absent' | 'Half Day' | 'On Leave';
    bucket[status] = row.count;
  }
  const attendanceStatistics = [...attByDate.values()].sort((a, b) => a.date.localeCompare(b.date));

  const monthlyPayrollOverview = [...monthlyPayrollAgg]
    .reverse()
    .map((m) => ({
      label: `${getMonthName(m._id.month).slice(0, 3)} ${m._id.year}`,
      payMonth: m._id.month,
      payYear: m._id.year,
      totalGrossPay: Math.round(m.totalGrossPay * 100) / 100,
      totalNetPay: Math.round(m.totalNetPay * 100) / 100,
      totalDeductions: Math.round((m.totalPf + m.totalTax) * 100) / 100,
      employeesPaid: m.employeesPaid,
    }));

  const currentPayroll = latestMonthPayroll[0] || {
    totalGross: 0,
    totalNet: 0,
    totalPf: 0,
    totalTax: 0,
    count: 0,
  };

  let teamSize: number | undefined;
  if (user.role === 'Manager' && user.employeeId) {
    teamSize = await Employee.countDocuments({
      manager: new mongoose.Types.ObjectId(user.employeeId),
    });
  }

  res.status(200).json({
    success: true,
    scope: user.role,
    kpis: {
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      totalDepartments,
      totalDesignations,
      todayPresent,
      todayAbsent,
      todayHalfDay,
      todayOnLeave,
      pendingLeaveRequests: pendingLeavesCount,
      teamSize,
      monthlyPayrollSummary: {
        month: getMonthName(currentMonth),
        year: currentYear,
        totalGross: Math.round(currentPayroll.totalGross * 100) / 100,
        totalNet: Math.round(currentPayroll.totalNet * 100) / 100,
        totalPf: Math.round(currentPayroll.totalPf * 100) / 100,
        totalTax: Math.round(currentPayroll.totalTax * 100) / 100,
        employeesPaid: currentPayroll.count,
      },
    },
    charts: {
      employeesByDepartment: deptDistribution,
      attendanceStatistics,
      employeeStatusDistribution: [
        { name: 'Active', value: activeEmployees },
        { name: 'Inactive', value: inactiveEmployees },
      ],
      monthlyPayrollOverview,
    },
    recentPendingLeaves,
  });
}
