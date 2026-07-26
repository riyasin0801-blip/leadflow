import React, { useState, useEffect } from 'react';
import { 
  type UserProfile, 
  type Lead, 
  fetchLeadsWithRLS, 
  getLeadDetailWithAudit, 
  requestLeadClaim, 
  approveLeadClaim, 
  rejectLeadClaim, 
  trackLeadDetailAccess, 
  type SecurityState, 
  logAudit,
  db,
  getWhatsAppTemplate
} from '../db/base44BaaS';
import { LeadCard } from '../components/LeadCard';
import { Search, AlertCircle, PhoneCall, Send, ShieldAlert, FileText } from 'lucide-react';

interface PipelineProps {
  currentUser: UserProfile;
  industryMask: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  currencySetting: string;
  regionSetting: 'IN' | 'GLOBAL';
  timeOffset: number;
  leads: Lead[];
  refreshData: () => void;
  onHotLeadTriggered: (lead: Lead) => void;
  activeOutboundCallLeadId?: string | null;
  setActiveOutboundCallLeadId?: (id: string | null) => void;
}

export const Pipeline: React.FC<PipelineProps> = ({
  currentUser,
  industryMask,
  currencySetting,
  regionSetting,
  timeOffset: _timeOffset,
  leads,
  refreshData,
  onHotLeadTriggered,
  activeOutboundCallLeadId,
  setActiveOutboundCallLeadId
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadDetails, setLeadDetails] = useState<Lead | null>(null);
  
  // Security sandbox states
  const [captchaShow, setCaptchaShow] = useState<boolean>(false);
  const [captchaAnswer, setCaptchaAnswer] = useState<string>('');
  const [captchaAnswerCorrect, setCaptchaAnswerCorrect] = useState<number>(0);
  const [captchaInput, setCaptchaInput] = useState<string>('');
  const [lockedOut, setLockedOut] = useState<boolean>(false);

  // Dialer & Call recording states
  const [isCalling, setIsCalling] = useState<boolean>(false);
  const [callDuration, setCallDuration] = useState<number>(0);
  const [callOutcome, setCallOutcome] = useState<string>('Answered - Set Followup');
  const [callRating, setCallRating] = useState<number>(4);
  const [aiDraftOutput, setAiDraftOutput] = useState<string>('');

  // RLS lead list
  const filteredLeads = fetchLeadsWithRLS(currentUser.tenant_id, currentUser, searchQuery, 'all');

  // Trigger hot lead check on mounts / updates
  useEffect(() => {
    const hotUnclaimed = filteredLeads.find(l => l.priority === 'hot' && l.status === 'new_unclaimed' && !l.owner_id);
    if (hotUnclaimed) {
      onHotLeadTriggered(hotUnclaimed);
    }
  }, [leads, currentUser]);

  // Labels for vertical masking
  const getLabel = (base: string) => {
    if (base === 'Lead') {
      if (industryMask === 'education') return 'Student';
      if (industryMask === 'healthcare') return 'Patient';
      if (industryMask === 'real_estate') return 'Property Buyer';
      if (industryMask === 'manufacturing') return 'Distributor';
      if (industryMask === 'it') return 'Enterprise Client';
    }
    if (base === 'Leads') {
      if (industryMask === 'education') return 'Students';
      if (industryMask === 'healthcare') return 'Patients';
      if (industryMask === 'real_estate') return 'Property Buyers';
      if (industryMask === 'manufacturing') return 'Distributors';
      if (industryMask === 'it') return 'Enterprise Clients';
    }
    return base;
  };

  // CAPTCHA Generator
  const generateCaptcha = () => {
    const num1 = Math.floor(Math.random() * 80) + 10;
    const num2 = Math.floor(Math.random() * 80) + 10;
    setCaptchaAnswerCorrect(num1 + num2);
    setCaptchaInput('');
    setCaptchaAnswer(`${num1} + ${num2} = ?`);
    setCaptchaShow(true);
  };

  const handleOpenDetails = (leadId: string) => {
    // 1. Security Anti-Scraping tracker check
    const security: SecurityState = trackLeadDetailAccess(currentUser.id);
    
    if (security.isLockedOut) {
      setLockedOut(true);
      return;
    }

    if (security.showCaptcha) {
      setSelectedLeadId(leadId); // preserve target
      generateCaptcha();
      return;
    }

    proceedOpenDetails(leadId);
  };

  const proceedOpenDetails = (leadId: string) => {
    try {
      const details = getLeadDetailWithAudit(currentUser.tenant_id, currentUser, leadId);
      setLeadDetails(details);
      setSelectedLeadId(leadId);
      // clear dynamic features
      setAiDraftOutput('');
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCaptchaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parseInt(captchaInput) === captchaAnswerCorrect) {
      setCaptchaShow(false);
      if (selectedLeadId) {
        proceedOpenDetails(selectedLeadId);
      }
    } else {
      alert('Security Verification Failed. Try again.');
      generateCaptcha();
    }
  };

  const handleClaim = (leadId: string) => {
    const res = requestLeadClaim(currentUser.tenant_id, currentUser, leadId);
    alert(res.message);
    refreshData();
  };

  const handleApprove = (leadId: string) => {
    const res = approveLeadClaim(currentUser.tenant_id, currentUser, leadId);
    if (res.success) {
      if (res.isFullyApproved) {
        alert('Claim request fully approved. Executive ownership active.');
      } else {
        alert(`Approved. Escapes upward to next manager: ${res.nextApproverName}`);
      }
    }
    refreshData();
  };

  const handleReject = (leadId: string) => {
    rejectLeadClaim(currentUser.tenant_id, currentUser, leadId);
    alert('Claim request rejected.');
    refreshData();
  };

  // In-app dialer & call recording simulation
  const startMockCall = () => {
    if (!leadDetails) return;
    if (activeOutboundCallLeadId) {
      alert("A call is already active!");
      return;
    }
    setIsCalling(true);
    setCallDuration(0);
    if (setActiveOutboundCallLeadId) {
      setActiveOutboundCallLeadId(leadDetails.id);
    }
    const interval = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);

    // Auto hang up and compile AI summary after 5s
    setTimeout(() => {
      clearInterval(interval);
      setIsCalling(false);
      if (setActiveOutboundCallLeadId) {
        setActiveOutboundCallLeadId(null);
      }
      saveCallLog();
    }, 6000);
  };

  const saveCallLog = () => {
    if (!leadDetails) return;

    // Simulate AI Call Recording Summary generation via LLM
    const outcomes = {
      'Connected - Followup Scheduled': 'Discussed pricing catalog and EMI plans. Lead requested second consultation callback.',
      'Busy - Retry Later': 'Rings complete, no response. Customer busy, scheduled auto retry.',
      'Not Interested - Archive': 'Customer reports profile mismatch. Closed lost.',
      'Closed Won / Onboarded': 'Onboarding fee cleared. Registered successfully.',
      'Spam / Invalid Lead': 'Wrong number mismatch.'
    };

    const outcomeText = callOutcome;
    const notesSummary = outcomes[outcomeText as keyof typeof outcomes] || 'Call completed successfully.';
    
    // Write CallLog
    const logs = db.getCallLogs();
    const newCall = {
      id: `call-${Date.now()}`,
      tenant_id: currentUser.tenant_id,
      lead_id: leadDetails.id,
      lead_name: leadDetails.name,
      user_id: currentUser.id,
      user_name: currentUser.full_name,
      duration: 35, // Simulated duration
      outcome: outcomeText,
      rating: callRating,
      recording_url: `https://storage.base44.sh/${currentUser.tenant_id}/calls/rec-${Date.now()}.mp3`,
      ai_summary: `[AI SUMMARY] ${notesSummary}`,
      created_at: new Date().toISOString()
    };
    db.setCallLogs([newCall, ...logs]);

    // Update Lead comments & activity
    const leadsList = db.getLeads();
    const leadIdx = leadsList.findIndex(l => l.id === leadDetails.id);
    if (leadIdx !== -1) {
      const lead = leadsList[leadIdx];
      const commentMsg = `[CALL LOG] (${outcomeText}): ${notesSummary}`;
      leadsList[leadIdx] = {
        ...lead,
        status: outcomeText === 'Closed Won / Onboarded' ? 'closed_won' : outcomeText === 'Not Interested - Archive' ? 'closed_lost' : lead.status,
        revenue: outcomeText === 'Closed Won / Onboarded' ? 180000 : lead.revenue, // Seed flat revenue
        comments: [...lead.comments, commentMsg],
        last_comment: commentMsg,
        utilization_count: lead.utilization_count + 1,
        last_activity_at: new Date().toISOString()
      };
      db.setLeads(leadsList);
    }

    // Log general audit trail
    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      leadDetails.id,
      leadDetails.name,
      'call_recording',
      `Simulated call recording created (${outcomeText}). Duration: 35s. AI summary successfully generated and indexed.`
    );

    refreshData();
    // Reload details
    const updatedDetails = db.getLeads().find(l => l.id === leadDetails.id);
    if (updatedDetails) setLeadDetails(updatedDetails);
  };

  // AI Personalized Lead Intro Draft Generator
  const generateAiDraft = () => {
    if (!leadDetails) return;
    
    let draft = '';
    if (industryMask === 'education') {
      draft = `Dear ${leadDetails.name},\n\nI noticed you requested details regarding our Executive MBA programs. Based on your profile score, we have open scholarship slots of up to 15% that close soon.\n\nLet me know if we can set up a 10-minute briefing today.\n\nWarm regards,\n${currentUser.full_name}\nLead Admissions Counselor`;
    } else if (industryMask === 'healthcare') {
      draft = `Dear ${leadDetails.name},\n\nWe received your request for Cardio Rehabilitation intakes. To help you register for diagnostic consults, we can book a slot with our lead physician tomorrow at 10 AM.\n\nWarm regards,\n${currentUser.full_name}\nRehabilitation Case Manager`;
    } else if (industryMask === 'real_estate') {
      draft = `Dear ${leadDetails.name},\n\nRegarding your interest in the Emerald Palms Villas Phase 2, we have pre-approved home loan configurations ready with SBI and HDFC.\n\nCan I send across the site layouts and pricing catalogs?\n\nWarm regards,\n${currentUser.full_name}\nProperty Broker Consultant`;
    } else if (industryMask === 'manufacturing') {
      draft = `Dear ${leadDetails.name},\n\nRegarding your inquiry for distributor contract allocations. We have updated our MOQ pricing schedules for alloy casting moldings and SLA transit timelines.\n\nLet us connect to outline shipping agreements.\n\nWarm regards,\n${currentUser.full_name}\nManufacturing Sales Engineer`;
    } else {
      draft = `Dear ${leadDetails.name},\n\nRegarding your subscription inquiry. I have prepared our security compliance pack, including our latest SOC2 Type II audit report.\n\nLet me know if we can walk through seats allocations and service levels.\n\nWarm regards,\n${currentUser.full_name}\nEnterprise Account Executive`;
    }
    setAiDraftOutput(draft);
  };

  // Simulating WhatsApp template trigger
  const sendWhatsAppNudge = () => {
    if (!leadDetails) return;
    const template = getWhatsAppTemplate(leadDetails.days_old, leadDetails.name);
    
    // Append nudge log to lead comments
    const leadsList = db.getLeads();
    const idx = leadsList.findIndex(l => l.id === leadDetails.id);
    if (idx !== -1) {
      const msg = `[WHATSAPP SENT] template text: "${template}"`;
      leadsList[idx] = {
        ...leadsList[idx],
        comments: [...leadsList[idx].comments, msg],
        last_comment: msg,
        utilization_count: leadsList[idx].utilization_count + 1
      };
      db.setLeads(leadsList);
    }

    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      leadDetails.id,
      leadDetails.name,
      'whatsapp_cloud_api',
      `Triggered outreach message template via WhatsApp Cloud API (Age: ${leadDetails.days_old} days).`
    );

    refreshData();
    // Reload details
    const updatedDetails = db.getLeads().find(l => l.id === leadDetails.id);
    if (updatedDetails) setLeadDetails(updatedDetails);
    alert('Outreach nudge triggered successfully via WhatsApp Cloud API!');
  };

  const handleUpdateCustomField = (fieldId: string, value: string) => {
    if (!leadDetails) return;
    const leadsList = db.getLeads();
    const idx = leadsList.findIndex(l => l.id === leadDetails.id);
    if (idx !== -1) {
      const currentValues = leadsList[idx].customFieldValues || {};
      leadsList[idx] = {
        ...leadsList[idx],
        customFieldValues: {
          ...currentValues,
          [fieldId]: value
        }
      };
      db.setLeads(leadsList);
      setLeadDetails(leadsList[idx]);
      refreshData();
    }
  };

  // Group leads by pipeline stages
  const stages = [
    { id: 'new_unclaimed', label: 'Unclaimed Pool' },
    { id: 'claimed_p1', label: 'Phase 1 (Days 1-15)' },
    { id: 'shuffled', label: 'Rotated Shuffles (P2)' },
    { id: 'closed_won', label: 'Closed Won' },
    { id: 'deadpool', label: 'Deadpool Vault' }
  ];

  // Locked out Screen Threat
  if (lockedOut) {
    return (
      <div className="bg-red-950 text-white min-h-[500px] flex items-center justify-center p-8 rounded-2xl border border-red-500/50 select-none">
        <div className="text-center max-w-md space-y-4">
          <ShieldAlert className="w-16 h-16 text-red-500 mx-auto animate-bounce" />
          <h2 className="text-3xl font-serif font-bold tracking-wide">SECURITY VAULT SHUTDOWN</h2>
          <p className="text-sm text-red-300">
            Account lockout triggered. Over 50 lead openings in 10 minutes violates security policies.
            Reporting Manager Priyanka Sharma (EMP-005) has been notified. IP Address recorded.
          </p>
          <div className="bg-black/30 p-3 rounded font-mono text-xs border border-red-900">
            User: {currentUser.full_name} | EMP ID: {currentUser.employee_id}
          </div>
          <button
            onClick={() => setLockedOut(false)}
            className="px-6 py-2 bg-red-800 text-white rounded-lg hover:bg-red-700 font-bold text-sm"
          >
            Acknowledge Lockout & Reset Monitor
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 select-none p-2 relative h-full">
      {/* Top action header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 gap-4">
        <div>
          <h2 className="text-3xl font-serif font-bold text-midnightOnyx">
            {getLabel('Leads')} Pipeline Workspace
          </h2>
          <p className="text-sm text-steelGray">
            High-urgency lead tracking, RLS filtered. Right-click and selection disabled on details.
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder={`Search ${getLabel('Leads')}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-platinumSilver text-sm rounded-xl pl-10 pr-4 py-2.5 focus:ring-1 focus:ring-deepEmerald focus:border-deepEmerald focus:outline-none"
          />
          <Search className="absolute left-3 top-3 w-4 h-4 text-steelGray" />
        </div>
      </div>

      {/* Claim Approvals queue widget */}
      {[0, 1, 2, 3, 6, 7].includes(
        db.getTenants().find(t => t.id === currentUser.tenant_id)?.roles?.find(r => r.id === currentUser.role)?.tier ?? 8
      ) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <h4 className="font-serif font-bold text-amber-900 text-sm flex items-center gap-1.5 mb-2">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            Claim Approval Queue — Action Required
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {leads.filter(l => l.approval_status === 'pending' && l.approval_chain_owner === currentUser.id).map(l => {
              const requester = db.getUsers().find(u => u.id === l.approval_requested_by);
              return (
                <div key={l.id} className="bg-white border border-amber-300/40 rounded-lg p-3 text-xs flex items-center justify-between shadow-sm">
                  <div>
                    <p className="font-bold text-midnightOnyx">{l.name} ({l.source.toUpperCase()})</p>
                    <p className="text-steelGray">Requested by Counselor: <span className="font-semibold text-deepCharcoal">{requester?.full_name}</span></p>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => handleApprove(l.id)}
                      className="px-3 py-1.5 bg-deepEmerald text-white font-bold rounded hover:bg-emerald-800 transition-colors"
                    >
                      Approve Sign-off
                    </button>
                    <button
                      onClick={() => handleReject(l.id)}
                      className="px-3 py-1.5 bg-red-100 text-red-700 font-bold rounded hover:bg-red-200 transition-colors"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
            {leads.filter(l => l.approval_status === 'pending' && l.approval_chain_owner === currentUser.id).length === 0 && (
              <p className="text-xs text-amber-700 italic">No pending claim requests require your signature at this time.</p>
            )}
          </div>
        </div>
      )}

      {/* Kanban Layout */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 overflow-x-auto pb-4">
        {stages.map(stage => {
          // Filter leads based on stage
          // For Deadpool, only show to Admin Head / Business Head / Founder (Tiers 0-4)
          const currentTier = db.getTenants().find(t => t.id === currentUser.tenant_id)?.roles?.find(r => r.id === currentUser.role)?.tier ?? 8;
          const showDeadpool = [0, 1, 2, 3, 4].includes(currentTier);
          if (stage.id === 'deadpool' && !showDeadpool) return null;

          const stageLeads = filteredLeads.filter(l => l.status === stage.id);

          return (
            <div key={stage.id} className="bg-softLinen border border-platinumSilver rounded-2xl p-3.5 flex flex-col space-y-3 min-w-[240px]">
              <div className="flex items-center justify-between border-b border-platinumSilver pb-2 mb-1">
                <span className="font-serif font-bold text-midnightOnyx text-sm">{stage.label}</span>
                <span className="text-[11px] font-bold font-mono text-steelGray bg-white border border-platinumSilver px-2 py-0.5 rounded-full">
                  {stageLeads.length}
                </span>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto max-h-[500px]">
                {stageLeads.map(lead => (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    currentUser={currentUser}
                    industryMask={industryMask}
                    onClaim={handleClaim}
                    onOpenDetails={handleOpenDetails}
                    currencySetting={currencySetting}
                    regionSetting={regionSetting}
                  />
                ))}
                {stageLeads.length === 0 && (
                  <div className="py-8 text-center text-[11px] text-steelGray italic border border-dashed border-platinumSilver rounded-xl">
                    No {getLabel('Leads')} here
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* CAPTCHA challenge popup */}
      {captchaShow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-6 border border-red-500/20 max-w-sm w-full text-center space-y-4 shadow-2xl animate-pulse-border">
            <ShieldAlert className="w-12 h-12 text-red-600 mx-auto" />
            <h3 className="text-xl font-serif font-bold text-midnightOnyx">Anti-Scraping Challenge</h3>
            <p className="text-xs text-steelGray leading-normal">
              For security auditing, solve this verification equation before revealing lead details.
            </p>
            <div className="bg-softLinen p-3 rounded font-mono text-lg font-bold border border-platinumSilver text-deepImperialBlue">
              {captchaAnswer}
            </div>
            <form onSubmit={handleCaptchaSubmit} className="space-y-3">
              <input
                type="number"
                required
                value={captchaInput}
                onChange={(e) => setCaptchaInput(e.target.value)}
                placeholder="Enter sum"
                className="w-full text-center border border-platinumSilver rounded-lg p-2.5 font-bold text-lg focus:ring-1 focus:ring-deepEmerald"
              />
              <button
                type="submit"
                className="w-full py-2 bg-deepEmerald text-white font-bold rounded-lg hover:bg-emerald-800 transition-colors text-sm shadow"
              >
                Verify Captcha
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Lead details Modal */}
      {selectedLeadId && leadDetails && !captchaShow && (
        <div 
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          onClick={() => {
            setSelectedLeadId(null);
            setLeadDetails(null);
          }}
        >
          {/* Prevent close on click inside. Apply right-click deterrent */}
          <div 
            className="bg-white rounded-2xl max-w-2xl w-full border border-platinumSilver shadow-2xl flex flex-col relative select-none"
            onContextMenu={(e) => e.preventDefault()} // Right-click disabled
            onClick={(e) => e.stopPropagation()}
          >
            {/* Security deterrence diagonal text */}
            <div className="absolute inset-0 pointer-events-none opacity-[0.02] overflow-hidden select-none z-0">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="text-xs font-mono font-bold rotate-12 whitespace-nowrap p-12">
                  CONFIDENTIAL DATA ACCESS MONITORED BY HR
                </div>
              ))}
            </div>

            {/* Header */}
            <div className="p-6 border-b border-platinumSilver flex items-center justify-between z-10 bg-softLinen/20 rounded-t-2xl">
              <div>
                <span className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">
                  Secure Detail View ({getLabel('Lead')} Age: {leadDetails.days_old}d)
                </span>
                <h3 className="text-2xl font-serif font-bold text-midnightOnyx">{leadDetails.name}</h3>
              </div>
              <button
                onClick={() => {
                  setSelectedLeadId(null);
                  setLeadDetails(null);
                }}
                className="p-1.5 hover:bg-softLinen rounded-lg transition-colors border border-platinumSilver text-steelGray font-bold text-sm"
              >
                Close View
              </button>
            </div>

            {/* Content body */}
            <div className="p-6 space-y-6 overflow-y-auto max-h-[500px] z-10">
              
              {/* Security info */}
              <div className="flex items-center space-x-2 bg-blue-50 border border-blue-100 rounded-lg p-3 text-xs text-deepImperialBlue">
                <ShieldAlert className="w-4 h-4 text-deepImperialBlue flex-shrink-0" />
                <p>
                  <strong>Security Audit Active:</strong> contact details (Phone/Email) are decrypted and unmasked. This unmask event has been recorded in the immutable audit log under your signature.
                </p>
              </div>

              {/* Decrypted Vault Fields */}
              <div className="bg-softLinen/70 rounded-xl p-4 border border-platinumSilver grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] text-steelGray font-semibold uppercase tracking-wider block">Decrypted Email</span>
                  <span className="font-mono text-sm font-semibold text-deepCharcoal select-none">{leadDetails.email}</span>
                </div>
                <div>
                  <span className="text-[10px] text-steelGray font-semibold uppercase tracking-wider block">Decrypted Phone</span>
                  <span className="font-mono text-sm font-semibold text-deepCharcoal select-none">{leadDetails.phone}</span>
                </div>
              </div>

              {/* Dynamic Tenant Custom Fields */}
              {(() => {
                const tenant = db.getTenants().find(t => t.id === currentUser.tenant_id);
                const customFieldConfigs = tenant ? tenant.customFields : [];
                if (customFieldConfigs.length === 0) return null;
                return (
                  <div className="bg-white border border-platinumSilver rounded-xl p-4 space-y-3">
                    <h5 className="font-serif font-bold text-sm text-midnightOnyx border-b border-platinumSilver pb-1">
                      Industry Custom Attributes
                    </h5>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      {customFieldConfigs.map(field => {
                        const val = leadDetails.customFieldValues?.[field.id] || '';
                        return (
                          <div key={field.id} className="space-y-1">
                            <label className="text-[10px] text-steelGray font-semibold uppercase tracking-wider block">
                              {field.label}
                            </label>
                            {field.type === 'select' ? (
                              <select
                                value={val}
                                onChange={(e) => handleUpdateCustomField(field.id, e.target.value)}
                                className="w-full bg-softLinen border border-platinumSilver rounded p-1.5 focus:outline-none"
                              >
                                <option value="">-- Choose Option --</option>
                                {field.options?.map(opt => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                                value={val}
                                onChange={(e) => handleUpdateCustomField(field.id, e.target.value)}
                                placeholder={`Enter ${field.label}`}
                                className="w-full bg-softLinen border border-platinumSilver rounded p-1.5 focus:outline-none text-xs"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Outbound call dialer simulation & WhatsApp nudges */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Call Outbound simulator */}
                <div className="bg-white border border-platinumSilver rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <h5 className="font-serif font-bold text-sm text-midnightOnyx mb-1">In-App Dialer & Recording</h5>
                    <p className="text-[11px] text-steelGray">Connect calls instantly and auto-generate AI recordings summary.</p>
                  </div>
                  
                  {isCalling ? (
                    <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-center rounded-lg flex items-center justify-center space-x-2 animate-pulse">
                      <PhoneCall className="w-4 h-4 animate-bounce" />
                      <span className="font-mono font-bold">RECORDING CALL: {callDuration}s...</span>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] text-steelGray">Call Outcome</label>
                          <select
                            value={callOutcome}
                            onChange={(e) => setCallOutcome(e.target.value)}
                            className="w-full bg-white border border-platinumSilver rounded p-1"
                          >
                            <option value="Connected - Followup Scheduled">Connected - Followup</option>
                            <option value="Busy - Retry Later">Busy - Retry</option>
                            <option value="Not Interested - Archive">Not Interested</option>
                            <option value="Closed Won / Onboarded">Closed Won (Onboarded)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-steelGray">Lead Rating</label>
                          <select
                            value={callRating}
                            onChange={(e) => setCallRating(Number(e.target.value))}
                            className="w-full bg-white border border-platinumSilver rounded p-1"
                          >
                            <option value="1">1 Star</option>
                            <option value="2">2 Star</option>
                            <option value="3">3 Star</option>
                            <option value="4">4 Star</option>
                            <option value="5">5 Star</option>
                          </select>
                        </div>
                      </div>

                      <button
                        onClick={startMockCall}
                        className="w-full py-2 bg-deepEmerald text-white font-bold text-xs rounded-lg hover:bg-emerald-800 transition-colors shadow-sm flex items-center justify-center space-x-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Simulate Call Dialer</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* WhatsApp Cloud API Template trigger */}
                <div className="bg-white border border-platinumSilver rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <h5 className="font-serif font-bold text-sm text-midnightOnyx mb-1">WhatsApp Cloud API Outreach</h5>
                    <p className="text-[11px] text-steelGray">Pre-compiles conditional template depending on {getLabel('Lead')} Age.</p>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="p-2 bg-softLinen border border-platinumSilver rounded text-[11px] italic text-deepCharcoal font-mono leading-normal">
                      "{getWhatsAppTemplate(leadDetails.days_old, leadDetails.name)}"
                    </div>
                    <button
                      onClick={sendWhatsAppNudge}
                      className="w-full py-2 bg-deepImperialBlue hover:bg-blue-800 text-white font-bold text-xs rounded-lg transition-colors shadow-sm flex items-center justify-center space-x-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send WhatsApp Template</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* AI personalized draft intro email */}
              <div className="bg-white border border-platinumSilver rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="font-serif font-bold text-sm text-midnightOnyx">AI Lead Intro Draft</h5>
                    <p className="text-[11px] text-steelGray">Generate outbound intro email based on workspace vertical.</p>
                  </div>
                  <button
                    onClick={generateAiDraft}
                    className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold rounded-lg transition-colors shadow-sm"
                  >
                    Generate Draft
                  </button>
                </div>
                {aiDraftOutput && (
                  <pre className="p-3 bg-softLinen border border-platinumSilver rounded text-xs text-deepCharcoal font-sans whitespace-pre-wrap leading-relaxed select-none">
                    {aiDraftOutput}
                  </pre>
                )}
              </div>

              {/* Comments History trail */}
              <div className="space-y-2">
                <h5 className="font-serif font-bold text-sm text-midnightOnyx border-b border-platinumSilver pb-1">
                  Interaction Logs & History
                </h5>
                <div className="space-y-2 max-h-36 overflow-y-auto">
                  {leadDetails.comments.map((comment, i) => (
                    <div key={i} className="p-2 bg-softLinen/70 rounded-lg text-xs border border-platinumSilver/40 font-sans text-deepCharcoal leading-normal flex items-start space-x-2">
                      <FileText className="w-3.5 h-3.5 text-steelGray mt-0.5 flex-shrink-0" />
                      <span>{comment}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
};
