import React, { useState } from 'react';
import { ShieldAlert, LogIn, KeyRound, Loader2, UserPlus, CheckCircle, ArrowLeft } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { setRefreshToken } from '../db/base44BaaS';
import { LeadYardLogo } from '../components/LeadYardLogo';

interface LoginProps {
  onLoginSuccess: (accessToken: string, user: { id: string; tenant_id: string; full_name: string; role: string }) => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [orgName, setOrgName] = useState('');
  const [fullName, setFullName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [totpToken, setTotpToken] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password states
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'forgot') {
        // Step 1: Request 15-minute reset token
        const requestRes = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ employee_id: forgotIdentifier }),
        });
        const reqData = await requestRes.json();
        if (!requestRes.ok) throw new Error(reqData.error || 'Password reset request failed');

        // Step 2: Confirm password update using issued token
        const resetRes = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: reqData.resetToken, new_password: forgotNewPassword }),
        });
        const resetData = await resetRes.json();
        if (!resetRes.ok) throw new Error(resetData.error || 'Password update failed');

        setSuccessMsg('Password updated successfully! You may now sign in with your new password.');
        setEmployeeId(forgotIdentifier);
        setPassword(forgotNewPassword);
        setMode('login');
        setLoading(false);
        return;
      }

      const endpoint = mode === 'signup' ? `${API_BASE_URL}/api/auth/register` : `${API_BASE_URL}/api/auth/login`;
      const bodyPayload = mode === 'signup'
        ? { org_name: orgName, full_name: fullName, employee_id: employeeId, password }
        : { employee_id: employeeId, password, totp_token: mfaRequired ? totpToken : undefined };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(bodyPayload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      if (data.mfa_required) {
        setMfaRequired(true);
        setLoading(false);
      } else {
        // Store refresh token in localStorage for cross-domain session persistence
        if (data.refreshToken) {
          setRefreshToken(data.refreshToken);
        }
        onLoginSuccess(data.accessToken, data.user);
      }
    } catch (err: any) {
      setError(err.message || 'Connection failed. Please check network or deployment.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-6 relative overflow-hidden font-sans selection:bg-brandPrimary selection:text-white">
      {/* Decorative Blur Orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-violet-400/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-violet-300/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md bg-white border border-violet-200 rounded-[32px] shadow-xl shadow-violet-100/50 p-10 space-y-7 relative z-10 transition-all duration-300 hover:shadow-violet-200/60">
        <div className="text-center space-y-4 flex flex-col items-center">
          <LeadYardLogo variant="square" darkMode={false} size={48} />
          <div>
            <h1 className="text-2xl font-serif font-bold text-midnightOnyx tracking-wide">
              {mode === 'login' ? 'LeadYard by Ramansh Ventures' : mode === 'signup' ? 'Create Organization Workspace' : 'Reset Password'}
            </h1>
            <p className="text-xs text-steelGray">
              {mode === 'login'
                ? 'Enter your Email ID or Employee ID to access your workspace'
                : mode === 'signup'
                ? 'Set up your company CRM workspace and admin account'
                : 'Enter your registered Email / Employee ID to update password'}
            </p>
          </div>
          <div className="p-3 bg-violet-50 border border-violet-200 rounded-2xl text-center text-[10px] text-brandPrimary font-mono font-bold tracking-wider uppercase">
            🛡️ Zero-Leakage Data Fortress • Hot-Lead Screen Freeze (Zero Missed Followups)
          </div>
        </div>

        {/* Tab Toggle: Sign In vs Sign Up vs Forgot */}
        {mode !== 'forgot' ? (
          <div className="grid grid-cols-2 p-1 bg-violet-50 border border-violet-200 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); setSuccessMsg(null); }}
              className={`py-2 rounded-lg transition-all text-center ${
                mode === 'login' ? 'bg-brandPrimary text-white shadow-md' : 'text-steelGray hover:text-midnightOnyx'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(null); setSuccessMsg(null); }}
              className={`py-2 rounded-lg transition-all text-center ${
                mode === 'signup' ? 'bg-brandPrimary text-white shadow-md' : 'text-steelGray hover:text-midnightOnyx'
              }`}
            >
              Sign Up (New Org)
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); setSuccessMsg(null); }}
            className="flex items-center space-x-1.5 text-xs text-brandPrimary hover:text-violet-700 font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </button>
        )}

        {successMsg && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-2xl flex items-start space-x-3 text-green-800">
            <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs font-semibold leading-relaxed">{successMsg}</div>
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start space-x-3 text-red-700">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs font-semibold leading-relaxed">{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'forgot' ? (
            <>
              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Email ID / Employee ID
                </label>
                <input
                  type="text"
                  required
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  placeholder="e.g. admin@isbm.com or EMP-001"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  New Password (Min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>
            </>
          ) : mode === 'signup' ? (
            <>
              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Company / Organization Name
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g. ISBM University"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Full Name (Founder / Admin)
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ram"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Admin Email ID / Employee ID
                </label>
                <input
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="e.g. admin@isbm.com or EMP-1083"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Email ID / Employee ID
                </label>
                <input
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="e.g. admin@isbm.com or EMP-001"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">Password</label>
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setError(null); setSuccessMsg(null); }}
                    className="text-[10px] font-mono text-brandPrimary hover:text-violet-700 font-semibold cursor-pointer underline underline-offset-2"
                  >
                    Forgot Password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-3.5 px-4 text-sm text-midnightOnyx placeholder:text-steelGray/50 transition-all"
                />
              </div>

              {/* Demo Credential Helper Hint */}
              <div className="p-2.5 bg-violet-50 border border-violet-200 rounded-xl text-[10px] text-steelGray font-mono flex items-center justify-between">
                <span>Demo Password for EMP-001:</span>
                <code className="text-brandPrimary font-bold bg-violet-100 px-2 py-0.5 rounded border border-violet-200">password123</code>
              </div>
            </>
          )}

          {mfaRequired && mode === 'login' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-violet-50 border border-violet-200 rounded-2xl flex items-start space-x-3 text-brandPrimary">
                <KeyRound className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  Multi-Factor Authentication (MFA) is enabled for this account. Please enter the verification code from your authenticator app.
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">6-Digit Verification Code</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={totpToken}
                  onChange={(e) => setTotpToken(e.target.value)}
                  placeholder="000000"
                  className="w-full text-center tracking-[12px] bg-violet-50/60 border border-violet-200 focus:border-brandPrimary focus:ring-1 focus:ring-brandPrimary outline-none rounded-xl py-4 text-xl text-midnightOnyx placeholder:text-steelGray/30 transition-all font-mono"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-brandPrimary hover:bg-brandPrimary/90 disabled:bg-brandPrimary/40 text-white text-sm font-bold rounded-2xl shadow-lg shadow-brandPrimary/20 transition-all flex items-center justify-center space-x-2 border border-violet-400/20 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'forgot' ? (
              <>
                <span>Update Password & Return to Login</span>
                <KeyRound className="w-4 h-4" />
              </>
            ) : mode === 'signup' ? (
              <>
                <span>Register Workspace & Sign In</span>
                <UserPlus className="w-4 h-4" />
              </>
            ) : (
              <>
                <span>{mfaRequired ? 'Verify & Authenticate' : 'Sign In'}</span>
                <LogIn className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
