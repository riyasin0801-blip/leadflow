import React, { useEffect, useState } from 'react';
import { 
  type UserProfile, 
  getConsolidatedLeaderboard, 
  formatCurrency, 
  db, 
  type Lead, 
  FX_RATES, 
  approveLeadClaim, 
  rejectLeadClaim,
  isFollowupOverdue,
  isFollowupAtRisk,
  isFollowupReassignRequired,
  reassignLeadAsync
} from '../db/base44BaaS';
import { 
  Trophy, 
  GraduationCap, 
  FileText, 
  Sliders, 
  CheckCircle, 
  XCircle, 
  PhoneCall 
} from 'lucide-react';

interface DashboardProps {
  currentUser: UserProfile;
  currencySetting: string;
  setCurrencySetting: (curr: any) => void;
  regionSetting: 'IN' | 'GLOBAL';
  setRegionSetting: (reg: 'IN' | 'GLOBAL') => void;
  leads: Lead[];
}

export const Dashboard: React.FC<DashboardProps> = ({
  currentUser,
  currencySetting,
  setCurrencySetting,
  regionSetting,
  setRegionSetting,
  leads
}) => {
  const [leaderboard, setLeaderboard] = useState<any[]>([]);

  useEffect(() => {
    setLeaderboard(getConsolidatedLeaderboard(currentUser.tenant_id));
  }, [leads, currentUser]);

  // Determine user role tier
  const tenant = db.getTenants().find(t => t.id === currentUser.tenant_id);
  const roleObj = tenant?.roles?.find(r => r.id === currentUser.role);
  const tier = roleObj !== undefined ? roleObj.tier : (currentUser.role.includes('ceo') || currentUser.role.includes('founder') ? 1 : (currentUser.role.includes('admin') ? 2 : 1));

  // FX normalization calculations
  const convertRawRevenue = (inrAmount: number) => {
    const amountInUSD = inrAmount / FX_RATES['₹'];
    return amountInUSD * FX_RATES[currencySetting];
  };

  const handleCurrencyChange = (curr: string) => {
    setCurrencySetting(curr);
    setRegionSetting(curr === '₹' ? 'IN' : 'GLOBAL');
  };

  // Filter leads for calculations
  const myLeads = leads.filter(l => l.owner_id === currentUser.id);
  const wonLeads = leads.filter(l => l.status === 'closed_won');
  const myWonLeads = myLeads.filter(l => l.status === 'closed_won');

  // ==========================================
  // RENDER SUB-DASHBOARD: CEO (Tier 1 & 0)
  // ==========================================
  const renderCEODashboard = () => {
    const totalRev = wonLeads.reduce((acc, l) => acc + l.revenue, 0);
    const cashCollected = totalRev * 0.6;
    const receivables = totalRev * 0.4;
    const conversion = leads.length > 0 ? Math.round((wonLeads.length / leads.length) * 100) : 0;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-4 gap-5">
          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">Booked Admissions Revenue</span>
            <h3 className="text-xl font-serif font-bold text-midnightOnyx mt-1">
              {formatCurrency(convertRawRevenue(totalRev), currencySetting, regionSetting)}
            </h3>
            <span className="text-[9px] text-indigo-600 font-semibold">Total Admissions Registered</span>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">Cash Collected (60% Initial)</span>
            <h3 className="text-xl font-serif font-bold text-deepEmerald mt-1">
              {formatCurrency(convertRawRevenue(cashCollected), currencySetting, regionSetting)}
            </h3>
            <span className="text-[9px] text-deepEmerald font-semibold">Installments Paid Upfront</span>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">Pending Receivables (40%)</span>
            <h3 className="text-xl font-serif font-bold text-amber-600 mt-1">
              {formatCurrency(convertRawRevenue(receivables), currencySetting, regionSetting)}
            </h3>
            <span className="text-[9px] text-steelGray">Due within current cycle</span>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">Admissions Funnel Conversion</span>
            <h3 className="text-xl font-serif font-bold text-midnightOnyx mt-1">{conversion}%</h3>
            <span className="text-[9px] text-steelGray">{wonLeads.length} of {leads.length} Enrolled</span>
          </div>
        </div>

        {/* Funnel chart and Team Breakdown */}
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-2 bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <h4 className="text-sm font-serif font-bold text-midnightOnyx">Branch-wise Admissions Funnel</h4>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Student Inquiries Ingested</span>
                  <span>{leads.length} Leads</span>
                </div>
                <div className="w-full bg-softLinen h-6 rounded-lg overflow-hidden">
                  <div className="bg-deepCharcoal h-full rounded-lg" style={{ width: '100%' }}></div>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Active Counseling Sessions</span>
                  <span>{leads.filter(l => l.status.includes('claimed')).length} Counseling</span>
                </div>
                <div className="w-full bg-softLinen h-6 rounded-lg overflow-hidden">
                  <div className="bg-deepImperialBlue h-full rounded-lg" style={{ width: '75%' }}></div>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Enrolled / Fee Paid</span>
                  <span>{wonLeads.length} Enrollments</span>
                </div>
                <div className="w-full bg-softLinen h-6 rounded-lg overflow-hidden">
                  <div className="bg-deepEmerald h-full rounded-lg" style={{ width: `${conversion}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <h4 className="text-sm font-serif font-bold text-midnightOnyx">Zone Comparison</h4>
            <div className="divide-y divide-platinumSilver text-xs">
              <div className="py-2.5 flex justify-between">
                <span className="font-semibold text-deepCharcoal">North Admissions Zone</span>
                <span className="font-bold text-deepEmerald">{formatCurrency(convertRawRevenue(300000), currencySetting, regionSetting)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="font-semibold text-deepCharcoal">South Admissions Zone</span>
                <span className="font-bold text-deepEmerald">{formatCurrency(convertRawRevenue(150000), currencySetting, regionSetting)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="font-semibold text-deepCharcoal">West Admissions Zone</span>
                <span className="font-bold text-steelGray">₹ 0</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // RENDER SUB-DASHBOARD: Business Head (Tier 3)
  // ==========================================
  const renderBusinessHeadDashboard = () => {
    return (
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
          <h3 className="text-base font-serif font-bold text-midnightOnyx">Admissions Demand Forecast (Next Quarter)</h3>
          <p className="text-xs text-steelGray">Predictive intakes modeling compiled from geographic lead indicators.</p>
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-softLinen p-4 rounded-xl border border-platinumSilver text-center">
              <span className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Expected Registrations</span>
              <p className="text-xl font-bold text-midnightOnyx mt-1">45 Students</p>
            </div>
            <div className="bg-softLinen p-4 rounded-xl border border-platinumSilver text-center">
              <span className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Projected Revenue Target</span>
              <p className="text-xl font-bold text-deepEmerald mt-1">{formatCurrency(convertRawRevenue(650000), currencySetting, regionSetting)}</p>
            </div>
            <div className="bg-softLinen p-4 rounded-xl border border-platinumSilver text-center">
              <span className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Required Counseling Capacity</span>
              <p className="text-xl font-bold text-midnightOnyx mt-1">8 reps active</p>
            </div>
          </div>
        </div>

        {/* Campaigns Marketing Performance */}
        <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
          <h3 className="text-base font-serif font-bold text-midnightOnyx">Campaign Analytics ROI (Education Inbound)</h3>
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-platinumSilver bg-softLinen text-[10px] font-bold uppercase text-steelGray">
                  <th className="py-2.5 px-3">Campaign Source</th>
                  <th className="py-2.5 px-3">Ad Spend</th>
                  <th className="py-2.5 px-3">Lead Inquiries</th>
                  <th className="py-2.5 px-3 text-right">Admissions Conversion ROI</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-platinumSilver/40">
                  <td className="py-3 px-3 font-semibold">Google Search (Vedic Maths & MBA)</td>
                  <td className="py-3 px-3">₹1,50,000</td>
                  <td className="py-3 px-3">85 Inquiry leads</td>
                  <td className="py-3 px-3 text-right font-bold text-deepEmerald">3.2x ROI</td>
                </tr>
                <tr className="border-b border-platinumSilver/40">
                  <td className="py-3 px-3 font-semibold">Meta Social Webinar Target</td>
                  <td className="py-3 px-3">₹80,000</td>
                  <td className="py-3 px-3">120 Social leads</td>
                  <td className="py-3 px-3 text-right font-bold text-deepEmerald">4.8x ROI</td>
                </tr>
                <tr className="border-b border-platinumSilver/40">
                  <td className="py-3 px-3 font-semibold">LinkedIn Executive MBA Nudge</td>
                  <td className="py-3 px-3">₹2,00,000</td>
                  <td className="py-3 px-3">30 Professional leads</td>
                  <td className="py-3 px-3 text-right font-bold text-deepEmerald">1.5x ROI</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // RENDER SUB-DASHBOARD: Admin (Tier 4)
  // ==========================================
  const renderAdminDashboard = () => {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-2 bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <div className="flex items-center space-x-2">
              <Sliders className="w-5 h-5 text-deepImperialBlue" />
              <h3 className="text-base font-serif font-bold text-midnightOnyx">Inbound Lead Allocation Policies</h3>
            </div>
            <p className="text-xs text-steelGray">Choose how freshly ingested inquiry webhook records are dynamically distributed to counselors.</p>
            <div className="flex items-center space-x-4 bg-softLinen p-4 rounded-xl border border-platinumSilver">
              <span className="text-xs font-semibold text-deepCharcoal">Auto Distribution Method:</span>
              <select className="bg-white border border-platinumSilver rounded-lg px-3 py-1.5 text-xs font-semibold focus:outline-none">
                <option>Round Robin (Equal Distribution)</option>
                <option>Load Balanced (Pending Followups check)</option>
                <option>Priority Matching (Region & Specialty based)</option>
              </select>
            </div>

            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-midnightOnyx uppercase tracking-wider">Custom Admissions Form Fields</h4>
              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-white border border-platinumSilver rounded-lg flex justify-between">
                  <span className="font-semibold">Course Interested In</span>
                  <span className="text-[10px] text-steelGray font-mono bg-softLinen px-2 py-0.5 rounded">Select Options</span>
                </div>
                <div className="p-2.5 bg-white border border-platinumSilver rounded-lg flex justify-between">
                  <span className="font-semibold">Current Qualification</span>
                  <span className="text-[10px] text-steelGray font-mono bg-softLinen px-2 py-0.5 rounded">Dropdown Selection</span>
                </div>
                <div className="p-2.5 bg-white border border-platinumSilver rounded-lg flex justify-between">
                  <span className="font-semibold">Preferred Batch Time</span>
                  <span className="text-[10px] text-steelGray font-mono bg-softLinen px-2 py-0.5 rounded">Text Entry</span>
                </div>
              </div>
            </div>
          </div>

          {/* RAG Documents upload area */}
          <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <div className="flex items-center space-x-2">
              <FileText className="w-5 h-5 text-deepEmerald" />
              <h3 className="text-base font-serif font-bold text-midnightOnyx">RAG Knowledge Upload</h3>
            </div>
            <p className="text-xs text-steelGray">Add prospectus PDFs, syllabus matrices, and pricing charts to seed the counselor chatbot context.</p>
            <div className="border-2 border-dashed border-platinumSilver rounded-xl p-6 text-center text-xs text-steelGray cursor-pointer hover:bg-softLinen/20 transition-all">
              <GraduationCap className="w-8 h-8 mx-auto mb-2 text-steelGray" />
              <span className="font-bold text-deepImperialBlue block mb-1">Click to upload files</span>
              <span>PDF, DOCX, or TXT up to 10MB</span>
            </div>
            <div className="text-[10px] space-y-2 pt-2 border-t border-platinumSilver">
              <div className="flex justify-between">
                <span>prospectus_eng_2026.pdf</span>
                <span className="font-semibold text-deepEmerald">Uploaded</span>
              </div>
              <div className="flex justify-between">
                <span>fee_structure_july_v2.docx</span>
                <span className="font-semibold text-deepEmerald">Uploaded</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // RENDER SUB-DASHBOARD: HR (Tier 5)
  // ==========================================
  const renderHRDashboard = () => {
    const allUsers = db.getUsers().filter(u => u.tenant_id === currentUser.tenant_id);

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-2 bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-platinumSilver pb-3">
              <h3 className="text-base font-serif font-bold text-midnightOnyx">Admissions Staff Directory</h3>
              <span className="text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 border border-indigo-200 rounded font-semibold">
                {allUsers.length} Employees Registered
              </span>
            </div>
            <div className="divide-y divide-platinumSilver max-h-96 overflow-y-auto">
              {allUsers.map(u => (
                <div key={u.id} className="py-3 flex justify-between items-center text-xs">
                  <div className="flex items-center space-x-3">
                    <img src={u.photo} alt={u.full_name} className="w-8 h-8 rounded-full object-cover" />
                    <div>
                      <p className="font-bold text-midnightOnyx">{u.full_name}</p>
                      <p className="text-[10px] text-steelGray">ID: {u.employee_id} | DOJ: {new Date(u.doj).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 border rounded uppercase font-semibold ${
                    u.status === 'active' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'
                  }`}>
                    {u.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Leave approvals */}
          <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <h3 className="text-base font-serif font-bold text-midnightOnyx">Leaves Queue</h3>
            <div className="space-y-3">
              <div className="bg-softLinen p-3 rounded-xl border border-platinumSilver text-xs space-y-1.5">
                <p className="font-bold text-midnightOnyx">Karan Malhotra (Admissions Rep)</p>
                <p className="text-[10px] text-steelGray">Sick Leave request — 2 Days (July 24-25)</p>
                <div className="flex space-x-2 pt-1">
                  <button className="flex-1 py-1 bg-deepEmerald hover:bg-emerald-700 text-white rounded text-[10px] font-bold">Approve</button>
                  <button className="flex-1 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold">Reject</button>
                </div>
              </div>

              <div className="border border-platinumSilver/60 p-3 rounded-xl text-center text-xs text-steelGray italic">
                No other pending leave claims.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // RENDER SUB-DASHBOARD: Manager (Tier 6)
  // ==========================================
  const renderManagerDashboard = () => {
    const claimRequestedLeads = leads.filter(l => l.approval_status === 'pending');

    const handleApprove = (leadId: string) => {
      approveLeadClaim(currentUser.tenant_id, currentUser, leadId);
      alert('Lead claim approved successfully!');
      window.location.reload();
    };

    const handleReject = (leadId: string) => {
      rejectLeadClaim(currentUser.tenant_id, currentUser, leadId);
      alert('Lead claim request rejected.');
      window.location.reload();
    };

    return (
      <div className="space-y-6">
        {/* Manager Approval Queue */}
        <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
          <h3 className="text-base font-serif font-bold text-midnightOnyx">Counselor Lead Claim Requests (Approval Queue)</h3>
          <p className="text-xs text-steelGray">Review claims submitted by counselors. High-touch leads require manager confirmation before unmasking contact data.</p>
          
          <div className="space-y-3">
            {claimRequestedLeads.map(l => {
              const requester = db.getUsers().find(u => u.id === l.approval_requested_by);
              return (
                <div key={l.id} className="bg-softLinen border border-platinumSilver p-4 rounded-xl flex justify-between items-center text-xs">
                  <div>
                    <span className="font-bold text-midnightOnyx block text-sm">{l.name}</span>
                    <span className="text-[10px] text-steelGray">
                      Course: {l.customFieldValues?.course || 'Unspecified'} | Priority: <strong className="text-red-600">{l.priority.toUpperCase()}</strong>
                    </span>
                    <p className="text-[10px] text-indigo-700 mt-1 font-semibold">
                      Claimed by: {requester?.full_name || 'Counselor'}
                    </p>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => handleApprove(l.id)}
                      className="px-3.5 py-1.5 bg-deepEmerald text-white font-bold rounded-lg hover:bg-emerald-700 transition-colors flex items-center space-x-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      onClick={() => handleReject(l.id)}
                      className="px-3.5 py-1.5 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors flex items-center space-x-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {claimRequestedLeads.length === 0 && (
              <p className="text-xs text-steelGray text-center italic py-4 bg-softLinen/50 rounded-xl border border-dashed border-platinumSilver">
                No pending claims in the queue.
              </p>
            )}
          </div>
        </div>

        {/* Leaderboard is rendered here for Manager (Tier 6) */}
        <div className="bg-white rounded-xl border border-platinumSilver p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-platinumSilver pb-4 mb-5">
            <div className="flex items-center space-x-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <h3 className="text-lg font-serif font-bold text-midnightOnyx">
                Team Performance Leaderboard
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-platinumSilver text-[10px] font-bold uppercase text-steelGray bg-softLinen">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Admissions Counselor</th>
                  <th className="py-3 px-4 text-center">Touches</th>
                  <th className="py-3 px-4 text-right">Enrollments Revenue</th>
                  <th className="py-3 px-4 text-center">Weighted Index Score</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row, index) => (
                  <tr key={row.userId} className="border-b border-platinumSilver/40 last:border-b-0 py-2.5">
                    <td className="py-3 px-4 font-bold">{index + 1}</td>
                    <td className="py-3 px-4 font-semibold text-midnightOnyx">{row.fullName}</td>
                    <td className="py-3 px-4 text-center">{row.totalUtilization} touches</td>
                    <td className="py-3 px-4 text-right text-deepEmerald font-bold">{formatCurrency(row.totalRevenue, '₹', 'IN')}</td>
                    <td className="py-3 px-4 text-center font-bold text-deepImperialBlue">{row.finalScore}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Manager Reassignments Control Console */}
        <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
          <h3 className="text-base font-serif font-bold text-midnightOnyx">Active Lead Reassignments</h3>
          <p className="text-xs text-steelGray">Reassign active inquiries to load-balance counselor workloads across your team.</p>
          <div className="space-y-3">
            {leads.filter(l => l.owner_id && l.status !== 'closed_won').slice(0, 3).map(l => (
              <div key={l.id} className="p-3 bg-softLinen border border-platinumSilver rounded-xl text-xs flex justify-between items-center">
                <div>
                  <span className="font-bold text-midnightOnyx block">{l.name}</span>
                  <span className="text-[10px] text-steelGray">Current Counselor: <strong>{l.owner_name}</strong></span>
                </div>
                <select
                  onChange={(e) => {
                    const nextId = e.target.value;
                    if (nextId) {
                      reassignLeadAsync(currentUser.tenant_id, l.id, nextId).then(() => {
                        alert('Lead reassigned successfully in PostgreSQL!');
                        window.location.reload();
                      });
                    }
                  }}
                  className="bg-white border border-platinumSilver rounded-lg px-2.5 py-1 text-[11px] font-semibold focus:outline-none"
                  defaultValue=""
                >
                  <option value="" disabled>Reassign to...</option>
                  {db.getUsers().filter(u => u.tenant_id === currentUser.tenant_id && u.role === 'role-exec').map(u => (
                    <option key={u.id} value={u.id}>{u.full_name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // RENDER SUB-DASHBOARD: Team Leader (Tier 7)
  // ==========================================
  const renderTeamLeaderDashboard = () => {
    return (
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
          <h3 className="text-base font-serif font-bold text-midnightOnyx">Admissions Counselor Team Dashboard</h3>
          <p className="text-xs text-steelGray">Manage counselor workloads and allocate leads within your zone.</p>
          <div className="divide-y divide-platinumSilver text-xs">
            <div className="py-3 flex justify-between items-center">
              <div>
                <p className="font-bold text-midnightOnyx">Rohan Gupta (Admissions Rep)</p>
                <p className="text-[10px] text-steelGray">3 active student counselors leads</p>
              </div>
              <button className="px-3 py-1 bg-deepImperialBlue hover:bg-blue-800 text-white rounded text-[10px] font-bold">Assign Lead</button>
            </div>
            <div className="py-3 flex justify-between items-center">
              <div>
                <p className="font-bold text-midnightOnyx">Karan Malhotra (Admissions Rep)</p>
                <p className="text-[10px] text-steelGray">1 active student counselors leads</p>
              </div>
              <button className="px-3 py-1 bg-deepImperialBlue hover:bg-blue-800 text-white rounded text-[10px] font-bold">Assign Lead</button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // RENDER SUB-DASHBOARD: Executive Counselor (Tier 8)
  // ==========================================
  const renderExecutiveDashboard = () => {
    const rawMyRev = myWonLeads.reduce((acc, l) => acc + l.revenue, 0);
    const myConversion = myLeads.length > 0 ? Math.round((myWonLeads.length / myLeads.length) * 100) : 0;

    return (
      <div className="space-y-6">
        {/* Personal metrics only */}
        <div className="grid grid-cols-3 gap-5">
          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">My Admissions Revenue</span>
            <h3 className="text-2xl font-serif font-bold text-deepEmerald mt-1">
              {formatCurrency(convertRawRevenue(rawMyRev), currencySetting, regionSetting)}
            </h3>
            <span className="text-[10px] text-steelGray">From closed-won students</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">My Enrollments</span>
            <h3 className="text-2xl font-serif font-bold text-midnightOnyx mt-1">{myWonLeads.length} Students</h3>
            <span className="text-[10px] text-steelGray">Closed won status</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-platinumSilver shadow-sm">
            <span className="text-[10px] uppercase font-bold text-steelGray block">My Conversion Rate</span>
            <h3 className="text-2xl font-serif font-bold text-midnightOnyx mt-1">{myConversion}%</h3>
            <span className="text-[10px] text-deepEmerald font-semibold">Assigned vs Enrolled</span>
          </div>
        </div>

        {/* Counselor specific tasks and call log details */}
        <div className="grid grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <h4 className="text-sm font-serif font-bold text-midnightOnyx border-b border-platinumSilver pb-2">My Active Student Follow-ups</h4>
            <div className="space-y-3">
              {myLeads.filter(l => l.status === 'claimed_p1').map(l => {
                const overdue = isFollowupOverdue(l);
                const atRisk = isFollowupAtRisk(l);
                const escalated = isFollowupReassignRequired(l);

                return (
                  <div key={l.id} className="p-3 bg-softLinen border border-platinumSilver rounded-xl text-xs flex justify-between items-center">
                    <div>
                      <span className="font-bold text-midnightOnyx block">{l.name}</span>
                      <p className="text-[10px] text-steelGray">Next: {l.next_followup || 'Awaiting schedule'}</p>
                      <div className="flex space-x-1.5 mt-1">
                        {overdue && <span className="text-[8px] bg-red-100 border border-red-200 text-red-700 px-1.5 py-0.2 rounded font-bold uppercase tracking-wider">OVERDUE</span>}
                        {atRisk && <span className="text-[8px] bg-orange-100 border border-orange-200 text-orange-700 px-1.5 py-0.2 rounded font-bold uppercase tracking-wider">AT RISK</span>}
                        {escalated && <span className="text-[8px] bg-purple-100 border border-purple-200 text-purple-700 px-1.5 py-0.2 rounded font-bold uppercase tracking-wider">STALE ESCALATION</span>}
                      </div>
                    </div>
                    <span className="text-[10px] bg-indigo-50 border border-indigo-200 text-indigo-700 px-2 py-0.5 rounded font-semibold uppercase">
                      {l.priority}
                    </span>
                  </div>
                );
              })}
              {myLeads.filter(l => l.status === 'claimed_p1').length === 0 && (
                <p className="text-xs text-steelGray italic text-center py-6">No scheduled followups active.</p>
              )}
            </div>
          </div>

          {/* Calls log list */}
          <div className="bg-white p-6 rounded-2xl border border-platinumSilver shadow-sm space-y-4">
            <div className="flex items-center space-x-2 border-b border-platinumSilver pb-2">
              <PhoneCall className="w-4 h-4 text-deepEmerald" />
              <h4 className="text-sm font-serif font-bold text-midnightOnyx">My Outbound Counseling History</h4>
            </div>
            <div className="space-y-3 max-h-60 overflow-y-auto">
              {db.getCallLogs()
                .filter(c => c.user_id === currentUser.id)
                .map(c => (
                  <div key={c.id} className="p-3 border border-platinumSilver/60 rounded-xl text-xs space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{c.lead_name}</span>
                      <span className="text-deepEmerald">{c.outcome}</span>
                    </div>
                    <p className="text-[10px] text-steelGray font-mono">{c.ai_summary}</p>
                  </div>
                ))}
              {db.getCallLogs().filter(c => c.user_id === currentUser.id).length === 0 && (
                <p className="text-xs text-steelGray italic text-center py-6">No calls logged yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 select-none p-2 max-h-[85vh] overflow-y-auto">
      {/* Dynamic Header based on Role Tier */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 gap-4 bg-white/80 p-5 rounded-2xl border border-platinumSilver">
        <div>
          <span className="text-[10px] uppercase font-bold text-steelGray bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full font-mono text-indigo-700 w-fit block mb-1">
            {roleObj?.name || 'Custom Executive Session'}
          </span>
          <h2 className="text-3xl font-serif font-bold text-midnightOnyx">
            {tier === 1 || tier === 0 || tier === 2 ? 'Chancellor Dashboard' :
             tier === 3 ? 'Dean of Admissions Command' :
             tier === 4 ? 'Registrar Operations Desk' :
             tier === 5 ? 'HR Employee Directory' :
             tier === 6 ? 'Course Admissions Management' :
             tier === 7 ? 'Counselor Supervision Desk' :
             'Counseling Workdesk'}
          </h2>
          <p className="text-xs text-steelGray mt-1">
            {tier === 1 || tier === 0 || tier === 2 ? 'Top-line group conversion funnel, total student enrollments, and MRR estimations.' :
             tier === 3 ? 'Cross-team forecast, marketing ad campaigns ROI metrics, and allocations.' :
             tier === 4 ? 'Custom application forms configurations, Round Robin policies, and Prospectus index uploads.' :
             tier === 5 ? 'Staff punch logs directory, pending leave requests, and DOJ reminders.' :
             tier === 6 ? 'Active leads distribution, queue claims, and counseling indexes.' :
             tier === 7 ? 'Assigned counselors roster activity and zone performance.' :
             'My assigned student followups, admissions, and personal counseling logs.'}
          </p>
        </div>

        {/* Currency normalizer */}
        <div className="flex items-center space-x-3 bg-white p-2.5 rounded-xl border border-platinumSilver shadow-sm">
          <div className="flex flex-col">
            <span className="text-[9px] text-steelGray uppercase tracking-wider font-bold">Currency normalizer</span>
            <select
              value={currencySetting}
              onChange={(e) => handleCurrencyChange(e.target.value)}
              className="bg-transparent border-0 p-0 text-sm font-bold text-deepImperialBlue focus:ring-0 focus:outline-none cursor-pointer"
            >
              <option value="₹">INR (₹)</option>
              <option value="$">USD ($)</option>
              <option value="£">GBP (£)</option>
              <option value="€">EUR (€)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Render Appropriate Sub-Dashboard depending on User Tier */}
      {tier === 0 || tier === 1 || tier === 2 ? renderCEODashboard() :
       tier === 3 ? renderBusinessHeadDashboard() :
       tier === 4 ? renderAdminDashboard() :
       tier === 5 ? renderHRDashboard() :
       tier === 6 ? renderManagerDashboard() :
       tier === 7 ? renderTeamLeaderDashboard() :
       renderExecutiveDashboard()}
    </div>
  );
};
