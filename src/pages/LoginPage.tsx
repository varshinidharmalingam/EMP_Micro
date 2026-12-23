import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/format';

const LOGIN_VISUAL = '/src/assets/images/login_editorial_workspace_1798007466514.jpg';

const SAMPLE_ROLES = [
  { role: 'Admin / HR', email: 'admin@ems.local' },
  { role: 'Manager', email: 'manager@ems.local' },
  { role: 'Employee', email: 'employee@ems.local' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@ems.local');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!email.trim() || !password) {
      setFormError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      success(`Welcome back, ${user.name}.`);
      navigate('/');
    } catch (err) {
      const msg = getErrorMessage(err);
      setFormError(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-canvas">
      {/* Left Architectural Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#24104A] overflow-hidden items-stretch">
        {!imgFailed ? (
          <img
            src={LOGIN_VISUAL}
            alt="Minimalist lavender and white executive workspace"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#1C0A3B]/90 via-[#24104A]/45 to-[#24104A]/20" />
        <div className="relative z-10 flex flex-col justify-between p-10 xl:p-14 w-full text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center">
              <span className="font-display font-bold text-sm">EM</span>
            </div>
            <span className="font-display font-semibold text-base tracking-tight">
              Employee Management System
            </span>
          </div>

          <div className="max-w-md">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold leading-tight tracking-tight text-white">
              One workspace for your people, attendance, and payroll.
            </h1>
            <p className="mt-4 text-sm xl:text-base text-violet-100/85 leading-relaxed">
              Manage departments, designations, employee records, salary revisions, leave approvals, and automated monthly payslips from a single MongoDB-backed platform.
            </p>
            <div className="mt-8 pt-6 border-t border-white/20 flex items-center gap-5 text-xs text-violet-100/80">
              <span>Role-Based Access</span>
              <span aria-hidden="true">·</span>
              <span>Automated Payroll</span>
              <span aria-hidden="true">·</span>
              <span>PDF Payslips</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-white">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-8 h-8 rounded-lg bg-brand text-white flex items-center justify-center">
              <span className="font-display font-bold text-xs">EM</span>
            </div>
            <span className="font-display font-semibold text-base text-ink">
              Employee Management System
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
              Sign in
            </h2>
            <p className="text-sm text-ink-muted mt-2">
              Enter your work credentials to access the dashboard.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-ink-secondary mb-1.5">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-line-strong bg-white text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-ink-secondary mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-lg border border-line-strong bg-white text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink p-1 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? 'Signing in…' : 'Sign in to Dashboard'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Role Account Selector */}
          <div className="mt-8 pt-6 border-t border-line">
            <p className="text-xs font-medium text-ink-muted mb-3">
              Select a seeded account email to test role-based access:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {SAMPLE_ROLES.map((item) => (
                <button
                  key={item.email}
                  type="button"
                  onClick={() => setEmail(item.email)}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors text-center whitespace-nowrap ${
                    email === item.email
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-line bg-canvas text-ink-secondary hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {item.role}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-muted leading-relaxed">
              Default development password is <span className="font-mono text-ink">EmsPass@2026</span> unless overridden by <span className="font-mono">SEED_DEFAULT_PASSWORD</span>. Change it after signing in or via <span className="font-medium">My Profile</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
