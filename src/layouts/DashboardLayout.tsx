import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Briefcase,
  Users,
  Wallet,
  CalendarCheck,
  CalendarClock,
  ReceiptText,
  UserCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { useToast } from '../context/ToastContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'Admin' | 'Manager' | 'Employee'>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['Admin', 'Manager', 'Employee'] },
  { to: '/departments', label: 'Departments', icon: Building2, roles: ['Admin', 'Manager'] },
  { to: '/designations', label: 'Designations', icon: Briefcase, roles: ['Admin', 'Manager'] },
  { to: '/employees', label: 'Employees', icon: Users, roles: ['Admin', 'Manager'] },
  { to: '/salaries', label: 'Salaries', icon: Wallet, roles: ['Admin', 'Employee'] },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck, roles: ['Admin', 'Manager', 'Employee'] },
  { to: '/leaves', label: 'Leave Requests', icon: CalendarClock, roles: ['Admin', 'Manager', 'Employee'] },
  { to: '/payroll', label: 'Payroll', icon: ReceiptText, roles: ['Admin', 'Employee'] },
  { to: '/profile', label: 'My Profile', icon: UserCircle, roles: ['Admin', 'Manager', 'Employee'] },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/departments': 'Departments',
  '/designations': 'Designations',
  '/employees': 'Employees',
  '/salaries': 'Salary Management',
  '/attendance': 'Attendance',
  '/leaves': 'Leave Management',
  '/payroll': 'Payroll & Payslips',
  '/profile': 'My Profile',
};

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  const currentTitle = location.pathname.startsWith('/employees/')
    ? 'Employee Profile'
    : ROUTE_TITLES[location.pathname] ?? 'Overview';

  const handleLogout = async () => {
    await logout();
    success('Signed out successfully.');
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#24104A] text-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-violet-500/30 border border-violet-300/30 flex items-center justify-center shrink-0">
            <span className="font-display font-bold text-sm text-white">EM</span>
          </div>
          <span className="font-display font-semibold text-sm tracking-tight text-white truncate whitespace-nowrap">
            Employee MS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-violet-200 hover:text-white hover:bg-white/10"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label="Main navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-violet-100/80 hover:text-white hover:bg-white/10'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Signed-in user summary + Logout */}
      <div className="p-3 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-lg bg-white/5">
          <Avatar
            src={user?.employee?.avatarUrl}
            firstName={user?.name?.split(' ')[0]}
            lastName={user?.name?.split(' ')[1]}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{user?.name}</p>
            <p className="text-xs text-violet-200/80 truncate">{user?.role === 'Admin' ? 'Admin / HR' : user?.role}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-violet-100/85 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden no-print">
          <div
            className="absolute inset-0 bg-[#1C1433]/50 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-[260px] max-w-[82vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-[248px] min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-line px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-ink-muted hidden sm:inline whitespace-nowrap">Employee Management System</span>
              <span className="text-ink-muted/60 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-display font-semibold text-ink truncate whitespace-nowrap">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs font-medium text-ink-muted whitespace-nowrap">
              {user?.email}
            </span>
            <span className="hidden md:inline text-line-strong" aria-hidden="true">·</span>
            <span className="text-xs font-semibold text-brand whitespace-nowrap">
              {user?.role === 'Admin' ? 'Admin / HR' : user?.role}
            </span>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
