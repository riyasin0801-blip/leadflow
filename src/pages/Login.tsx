import React, { useState } from 'react';
import { ShieldAlert, LogIn, KeyRound, Loader2, UserPlus } from 'lucide-react';
import { API_BASE_URL } from '../config';

interface LoginProps {
  onLoginSuccess: (accessToken: string, user: { id: string; tenant_id: string; full_name: string; role: string }) => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [orgName, setOrgName] = useState('');
  const [fullName, setFullName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [totpToken, setTotpToken] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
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
        onLoginSuccess(data.accessToken, data.user);
      }
    } catch (err: any) {
      setError(err.message || 'Connection failed. Please check network or deployment.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-tr from-midnightOnyx via-deepCharcoal to-midnightOnyx flex items-center justify-center p-6 relative overflow-hidden font-sans selection:bg-deepEmerald selection:text-white">
      {/* Decorative Blur Orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-deepEmerald/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-blue-500/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md bg-deepCharcoal/40 backdrop-blur-xl border border-platinumSilver/10 rounded-[32px] shadow-2xl p-10 space-y-8 relative z-10 transition-all duration-300 hover:shadow-deepEmerald/5">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-deepEmerald flex items-center justify-center font-serif text-3xl font-bold text-softLinen shadow-lg shadow-deepEmerald/20 border border-emerald-500/20">
            LF
          </div>
          <div>
            <h1 className="text-2xl font-serif font-bold text-softLinen tracking-wide">
              {mode === 'login' ? 'Welcome to LeadFlow' : 'Create Organization Workspace'}
            </h1>
            <p className="text-xs text-steelGray">
              {mode === 'login'
                ? 'Enter your details to access your secure CRM workspace'
                : 'Set up your company CRM workspace and admin account'}
            </p>
          </div>
        </div>

        {/* Tab Toggle: Sign In vs Sign Up */}
        <div className="grid grid-cols-2 p-1 bg-black/40 border border-platinumSilver/10 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`py-2 rounded-lg transition-all text-center ${
              mode === 'login' ? 'bg-deepEmerald text-white shadow-md' : 'text-steelGray hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(null); }}
            className={`py-2 rounded-lg transition-all text-center ${
              mode === 'signup' ? 'bg-deepEmerald text-white shadow-md' : 'text-steelGray hover:text-white'
            }`}
          >
            Sign Up (New Org)
          </button>
        </div>

        {error && (
          <div className="p-4 bg-red-950/20 border border-red-500/20 rounded-2xl flex items-start space-x-3 text-red-200">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs font-semibold leading-relaxed">{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {mode === 'signup' && (
            <>
              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Company / Organization Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. Acme Corp"
                    className="w-full bg-black/30 border border-platinumSilver/10 focus:border-deepEmerald focus:ring-1 focus:ring-deepEmerald outline-none rounded-xl py-3.5 px-4 text-sm text-softLinen placeholder:text-steelGray/50 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">
                  Full Name (Admin)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full bg-black/30 border border-platinumSilver/10 focus:border-deepEmerald focus:ring-1 focus:ring-deepEmerald outline-none rounded-xl py-3.5 px-4 text-sm text-softLinen placeholder:text-steelGray/50 transition-all"
                  />
                </div>
              </div>
            </>
          )}

          {!mfaRequired ? (
            <>
              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">Employee ID</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="e.g. EMP-001"
                    className="w-full bg-black/30 border border-platinumSilver/10 focus:border-deepEmerald focus:ring-1 focus:ring-deepEmerald outline-none rounded-xl py-3.5 px-4 text-sm text-softLinen placeholder:text-steelGray/50 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-mono font-semibold uppercase tracking-widest text-steelGray block">Password</label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-black/30 border border-platinumSilver/10 focus:border-deepEmerald focus:ring-1 focus:ring-deepEmerald outline-none rounded-xl py-3.5 px-4 text-sm text-softLinen placeholder:text-steelGray/50 transition-all"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-deepEmerald/5 border border-deepEmerald/20 rounded-2xl flex items-start space-x-3 text-emerald-300">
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
                  className="w-full text-center tracking-[12px] bg-black/30 border border-platinumSilver/10 focus:border-deepEmerald focus:ring-1 focus:ring-deepEmerald outline-none rounded-xl py-4 text-xl text-softLinen placeholder:text-steelGray/30 transition-all font-mono"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-deepEmerald hover:bg-deepEmerald/90 disabled:bg-deepEmerald/40 text-softLinen text-sm font-bold rounded-2xl shadow-lg shadow-deepEmerald/10 transition-all flex items-center justify-center space-x-2 border border-emerald-500/10 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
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
