import bcrypt from 'bcryptjs';
import { Department } from '../models/Department';
import { Designation } from '../models/Designation';
import { Employee } from '../models/Employee';
import { Salary } from '../models/Salary';
import { Attendance } from '../models/Attendance';
import { LeaveRecord } from '../models/LeaveRecord';
import { Payroll } from '../models/Payroll';
import { User } from '../models/User';
import { calculatePayroll } from '../utils/payrollCalc';
import { normalizeUtcDate } from '../utils/helpers';

const AVATAR_ADMIN = '/src/assets/images/avatar_admin_hr_1798007467139.jpg';
const AVATAR_MANAGER = '/src/assets/images/avatar_manager_eng_1798007466441.jpg';
const AVATAR_EMP_FEMALE = '/src/assets/images/avatar_emp_female_1798007467582.jpg';
const AVATAR_EMP_MALE = '/src/assets/images/avatar_emp_male_1798007466210.jpg';

export async function seedDatabase(options: { forceLog?: boolean } = {}): Promise<void> {
  const existingDepts = await Department.countDocuments();
  const existingUsers = await User.countDocuments();

  if (existingDepts > 0 && existingUsers > 0) {
    if (options.forceLog) {
      console.log('[Seed] Database already contains records. Skipping duplicate seed.');
    }
    return;
  }

  console.log('[Seed] Seeding MongoDB collections idempotently...');

  // 1. Departments (5)
  const deptSpecs = [
    { departmentId: 'DEPT-01', name: 'Engineering', location: 'Bengaluru · Tower A', description: 'Core platform architecture, backend systems, and web engineering.', createdDate: new Date('2023-01-10') },
    { departmentId: 'DEPT-02', name: 'Human Resources', location: 'Bengaluru · Floor 3', description: 'Talent acquisition, people operations, and compliance.', createdDate: new Date('2023-01-10') },
    { departmentId: 'DEPT-03', name: 'Finance', location: 'Mumbai · BKC Office', description: 'Payroll operations, FP&A, taxation, and auditing.', createdDate: new Date('2023-02-01') },
    { departmentId: 'DEPT-04', name: 'Product Design', location: 'Hyderabad · Studio B', description: 'User research, design systems, and interface craft.', createdDate: new Date('2023-03-15') },
    { departmentId: 'DEPT-05', name: 'Operations', location: 'Chennai · Tech Park', description: 'Enterprise delivery, logistics, and workplace facilities.', createdDate: new Date('2023-04-02') },
  ];

  const deptMap = new Map<string, typeof Department.prototype>();
  for (const spec of deptSpecs) {
    const doc = await Department.findOneAndUpdate(
      { departmentId: spec.departmentId },
      { $setOnInsert: { ...spec, nameNormalized: spec.name.toLowerCase() } },
      { upsert: true, new: true }
    );
    deptMap.set(spec.departmentId, doc);
  }

  // 2. Designations (6)
  const desigSpecs = [
    { designationId: 'DESIG-01', title: 'HR Director', grade: 'G6', minBasicPay: 75000, maxBasicPay: 140000 },
    { designationId: 'DESIG-02', title: 'Engineering Manager', grade: 'G5', minBasicPay: 70000, maxBasicPay: 130000 },
    { designationId: 'DESIG-03', title: 'Senior Software Engineer', grade: 'G3', minBasicPay: 45000, maxBasicPay: 90000 },
    { designationId: 'DESIG-04', title: 'Software Engineer', grade: 'G2', minBasicPay: 28000, maxBasicPay: 60000 },
    { designationId: 'DESIG-05', title: 'Financial Analyst', grade: 'G3', minBasicPay: 35000, maxBasicPay: 75000 },
    { designationId: 'DESIG-06', title: 'Product Designer', grade: 'G3', minBasicPay: 38000, maxBasicPay: 80000 },
  ];

  const desigMap = new Map<string, typeof Designation.prototype>();
  for (const spec of desigSpecs) {
    const doc = await Designation.findOneAndUpdate(
      { designationId: spec.designationId },
      { $setOnInsert: { ...spec, titleNormalized: spec.title.toLowerCase() } },
      { upsert: true, new: true }
    );
    desigMap.set(spec.designationId, doc);
  }

  // 3. Employees (10) — insert managers first, then link reports
  const empSpecs = [
    {
      employeeId: 'EMP-1001',
      firstName: 'Priya',
      lastName: 'Nair',
      gender: 'Female' as const,
      email: 'admin@ems.local',
      dateOfBirth: new Date('1987-04-12'),
      dateOfJoining: new Date('2023-01-15'),
      status: 'Active' as const,
      deptCode: 'DEPT-02',
      desigCode: 'DESIG-01',
      managerCode: null,
      phoneNumbers: [
        { label: 'Mobile', number: '9845011201', isPrimary: true },
        { label: 'Work', number: '8041239001', isPrimary: false },
      ],
      avatarUrl: AVATAR_ADMIN,
      address: 'Indiranagar, Bengaluru',
    },
    {
      employeeId: 'EMP-1002',
      firstName: 'Vikram',
      lastName: 'Rao',
      gender: 'Male' as const,
      email: 'manager@ems.local',
      dateOfBirth: new Date('1989-08-23'),
      dateOfJoining: new Date('2023-02-01'),
      status: 'Active' as const,
      deptCode: 'DEPT-01',
      desigCode: 'DESIG-02',
      managerCode: 'EMP-1001',
      phoneNumbers: [
        { label: 'Mobile', number: '9845011202', isPrimary: true },
        { label: 'Emergency', number: '9845099202', isPrimary: false },
      ],
      avatarUrl: AVATAR_MANAGER,
      address: 'Koramangala, Bengaluru',
    },
    {
      employeeId: 'EMP-1003',
      firstName: 'Arjun',
      lastName: 'Mehta',
      gender: 'Male' as const,
      email: 'arjun.mehta@ems.local',
      dateOfBirth: new Date('1991-11-05'),
      dateOfJoining: new Date('2023-03-10'),
      status: 'Active' as const,
      deptCode: 'DEPT-03',
      desigCode: 'DESIG-05',
      managerCode: 'EMP-1001',
      phoneNumbers: [
        { label: 'Mobile', number: '9820112203', isPrimary: true },
        { label: 'Home', number: '2226451203', isPrimary: false },
      ],
      avatarUrl: AVATAR_EMP_MALE,
      address: 'Bandra West, Mumbai',
    },
    {
      employeeId: 'EMP-1004',
      firstName: 'Ananya',
      lastName: 'Sharma',
      gender: 'Female' as const,
      email: 'employee@ems.local',
      dateOfBirth: new Date('1994-06-19'),
      dateOfJoining: new Date('2023-04-05'),
      status: 'Active' as const,
      deptCode: 'DEPT-01',
      desigCode: 'DESIG-03',
      managerCode: 'EMP-1002',
      phoneNumbers: [
        { label: 'Mobile', number: '9900112204', isPrimary: true },
        { label: 'Work', number: '8041239004', isPrimary: false },
      ],
      avatarUrl: AVATAR_EMP_FEMALE,
      address: 'HSR Layout, Bengaluru',
    },
    {
      employeeId: 'EMP-1005',
      firstName: 'Karthik',
      lastName: 'Subramanian',
      gender: 'Male' as const,
      email: 'karthik.s@ems.local',
      dateOfBirth: new Date('1995-02-28'),
      dateOfJoining: new Date('2023-06-12'),
      status: 'Active' as const,
      deptCode: 'DEPT-01',
      desigCode: 'DESIG-04',
      managerCode: 'EMP-1002',
      phoneNumbers: [
        { label: 'Mobile', number: '9840112205', isPrimary: true },
      ],
      avatarUrl: '',
      address: 'Adyar, Chennai',
    },
    {
      employeeId: 'EMP-1006',
      firstName: 'Meera',
      lastName: 'Krishnan',
      gender: 'Female' as const,
      email: 'meera.k@ems.local',
      dateOfBirth: new Date('1993-09-14'),
      dateOfJoining: new Date('2023-07-18'),
      status: 'Active' as const,
      deptCode: 'DEPT-04',
      desigCode: 'DESIG-06',
      managerCode: 'EMP-1001',
      phoneNumbers: [
        { label: 'Mobile', number: '9701112206', isPrimary: true },
        { label: 'Work', number: '4041239006', isPrimary: false },
      ],
      avatarUrl: '',
      address: 'Jubilee Hills, Hyderabad',
    },
    {
      employeeId: 'EMP-1007',
      firstName: 'Rohan',
      lastName: 'Deshmukh',
      gender: 'Male' as const,
      email: 'rohan.d@ems.local',
      dateOfBirth: new Date('1992-12-03'),
      dateOfJoining: new Date('2023-09-01'),
      status: 'Active' as const,
      deptCode: 'DEPT-01',
      desigCode: 'DESIG-03',
      managerCode: 'EMP-1002',
      phoneNumbers: [
        { label: 'Mobile', number: '9880112207', isPrimary: true },
        { label: 'Emergency', number: '9880199207', isPrimary: false },
      ],
      avatarUrl: '',
      address: 'Whitefield, Bengaluru',
    },
    {
      employeeId: 'EMP-1008',
      firstName: 'Divya',
      lastName: 'Menon',
      gender: 'Female' as const,
      email: 'divya.menon@ems.local',
      dateOfBirth: new Date('1996-01-21'),
      dateOfJoining: new Date('2024-01-08'),
      status: 'Active' as const,
      deptCode: 'DEPT-05',
      desigCode: 'DESIG-04',
      managerCode: 'EMP-1001',
      phoneNumbers: [
        { label: 'Mobile', number: '9841112208', isPrimary: true },
      ],
      avatarUrl: '',
      address: 'OMR, Chennai',
    },
    {
      employeeId: 'EMP-1009',
      firstName: 'Siddharth',
      lastName: 'Verma',
      gender: 'Male' as const,
      email: 'siddharth.v@ems.local',
      dateOfBirth: new Date('1994-05-11'),
      dateOfJoining: new Date('2024-03-04'),
      status: 'Active' as const,
      deptCode: 'DEPT-03',
      desigCode: 'DESIG-05',
      managerCode: 'EMP-1003',
      phoneNumbers: [
        { label: 'Mobile', number: '9820112209', isPrimary: true },
        { label: 'Work', number: '2226451209', isPrimary: false },
      ],
      avatarUrl: '',
      address: 'Powai, Mumbai',
    },
    {
      employeeId: 'EMP-1010',
      firstName: 'Neha',
      lastName: 'Kulkarni',
      gender: 'Female' as const,
      email: 'neha.k@ems.local',
      dateOfBirth: new Date('1992-07-07'),
      dateOfJoining: new Date('2023-05-22'),
      status: 'Inactive' as const,
      deptCode: 'DEPT-04',
      desigCode: 'DESIG-06',
      managerCode: 'EMP-1001',
      phoneNumbers: [
        { label: 'Mobile', number: '9866112210', isPrimary: true },
      ],
      avatarUrl: '',
      address: 'Gachibowli, Hyderabad',
    },
  ];

  const empMap = new Map<string, typeof Employee.prototype>();
  for (const spec of empSpecs) {
    const dept = deptMap.get(spec.deptCode)!;
    const desig = desigMap.get(spec.desigCode)!;
    const manager = spec.managerCode ? empMap.get(spec.managerCode) ?? null : null;

    const doc = await Employee.findOneAndUpdate(
      { employeeId: spec.employeeId },
      {
        $setOnInsert: {
          employeeId: spec.employeeId,
          firstName: spec.firstName,
          lastName: spec.lastName,
          gender: spec.gender,
          email: spec.email,
          dateOfBirth: spec.dateOfBirth,
          dateOfJoining: spec.dateOfJoining,
          status: spec.status,
          department: dept._id,
          designation: desig._id,
          manager: manager ? manager._id : null,
          phoneNumbers: spec.phoneNumbers,
          avatarUrl: spec.avatarUrl,
          address: spec.address,
        },
      },
      { upsert: true, new: true }
    );
    empMap.set(spec.employeeId, doc);
  }

  // 4. Salaries (12 records: 10 current + 2 historical revisions)
  const salarySpecs = [
    { salaryId: 'SAL-1001', empCode: 'EMP-1001', basicPay: 95000, hra: 28500, specialAllowance: 18500, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'Annual Executive Appraisal' },
    { salaryId: 'SAL-1002-OLD', empCode: 'EMP-1002', basicPay: 78000, hra: 23400, specialAllowance: 12000, effectiveFrom: new Date('2024-04-01'), isCurrent: false, revisionNote: 'Initial Engineering Manager Band' },
    { salaryId: 'SAL-1002', empCode: 'EMP-1002', basicPay: 88000, hra: 26400, specialAllowance: 15600, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'FY25 Leadership Merit Revision' },
    { salaryId: 'SAL-1003', empCode: 'EMP-1003', basicPay: 58000, hra: 17400, specialAllowance: 9600, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'FY25 Appraisal' },
    { salaryId: 'SAL-1004-OLD', empCode: 'EMP-1004', basicPay: 56000, hra: 16800, specialAllowance: 8200, effectiveFrom: new Date('2024-04-01'), isCurrent: false, revisionNote: 'Senior Promotion Adjustment' },
    { salaryId: 'SAL-1004', empCode: 'EMP-1004', basicPay: 66000, hra: 19800, specialAllowance: 11200, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'FY25 Performance Merit' },
    { salaryId: 'SAL-1005', empCode: 'EMP-1005', basicPay: 38000, hra: 11400, specialAllowance: 5600, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'Annual Increment' },
    { salaryId: 'SAL-1006', empCode: 'EMP-1006', basicPay: 54000, hra: 16200, specialAllowance: 8800, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'FY25 Design Band Adjustment' },
    { salaryId: 'SAL-1007', empCode: 'EMP-1007', basicPay: 62000, hra: 18600, specialAllowance: 9400, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'Annual Appraisal' },
    { salaryId: 'SAL-1008', empCode: 'EMP-1008', basicPay: 34000, hra: 10200, specialAllowance: 4800, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'Standard Revision' },
    { salaryId: 'SAL-1009', empCode: 'EMP-1009', basicPay: 48000, hra: 14400, specialAllowance: 7600, effectiveFrom: new Date('2025-04-01'), isCurrent: true, revisionNote: 'FY25 Finance Band' },
    { salaryId: 'SAL-1010', empCode: 'EMP-1010', basicPay: 44000, hra: 13200, specialAllowance: 5800, effectiveFrom: new Date('2024-04-01'), isCurrent: true, revisionNote: 'Final Recorded Structure' },
  ];

  const currentSalaryMap = new Map<string, typeof Salary.prototype>();
  for (const spec of salarySpecs) {
    const emp = empMap.get(spec.empCode)!;
    const totalSalary = spec.basicPay + spec.hra + spec.specialAllowance;
    const doc = await Salary.findOneAndUpdate(
      { salaryId: spec.salaryId },
      {
        $setOnInsert: {
          salaryId: spec.salaryId,
          employee: emp._id,
          basicPay: spec.basicPay,
          hra: spec.hra,
          specialAllowance: spec.specialAllowance,
          totalSalary,
          effectiveFrom: spec.effectiveFrom,
          isCurrent: spec.isCurrent,
          revisionNote: spec.revisionNote,
        },
      },
      { upsert: true, new: true }
    );
    if (spec.isCurrent) {
      currentSalaryMap.set(spec.empCode, doc);
    }
  }

  // 5. Attendance (past 5 days including today for all 9 active employees)
  const todayUtc = normalizeUtcDate(new Date());
  const activeEmpCodes = ['EMP-1001', 'EMP-1002', 'EMP-1003', 'EMP-1004', 'EMP-1005', 'EMP-1006', 'EMP-1007', 'EMP-1008', 'EMP-1009'];
  let attCounter = 1001;

  for (let dayOffset = 4; dayOffset >= 0; dayOffset--) {
    const date = new Date(todayUtc.getTime() - dayOffset * 86400000);
    const dateTag = date.toISOString().slice(0, 10).replace(/-/g, '');
    for (let i = 0; i < activeEmpCodes.length; i++) {
      const code = activeEmpCodes[i];
      const emp = empMap.get(code)!;

      let status: 'Present' | 'Absent' | 'Half Day' | 'On Leave' = 'Present';
      let checkInTime = '09:05';
      let checkOutTime = '18:10';
      let remarks = '';

      if (dayOffset === 0 && i === 7) {
        status = 'Absent';
        checkInTime = '';
        checkOutTime = '';
        remarks = 'Unplanned absence';
      } else if (dayOffset === 0 && i === 6) {
        status = 'On Leave';
        checkInTime = '';
        checkOutTime = '';
        remarks = 'Approved sick leave';
      } else if (dayOffset === 1 && i === 4) {
        status = 'Half Day';
        checkInTime = '09:15';
        checkOutTime = '13:30';
        remarks = 'Afternoon personal errand';
      } else if (dayOffset === 2 && i === 5) {
        status = 'On Leave';
        checkInTime = '';
        checkOutTime = '';
        remarks = 'Casual leave';
      } else if (dayOffset === 3 && i === 8) {
        status = 'Absent';
        checkInTime = '';
        checkOutTime = '';
        remarks = 'Sick intimation delayed';
      } else if (dayOffset === 4 && i === 3) {
        status = 'Half Day';
        checkInTime = '09:00';
        checkOutTime = '13:15';
        remarks = 'Dental appointment';
      }

      const attendanceId = `ATT-${dateTag}-${code.slice(-4)}`;
      attCounter++;

      await Attendance.findOneAndUpdate(
        { employee: emp._id, attendanceDate: date },
        {
          $setOnInsert: {
            attendanceId,
            employee: emp._id,
            attendanceDate: date,
            checkInTime,
            checkOutTime,
            status,
            remarks,
          },
        },
        { upsert: true, new: true }
      );
    }
  }
  void attCounter;

  // 6. Leave Records (7 realistic records)
  const addDays = (base: Date, days: number) => new Date(base.getTime() + days * 86400000);
  const leaveSpecs = [
    { leaveId: 'LV-1001', empCode: 'EMP-1004', leaveType: 'Casual' as const, fromDate: addDays(todayUtc, 5), toDate: addDays(todayUtc, 6), reason: 'Family travel to Pune', status: 'Pending' as const, reviewedBy: null },
    { leaveId: 'LV-1002', empCode: 'EMP-1005', leaveType: 'Sick' as const, fromDate: addDays(todayUtc, 2), toDate: addDays(todayUtc, 3), reason: 'Seasonal fever and rest', status: 'Pending' as const, reviewedBy: null },
    { leaveId: 'LV-1003', empCode: 'EMP-1006', leaveType: 'Earned' as const, fromDate: addDays(todayUtc, 12), toDate: addDays(todayUtc, 16), reason: 'Planned annual vacation', status: 'Pending' as const, reviewedBy: null },
    { leaveId: 'LV-1004', empCode: 'EMP-1007', leaveType: 'Sick' as const, fromDate: addDays(todayUtc, -1), toDate: todayUtc, reason: 'Migraine recovery', status: 'Approved' as const, reviewedBy: 'EMP-1002' },
    { leaveId: 'LV-1005', empCode: 'EMP-1008', leaveType: 'Loss of Pay' as const, fromDate: addDays(todayUtc, -14), toDate: addDays(todayUtc, -13), reason: 'Urgent personal relocation', status: 'Approved' as const, reviewedBy: 'EMP-1001' },
    { leaveId: 'LV-1006', empCode: 'EMP-1009', leaveType: 'Casual' as const, fromDate: addDays(todayUtc, -20), toDate: addDays(todayUtc, -18), reason: 'Extended weekend trip', status: 'Rejected' as const, reviewedBy: 'EMP-1003' },
    { leaveId: 'LV-1007', empCode: 'EMP-1003', leaveType: 'Earned' as const, fromDate: addDays(todayUtc, -30), toDate: addDays(todayUtc, -27), reason: 'Annual family break', status: 'Approved' as const, reviewedBy: 'EMP-1001' },
  ];

  for (const spec of leaveSpecs) {
    const emp = empMap.get(spec.empCode)!;
    const reviewer = spec.reviewedBy ? empMap.get(spec.reviewedBy) : null;
    const totalDays = Math.floor((spec.toDate.getTime() - spec.fromDate.getTime()) / 86400000) + 1;
    await LeaveRecord.findOneAndUpdate(
      { leaveId: spec.leaveId },
      {
        $setOnInsert: {
          leaveId: spec.leaveId,
          employee: emp._id,
          leaveType: spec.leaveType,
          fromDate: spec.fromDate,
          toDate: spec.toDate,
          totalDays,
          reason: spec.reason,
          status: spec.status,
          appliedDate: addDays(spec.fromDate, -3),
          reviewedBy: reviewer ? reviewer._id : null,
          reviewedAt: reviewer ? addDays(spec.fromDate, -1) : null,
          reviewNote: reviewer ? (spec.status === 'Approved' ? 'Approved by supervisor' : 'Peak quarter closing period') : '',
        },
      },
      { upsert: true, new: true }
    );
  }

  // 7. Payroll Records (6 months of historical payroll for active employees using exact formula)
  const now = new Date();
  for (let monthOffset = 5; monthOffset >= 0; monthOffset--) {
    const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthOffset, 1));
    const payMonth = target.getUTCMonth() + 1;
    const payYear = target.getUTCFullYear();
    const workingDays = 22;
    const paidDate = new Date(Date.UTC(payYear, payMonth - 1, 28));

    // On historical months generate for all 9 active; on current month generate for first 6 so admins can still test generating remaining
    const list = monthOffset === 0 ? activeEmpCodes.slice(0, 6) : activeEmpCodes;

    for (const empCode of list) {
      const emp = empMap.get(empCode)!;
      const sal = currentSalaryMap.get(empCode)!;
      const unpaidLeaveDays =
        (empCode === 'EMP-1008' && monthOffset === 1) ? 2 :
        (empCode === 'EMP-1005' && monthOffset === 2) ? 1 :
        (empCode === 'EMP-1009' && monthOffset === 3) ? 1 : 0;

      const calc = calculatePayroll({
        basicPay: sal.basicPay,
        hra: sal.hra,
        specialAllowance: sal.specialAllowance,
        workingDays,
        unpaidLeaveDays,
      });

      const payrollId = `PAY-${payYear}${String(payMonth).padStart(2, '0')}-${empCode.slice(-4)}`;
      await Payroll.findOneAndUpdate(
        { salary: sal._id, payMonth, payYear },
        {
          $setOnInsert: {
            payrollId,
            salary: sal._id,
            employee: emp._id,
            payMonth,
            payYear,
            workingDays,
            daysPresent: calc.daysPresent,
            unpaidLeaveDays,
            basicPaySnapshot: sal.basicPay,
            hraSnapshot: sal.hra,
            specialAllowanceSnapshot: sal.specialAllowance,
            grossPay: calc.grossPay,
            pfDeduction: calc.pfDeduction,
            taxDeduction: calc.taxDeduction,
            netPay: calc.netPay,
            paidDate,
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  // 8. Users (3 seeded role accounts: Admin/HR, Manager, Employee)
  const seedPassword = process.env.SEED_DEFAULT_PASSWORD?.trim() || 'EmsPass@2026';
  const passwordHash = await bcrypt.hash(seedPassword, 10);

  const userSpecs = [
    { name: 'Priya Nair', email: 'admin@ems.local', role: 'Admin' as const, empCode: 'EMP-1001' },
    { name: 'Vikram Rao', email: 'manager@ems.local', role: 'Manager' as const, empCode: 'EMP-1002' },
    { name: 'Ananya Sharma', email: 'employee@ems.local', role: 'Employee' as const, empCode: 'EMP-1004' },
  ];

  for (const spec of userSpecs) {
    const emp = empMap.get(spec.empCode)!;
    await User.findOneAndUpdate(
      { email: spec.email },
      {
        $setOnInsert: {
          name: spec.name,
          email: spec.email,
          passwordHash,
          role: spec.role,
          employee: emp._id,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
  }

  console.log('[Seed] Completed: 5 departments, 6 designations, 10 employees, 12 salaries, attendance, 7 leaves, 6 months payroll, 3 users.');
}
