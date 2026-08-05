import { useState, useEffect } from 'react';
import { API_BASE_URL } from './config';
import { db, type UserProfile, type Lead, type Tenant, logAudit, refreshCache, isFollowupOverdue, calculateEngagementScore, setAccessToken, setRefreshToken, silentRefresh } from './db/base44BaaS';
import { Sidebar } from './components/Sidebar';
import { Watermark } from './components/Watermark';
import { HotLeadInterrupt } from './components/HotLeadInterrupt';
import { SimulatorPanel } from './components/SimulatorPanel';
import { Dashboard } from './pages/Dashboard';
import { Pipeline } from './pages/Pipeline';
import { AuditLog } from './pages/AuditLog';
import { UserProfileView } from './pages/UserProfileView';
import { Onboarding } from './pages/Onboarding';
import { Knowledge } from './pages/Knowledge';
import { SuperAdmin } from './pages/SuperAdmin';
import { Login } from './pages/Login';
import { ShieldCheck, Plus, ExternalLink, LogOut, Flame } from 'lucide-react';

function App() {
  const [activeOutboundCallLeadId, setActiveOutboundCallLeadId] = useState<string | null>(null);

  // Load initial user profile (profile metadata only — access token is NOT stored here)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
      try {
        return JSON.parse(savedUser);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  // Email verification token handling
  const [verificationStatus, setVerificationStatus] = useState<{ loading: boolean; success: boolean; message: string } | null>(null);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token') || urlParams.get('verify_token');
    if (token && (window.location.pathname.includes('verify-email') || window.location.search.includes('token='))) {
      setVerificationStatus({ loading: true, success: false, message: 'Verifying your email address...' });
      fetch(`${API_BASE_URL}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      })
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setVerificationStatus({
              loading: false,
              success: true,
              message: '🎉 Email Verified! Your company workspace is now activated for full CRM usage.'
            });
          } else {
            setVerificationStatus({
              loading: false,
              success: false,
              message: data.error || 'Verification link expired or invalid.'
            });
          }
        })
        .catch(() => {
          setVerificationStatus({
            loading: false,
            success: false,
            message: 'Failed to verify email. Please try again.'
          });
        });
    }
  }, []);

  // On mount: attempt silent refresh to restore access token from HTTP-only cookie
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    const restoreSession = async () => {
      const savedUser = localStorage.getItem('currentUser');
      const savedToken = localStorage.getItem('accessToken');
      if (savedUser) {
        if (savedToken) {
          setAccessToken(savedToken);
          silentRefresh().catch(() => {});
        } else {
          const refreshed = await silentRefresh();
          if (!refreshed) {
            localStorage.removeItem('currentUser');
            localStorage.removeItem('accessToken');
            setCurrentUser(null);
          }
        }
      }
      setSessionReady(true);
    };
    restoreSession();
  }, []);

  const [activeTab, setActiveTab] = useState<string>(() => {
    if (!currentUser) return 'dashboard';
    return currentUser.role === 'Super Admin' ? 'superadmin' : 'dashboard';
  });

  const [timeOffset, setTimeOffset] = useState<number>(() => db.getTimeOffset());
  const [industryMask, setIndustryMask] = useState<'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it'>('education');
  
  // Normalization and Region Settings
  const [currencySetting, setCurrencySetting] = useState<string>('₹');
  const [regionSetting, setRegionSetting] = useState<'IN' | 'GLOBAL'>('IN');

  // Lead states
  const [leads, setLeads] = useState<Lead[]>([]);
  
  // Hot lead interrupt modal trigger state
  const [activeHotLead, setActiveHotLead] = useState<Lead | null>(null);

  // Sync leads list when DB state updates
  const refreshData = async () => {
    if (!currentUser) return;
    await refreshCache(currentUser.tenant_id, currentUser.id);
    setLeads(db.getLeads());
  };

  useEffect(() => {
    if (currentUser) {
      refreshData();
    }
  }, [timeOffset, currentUser]);

  // Handle hot lead acknowledgment and call disposition save
  const handleHotLeadResolve = (leadId: string, outcome: string, rating: number, comment: string, recordingUrl?: string) => {
    if (!currentUser) return;
    const logs = db.getCallLogs();
    const newCall = {
      id: `call-${Date.now()}`,
      tenant_id: currentUser.tenant_id,
      lead_id: leadId,
      lead_name: activeHotLead?.name || 'Hot Lead',
      user_id: currentUser.id,
      user_name: currentUser.full_name,
      duration: 45,
      outcome,
      rating,
      recording_url: recordingUrl || `https://storage.base44.sh/${currentUser.tenant_id}/calls/rec-hot-${Date.now()}.mp3`,
      ai_summary: `[AI SUMMARY] Outbound Call connected to HOT Lead. Rep disposition: ${outcome}. Summary: ${comment}`,
      created_at: new Date().toISOString()
    };
    db.setCallLogs([newCall, ...logs]);

    // Update Lead in database
    const allLeads = db.getLeads();
    const leadIdx = allLeads.findIndex(l => l.id === leadId);
    if (leadIdx !== -1) {
      const lead = allLeads[leadIdx];
      const commentMsg = `[HOT CALL INTERRUPT CONNECTED] (${outcome}): ${comment}`;
      allLeads[leadIdx] = {
        ...lead,
        owner_id: currentUser.id,
        owner_name: currentUser.full_name,
        status: outcome === 'Closed Won / Onboarded' ? 'closed_won' : outcome === 'Not Interested - Archive' ? 'closed_lost' : 'claimed_p1',
        revenue: outcome === 'Closed Won / Onboarded' ? 250000 : lead.revenue,
        comments: [...lead.comments, commentMsg],
        last_comment: commentMsg,
        utilization_count: lead.utilization_count + 1,
        last_activity_at: new Date().toISOString(),
        claimed_by_history: lead.claimed_by_history.includes(currentUser.id) ? lead.claimed_by_history : [...lead.claimed_by_history, currentUser.id],
        is_blurred: false
      };
      db.setLeads(allLeads);
    }

    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      leadId,
      activeHotLead?.name || 'Hot Lead',
      'hot_lead_disposition_email',
      `TL EMAIL NOTIFICATION: Report dispatched to Team Leader Vikram Mehta (supervisor). Lead: ${activeHotLead?.name || 'Student'}, Scheduled Time: ${activeHotLead?.next_followup}, Outbound Call Resolution: ${outcome}, Recording Attached: ${recordingUrl || 'None'}.`
    );

    setActiveHotLead(null);
    refreshData();
  };

  // Trigger Hot Lead interrupt overlay if scheduled follow-up is overdue
  useEffect(() => {
    // Edge Case A: Queue and check that counselor is not currently on an active call
    if (currentUser && currentUser.role !== 'Super Admin' && leads.length > 0 && activeHotLead === null && activeOutboundCallLeadId === null) {
      const overdue = leads.filter(l => 
        l.owner_id === currentUser.id && 
        l.status === 'claimed_p1' && 
        isFollowupOverdue(l)
      );
      
      if (overdue.length > 0) {
        // Edge Case B: Urgency Priority Rule - Earliest scheduled followup first. 
        // If times are identical, sort by highest engagement score first.
        overdue.sort((a, b) => {
          const timeA = a.next_followup ? new Date(a.next_followup).getTime() : 0;
          const timeB = b.next_followup ? new Date(b.next_followup).getTime() : 0;
          if (timeA !== timeB) return timeA - timeB;
          
          const scoreA = calculateEngagementScore(a);
          const scoreB = calculateEngagementScore(b);
          return scoreB - scoreA;
        });
        
        setActiveHotLead(overdue[0]);
      }
    }
  }, [leads, currentUser, activeHotLead, activeOutboundCallLeadId]);

  const handleOnboardingComplete = (newTenant: Tenant) => {
    setCurrencySetting(newTenant.currency);
    setRegionSetting(newTenant.region);
    setIndustryMask(newTenant.vertical);

    const admins = db.getUsers().filter(u => u.tenant_id === newTenant.id && u.role === 'Admin');
    if (admins.length > 0) {
      setCurrentUser(admins[0]);
    }

    setActiveTab('pipeline');
    refreshData();
  };

  const handleLoginSuccess = async (accessToken: string, user: { id: string; tenant_id: string; full_name: string; role: string }) => {
    // Store access token in memory only — NEVER in localStorage
    setAccessToken(accessToken);
    
    await refreshCache(user.tenant_id, user.id);
    
    const users = db.getUsers();
    const fullProfile = users.find(u => u.id === user.id);
    
    const userProfile: UserProfile = fullProfile || {
      id: user.id,
      tenant_id: user.tenant_id,
      full_name: user.full_name,
      employee_id: '',
      role: user.role,
      reporting_to_id: null,
      team_id: null,
      photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
      dob: '1990-01-01',
      doj: '2024-01-01',
      anniversary: '2024-01-01',
      caller_id: '',
      leave_balances: { paid: 30, unpaid: 0, exhausted: 0 },
      status: 'active',
      is_ojt: false
    };

    // Only profile metadata goes to localStorage (for display on reload)
    // Access token stays in memory
    localStorage.setItem('currentUser', JSON.stringify(userProfile));
    setCurrentUser(userProfile);
    setActiveTab(user.role === 'Super Admin' ? 'superadmin' : 'dashboard');
  };

  const handleLogout = () => {
    setAccessToken(null);
    setRefreshToken(null);
    localStorage.removeItem('currentUser');
    setCurrentUser(null);
    fetch(`${API_BASE_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
  };

  // CHECK DEV SANDBOX ROUTE - Strictly disabled in production builds
  const isDevSandbox = !!(import.meta.env.DEV) && (window.location.pathname === '/dev-sandbox' || window.location.search.includes('dev=true'));

  if (isDevSandbox) {
    const defaultDevUser: UserProfile = {
      id: 'user-exec-1',
      tenant_id: 'tenant-1',
      full_name: 'Rohan Gupta (Admissions Counselor)',
      employee_id: 'EMP-006',
      role: 'role-exec',
      reporting_to_id: 'user-teamlead-1',
      team_id: 'team-1',
      photo: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
      dob: '1995-11-04',
      doj: '2023-06-01',
      anniversary: '2023-06-01',
      caller_id: '+919999900006',
      leave_balances: { paid: 10, unpaid: 1, exhausted: 0 },
      status: 'active',
      is_ojt: false
    };
    const simulatorUser = currentUser || defaultDevUser;

    return (
      <div className="min-h-screen bg-deepCharcoal p-8 flex flex-col items-center justify-center select-none">
        <div className="w-full max-w-4xl bg-midnightOnyx border border-platinumSilver/10 rounded-3xl shadow-2xl p-8 space-y-6">
          <div className="flex justify-between items-center border-b border-platinumSilver/10 pb-4">
            <div>
              <h1 className="text-xl font-serif font-bold text-softLinen">LeadYard Developer Simulator Console</h1>
              <p className="text-xs text-steelGray">Development tools for testing RLS, switching user roles, and injecting webhook test data.</p>
            </div>
            <a 
              href="/"
              className="px-4 py-2 bg-deepCharcoal hover:bg-deepCharcoal/80 text-softLinen text-xs font-semibold rounded-xl border border-platinumSilver/10 transition-colors flex items-center space-x-1.5"
            >
              <span>Launch CRM App</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <SimulatorPanel
            currentUser={simulatorUser}
            setCurrentUser={(user) => setCurrentUser(user)}
            timeOffset={timeOffset}
            setTimeOffset={setTimeOffset}
            industryMask={industryMask}
            setIndustryMask={setIndustryMask}
            onWebhookLeadInjected={() => {
              alert('Inbound webhook payload successfully sent to Postgres server!');
            }}
            refreshData={refreshData}
          />
        </div>
      </div>
    );
  }

  // Wait for silent refresh to complete before rendering login or dashboard
  if (!sessionReady) {
    return (
      <div className="min-h-screen bg-deepCharcoal flex items-center justify-center">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-8 h-8 border-2 border-deepEmerald border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-steelGray font-mono">Restoring session…</span>
        </div>
      </div>
    );
  }

  // If no user is authenticated, render the Login page
  if (!currentUser) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // 1. RENDER PLATFORM OWNER SHELL (Super Admin Only)
  if (currentUser.role === 'Super Admin') {
    return (
      <div className="min-h-screen bg-softLinen flex relative overflow-hidden font-sans">
        <Watermark user={currentUser} />
        
        {/* Isolated Super Admin Sidebar */}
        <div className="w-64 bg-midnightOnyx text-white flex flex-col h-screen select-none border-r border-deepCharcoal">
          <div className="p-6 border-b border-deepCharcoal flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-deepEmerald flex items-center justify-center font-serif text-lg font-bold text-softLinen shadow-md border border-violet-500/20">
              LY
            </div>
            <div>
              <h1 className="text-xl font-serif font-bold text-softLinen leading-none">LeadYard</h1>
              <span className="text-[9px] text-violet-400 tracking-wider font-mono font-semibold block mt-0.5">by Ramansh Ventures</span>
            </div>
          </div>

          <div className="p-4 mx-4 my-3 bg-deepCharcoal/50 rounded-xl border border-platinumSilver/5 flex items-center space-x-3">
            <img 
              src={currentUser.photo} 
              alt={currentUser.full_name} 
              className="w-10 h-10 rounded-full object-cover ring-2 ring-deepEmerald/50"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-softLinen truncate">{currentUser.full_name}</p>
              <span className="text-[9px] text-blue-300 font-mono uppercase tracking-wider block">Super Admin</span>
            </div>
          </div>

          <nav className="flex-1 px-3 py-2 space-y-1">
            <button
              onClick={() => setActiveTab('superadmin')}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'superadmin' 
                  ? 'bg-deepCharcoal text-softLinen border-l-4 border-deepEmerald' 
                  : 'text-steelGray hover:text-softLinen hover:bg-deepCharcoal/30'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-deepEmerald" />
              <span>Super Admin Panel</span>
            </button>

            <button
              onClick={handleLogout}
              className="w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-950/20 transition-all duration-200 group mt-4 border border-red-500/10 cursor-pointer"
            >
              <LogOut className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
              <span>Logout Session</span>
            </button>
          </nav>

          <div className="p-4 border-t border-deepCharcoal text-xs text-steelGray space-y-2">
            <div className="flex items-center space-x-2 bg-black/20 p-2 rounded border border-red-900/10">
              <span className="text-[10px] text-steelGray font-mono">
                System Isolation: Active
              </span>
            </div>
          </div>
        </div>

        {/* Super Admin Workspace Frame */}
        <main className="flex-1 flex flex-col min-w-0 bg-white border-l border-platinumSilver">
          <header className="h-16 border-b border-platinumSilver bg-white/80 px-6 flex justify-between items-center relative z-10">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-deepEmerald" />
              <span className="text-xs font-mono font-bold text-deepCharcoal uppercase tracking-wider">
                Platform Administration Session
              </span>
            </div>
            <div>
              <button
                onClick={() => setActiveTab('onboarding')}
                className="px-3.5 py-2 bg-deepImperialBlue hover:bg-blue-800 text-white font-bold text-xs rounded-xl transition-all shadow-sm flex items-center space-x-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Onboard New Tenant Workspace</span>
              </button>
            </div>
          </header>

          <div className="p-6 flex-1 bg-softLinen">
            {activeTab === 'onboarding' ? (
              <Onboarding
                onOnboardingComplete={handleOnboardingComplete}
                onBackToLogin={() => setActiveTab('superadmin')}
              />
            ) : (
              <SuperAdmin />
            )}
          </div>
        </main>
      </div>
    );
  }

  // 2. RENDER CLIENT TENANT SHELL (Tenant Users Only)
  return (
    <div className="min-h-screen bg-softLinen flex relative overflow-hidden font-sans">
      <Watermark user={currentUser} />

      {activeHotLead && (
        <HotLeadInterrupt
          lead={activeHotLead}
          currentUser={currentUser}
          onResolve={handleHotLeadResolve}
        />
      )}

      {activeTab === 'onboarding' ? (
        <div className="flex-1 z-30">
          <Onboarding
            onOnboardingComplete={handleOnboardingComplete}
            onBackToLogin={() => setActiveTab('dashboard')}
          />
        </div>
      ) : (
        <>
          <Sidebar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            currentUser={currentUser}
            industryMask={industryMask}
            onLogout={handleLogout}
          />

          <main className="flex-1 flex flex-col min-w-0 bg-white shadow-sm border-l border-platinumSilver">
            <header className="h-16 border-b border-platinumSilver bg-white/80 px-6 flex justify-between items-center relative z-10">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-deepEmerald" />
                <span className="text-xs font-mono font-bold text-deepCharcoal uppercase tracking-wider">
                  Secure Workspace: {db.getTenants().find(t => t.id === currentUser.tenant_id)?.name || 'Ramansh Ventures'}
                </span>
              </div>

              {/* 1-Click Live Demo Trigger for Hot Lead Screen Freeze */}
              <button
                type="button"
                onClick={() => {
                  const demoLead: Lead = {
                    id: `hot-demo-${Date.now()}`,
                    tenant_id: currentUser.tenant_id,
                    name: 'Rahul Verma (High-Intent Prospect)',
                    email: 'rahul.verma@gmail.com',
                    phone: '+91 98765 12345',
                    status: 'claimed_p1',
                    priority: 'hot',
                    owner_id: currentUser.id,
                    owner_name: currentUser.full_name,
                    team_id: currentUser.team_id || null,
                    vertical: 'education',
                    created_at: new Date().toISOString(),
                    claimed_at: new Date().toISOString(),
                    last_activity_at: new Date().toISOString(),
                    days_old: 3,
                    comments: ['Student urgently inquired about MBA fee structure & scholarship deadline.'],
                    last_comment: 'Student urgently inquired about MBA fee structure & scholarship deadline.',
                    last_followup: new Date(Date.now() - 86400000).toISOString(),
                    next_followup: new Date(Date.now() - 3600000).toISOString(),
                    revenue: 150000,
                    utilization_count: 1,
                    claimed_by_history: [currentUser.id],
                    approval_status: 'none',
                    approval_requested_by: null,
                    approval_chain_owner: null,
                    source: 'website',
                    is_blurred: false,
                    customFieldValues: {}
                  };
                  setActiveHotLead(demoLead);
                }}
                className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center space-x-1.5 cursor-pointer animate-pulse-glow"
              >
                <Flame className="w-4 h-4 text-yellow-300 animate-bounce" />
                <span>🔥 Demo Hot Lead Screen Freeze</span>
              </button>
            </header>

            <div className="p-6 flex-1 bg-softLinen">
              {activeTab === 'dashboard' && (
                <Dashboard
                  currentUser={currentUser}
                  currencySetting={currencySetting}
                  setCurrencySetting={setCurrencySetting}
                  regionSetting={regionSetting}
                  setRegionSetting={setRegionSetting}
                  leads={leads}
                />
              )}
              {activeTab === 'pipeline' && (
                <Pipeline
                  currentUser={currentUser}
                  industryMask={industryMask}
                  currencySetting={currencySetting}
                  regionSetting={regionSetting}
                  timeOffset={timeOffset}
                  leads={leads}
                  refreshData={refreshData}
                  onHotLeadTriggered={(lead) => setActiveHotLead(lead)}
                  activeOutboundCallLeadId={activeOutboundCallLeadId}
                  setActiveOutboundCallLeadId={setActiveOutboundCallLeadId}
                />
              )}
              {activeTab === 'audit' && (
                <AuditLog
                  currentUser={currentUser}
                  leads={leads}
                />
              )}
              {activeTab === 'hr' && (
                <UserProfileView
                  currentUser={currentUser}
                  refreshData={refreshData}
                />
              )}
              {activeTab === 'knowledge' && (
                <Knowledge
                  currentUser={currentUser}
                  industryMask={industryMask}
                />
              )}
              {activeTab === 'superadmin' && (
                <SuperAdmin />
              )}
            </div>
          </main>
        </>
      )}

      {/* Email Verification Status Modal */}
      {verificationStatus && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-violet-300 shadow-2xl max-w-md w-full p-6 text-center space-y-4 animate-fade-in">
            {verificationStatus.loading ? (
              <div className="space-y-3 py-6">
                <div className="w-12 h-12 border-4 border-violet-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <h3 className="text-base font-serif font-bold text-midnightOnyx">Verifying Email Address...</h3>
                <p className="text-xs text-steelGray">Activating your company CRM workspace...</p>
              </div>
            ) : verificationStatus.success ? (
              <div className="space-y-4 py-4">
                <div className="w-16 h-16 bg-violet-100 text-violet-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-serif font-bold text-midnightOnyx">Email Verified Successfully!</h3>
                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                  {verificationStatus.message}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setVerificationStatus(null);
                    window.history.replaceState({}, document.title, window.location.pathname);
                  }}
                  className="w-full py-3 bg-deepEmerald hover:bg-purple-900 text-white rounded-xl text-xs font-bold transition-all shadow cursor-pointer"
                >
                  🚀 Proceed to CRM Login & Dashboard
                </button>
              </div>
            ) : (
              <div className="space-y-4 py-4">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                  <ShieldCheck className="w-8 h-8 text-red-500" />
                </div>
                <h3 className="text-lg font-serif font-bold text-midnightOnyx">Verification Result</h3>
                <p className="text-xs text-slate-700 font-medium">{verificationStatus.message}</p>
                <button
                  type="button"
                  onClick={() => {
                    setVerificationStatus(null);
                    window.history.replaceState({}, document.title, window.location.pathname);
                  }}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
