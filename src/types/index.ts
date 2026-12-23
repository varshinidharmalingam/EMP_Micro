export type UserRole = 'Admin' | 'Manager' | 'Employee';

export interface Department {
  _id: string;
  departmentId: string;
  name: string;
  location: string;
  description?: string;
  createdDate: string;
  employeeCount?: number;
}

export interface Designation {
  _id: string;
  designationId: string;
  title: string;
  grade: string;
  minBasicPay: number;
  maxBasicPay: number;
  employeeCount?: number;
}

export interface PhoneNumber {
  _id?: string;
  label: 'Mobile' | 'Work' | 'Home' | 'Emergency';
  number: string;
  isPrimary?: boolean;
}

export interface Employee {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  gender: 'Male' | 'Female' | 'Other';
  email: string;
  dateOfBirth: string;
  dateOfJoining: string;
  status: 'Active' | 'Inactive';
  department: Department | string;
  designation: Designation | string;
  manager?: Pick<Employee, '_id' | 'employeeId' | 'firstName' | 'lastName' | 'email'> | string | null;
  phoneNumbers: PhoneNumber[];
  avatarUrl?: string;
  address?: string;
}

export interface Salary {
  _id: string;
  salaryId: string;
  employee: Employee;
  basicPay: number;
  hra: number;
  specialAllowance: number;
  totalSalary: number;
  effectiveFrom: string;
  isCurrent: boolean;
  revisionNote?: string;
}

export interface Attendance {
  _id: string;
  attendanceId: string;
  employee: Employee;
  attendanceDate: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: 'Present' | 'Absent' | 'Half Day' | 'On Leave';
  remarks?: string;
}

export interface LeaveRecord {
  _id: string;
  leaveId: string;
  employee: Employee;
  leaveType: 'Casual' | 'Sick' | 'Earned' | 'Loss of Pay';
  fromDate: string;
  toDate: string;
  totalDays: number;
  reason?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  appliedDate: string;
  reviewedBy?: { _id: string; employeeId: string; firstName: string; lastName: string } | null;
  reviewedAt?: string | null;
  reviewNote?: string;
}

export interface Payroll {
  _id: string;
  payrollId: string;
  salary: Salary | string;
  employee: Employee;
  payMonth: number;
  payYear: number;
  workingDays: number;
  daysPresent: number;
  unpaidLeaveDays: number;
  basicPaySnapshot: number;
  hraSnapshot: number;
  specialAllowanceSnapshot: number;
  grossPay: number;
  pfDeduction: number;
  taxDeduction: number;
  netPay: number;
  paidDate: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt?: string | null;
  employee: Employee | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
