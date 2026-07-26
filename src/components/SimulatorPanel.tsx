import React, { useState } from 'react';
import { type UserProfile, db, injectWebhookLead, recordGeoFencedAttendance, logAudit } from '../db/base44BaaS';
import { Play, RotateCcw, UserCheck, FastForward, Sliders, MapPin } from 'lucide-react';
interface SimulatorPanelProps {
  currentUser: UserProfile;
  setCurrentUser: (user: UserProfile) => void;
  timeOffset: number;
  setTimeOffset: (days: number) => void;
  industryMask: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  setIndustryMask: (mask: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it') => void;
  onWebhookLeadInjected: () => void;
  refreshData: () => void;
}
export const SimulatorPanel: React.FC<SimulatorPanelProps> = ({
  currentUser,
  setCurrentUser,
  timeOffset,
  setTimeOffset,
  industryMask,
  setIndustryMask,
  onWebhookLeadInjected,
  refreshData
}) => {
  const users = db.getUsers();
  
  // Webhook states
  const [source, setSource] = useState<'facebook' | 'justdial' | 'connector_hub'>('facebook');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'hot'>('medium');

  // Geo-fencing states
  const [gpsMock, setGpsMock] = useState<'inside' | 'outside'>('inside');
  const [punchType, setPunchType] = useState<'punch_in' | 'punch_out'>('punch_in');
  const [punchMessage, setPunchMessage] = useState<string>('');

  const handleOfflineEscalation = () => {
    const allLeads = db.getLeads();
    const lead = allLeads.find(l => l.id === 'lead-1');
    if (lead) {
      lead.next_followup = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString();
      db.setLeads(allLeads);

      logAudit(
        'tenant-1',
        'system-bg-worker',
        'Offline SLA Monitor',
        lead.id,
        lead.name,
        'missed_hot_lead_escalation',
        `BACKGROUND SLA EXCEEDED: Lead ${lead.name} follow-up scheduled for ${lead.next_followup} was MISSED while counselor Rohan Gupta was offline. Automated escalation alert sent to Team Leader Vikram Mehta.`
      );

      alert('Simulated Offline Escalation! Aarav Singhania is now overdue, and an escalation alert has been dispatched to Team Leader Vikram Mehta in the audit logs.');
      refreshData();
    }
  };

  const handleIdleEscalation = () => {
    logAudit(
      'tenant-1',
      'system',
      'Sales SLA Monitor',
      'lead-1',
      'Aarav Singhania',
      'rep_unresponsive_alert',
      `AUTO ALERT: counselor Rohan Gupta is unresponsive on active Hot Lead interrupt for Aarav Singhania (10m timeout exceeded). Team Leader Vikram Mehta notified.`
    );
    alert('Simulated 10-Minute Idle Escalation! An unresponsive alert has been written to PostgreSQL audit logs.');
    refreshData();
  };

  const handleUserChange = (userId: string) => {
    const found = users.find(u => u.id === userId);
    if (found) {
      setCurrentUser(found);
      refreshData();
    }
  };

  const handleTimeSkip = (days: number) => {
    const newOffset = timeOffset + days;
    setTimeOffset(newOffset);
    db.setTimeOffset(newOffset);
    refreshData();
  };

  const handleInjectWebhook = () => {
    injectWebhookLead('tenant-1', source, priority, industryMask);
    onWebhookLeadInjected();
    refreshData();
  };

  const handlePunchAttendance = () => {
    // Office coordinates for tenant-1 are 12.9716, 77.5946
    let lat = 12.9716;
    let lng = 77.5946;

    if (gpsMock === 'outside') {
      // 10km away
      lat += 0.09;
      lng += 0.09;
    } else {
      // 50 meters away
      lat += 0.0003;
      lng += 0.0003;
    }

    const res = recordGeoFencedAttendance('tenant-1', currentUser, lat, lng, punchType);
    setPunchMessage(res.message + ` (${res.distance}m away)`);
    refreshData();

    setTimeout(() => setPunchMessage(''), 5000);
  };

  const handleReset = () => {
    if (confirm('Are you sure you want to clear localStorage and reset the CRM simulator?')) {
      db.reset();
    }
  };

  return (
    <div className="bg-deepCharcoal text-softLinen p-5 rounded-2xl border border-platinumSilver/10 flex flex-col space-y-5 h-full overflow-y-auto select-none">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-platinumSilver/10 pb-3">
        <div className="flex items-center space-x-2 text-deepEmerald">
          <Sliders className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-serif font-bold text-softLinen tracking-wide">
            LeadFlow Sandbox Controls
          </h3>
        </div>
        <button
          onClick={handleReset}
          className="p-1.5 bg-red-950/40 text-red-400 rounded-lg hover:bg-red-900/40 transition-colors border border-red-500/10"
          title="Reset Seed Data"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Role Switcher */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-steelGray uppercase tracking-wider">
          Act as User Role (Simulate RLS)
        </label>
        <div className="relative">
          <select
            value={currentUser.id}
            onChange={(e) => handleUserChange(e.target.value)}
            className="w-full bg-midnightOnyx border border-platinumSilver/10 text-sm rounded-lg p-2.5 text-softLinen focus:ring-1 focus:ring-deepEmerald"
          >
            {users.map(u => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.role}) {u.status === 'resigned' ? '[Lockout]' : ''} {u.is_ojt ? '[OJT]' : ''}
              </option>
            ))}
          </select>
          <UserCheck className="absolute right-3 top-3 w-4 h-4 text-steelGray pointer-events-none" />
        </div>
      </div>

      {/* Time Warp Panel */}
      <div className="space-y-2 bg-midnightOnyx/50 p-3.5 rounded-xl border border-platinumSilver/5">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-semibold text-steelGray uppercase tracking-wider">Time Offset:</span>
          <span className="font-mono text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/10">
            +{timeOffset} Days Skip
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => handleTimeSkip(1)}
            className="py-2 bg-deepCharcoal text-xs font-semibold rounded-lg hover:bg-slate-700 transition-colors border border-platinumSilver/5 flex items-center justify-center space-x-1"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>+1 Day</span>
          </button>
          <button
            onClick={() => handleTimeSkip(15)}
            className="py-2 bg-deepCharcoal text-xs font-semibold rounded-lg hover:bg-slate-700 transition-colors border border-platinumSilver/5 flex items-center justify-center space-x-1"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>+15 Days</span>
          </button>
          <button
            onClick={() => handleTimeSkip(30)}
            className="py-2 bg-deepCharcoal text-xs font-semibold rounded-lg hover:bg-slate-700 transition-colors border border-platinumSilver/5 flex items-center justify-center space-x-1"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>+30 Days</span>
          </button>
        </div>
        <div className="pt-2 flex flex-col space-y-2">
          <button
            onClick={handleOfflineEscalation}
            className="w-full py-2 bg-red-950/60 hover:bg-red-900 text-red-400 font-bold rounded-lg text-[10px] border border-red-500/20 transition-colors"
          >
            Simulate Offline Missed Hot Lead (SLA Escalation)
          </button>
          <button
            onClick={handleIdleEscalation}
            className="w-full py-2 bg-red-950/60 hover:bg-red-900 text-red-400 font-bold rounded-lg text-[10px] border border-red-500/20 transition-colors"
          >
            Simulate 10m Counselor Idle (Force SLA Trigger)
          </button>
        </div>
        <p className="text-[10px] text-steelGray italic mt-1 leading-normal">
          Time-skip triggers 16-day shuffles. Offline escalation fires background TL notifications immediately.
        </p>
      </div>

      {/* Industry Mask Toggler */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-steelGray uppercase tracking-wider">
          Active Vertical (Industry Masking)
        </label>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {(['education', 'healthcare', 'real_estate', 'manufacturing', 'it'] as const).map(v => (
            <button
              key={v}
              onClick={() => {
                setIndustryMask(v);
                refreshData();
              }}
              className={`py-2 text-xs font-semibold rounded-lg capitalize border transition-all ${
                industryMask === v 
                  ? 'bg-deepEmerald border-emerald-500 text-white shadow-sm' 
                  : 'bg-midnightOnyx border-platinumSilver/5 text-steelGray hover:text-softLinen'
              }`}
            >
              {v.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Webhook Ingestion Emulator */}
      <div className="space-y-3 bg-midnightOnyx/50 p-3.5 rounded-xl border border-platinumSilver/5">
        <span className="block text-xs font-semibold text-steelGray uppercase tracking-wider">
          Simulate Connector Webhook Inbound
        </span>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="text-[10px] text-steelGray">Source</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as any)}
              className="w-full bg-midnightOnyx border border-platinumSilver/10 rounded p-1.5 text-softLinen"
            >
              <option value="facebook">Facebook Lead Ads</option>
              <option value="justdial">Justdial API</option>
              <option value="connector_hub">Connector Hub</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-steelGray">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="w-full bg-midnightOnyx border border-platinumSilver/10 rounded p-1.5 text-softLinen"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="hot">HOT (Interrupt)</option>
            </select>
          </div>
        </div>

        <button
          onClick={handleInjectWebhook}
          className="w-full py-2 bg-deepEmerald text-white font-bold text-xs rounded-lg hover:bg-emerald-800 transition-colors shadow-md flex items-center justify-center space-x-1"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Fire Ingest Webhook</span>
        </button>
      </div>

      {/* Geo-Fenced Punch In simulator */}
      <div className="space-y-3 bg-midnightOnyx/50 p-3.5 rounded-xl border border-platinumSilver/5">
        <div className="flex items-center space-x-1 text-xs text-steelGray font-semibold uppercase tracking-wider">
          <MapPin className="w-3.5 h-3.5 text-amber-500" />
          <span>Geo-Fenced HR Attendance</span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="text-[10px] text-steelGray">Mock GPS Location</label>
            <select
              value={gpsMock}
              onChange={(e) => setGpsMock(e.target.value as any)}
              className="w-full bg-midnightOnyx border border-platinumSilver/10 rounded p-1.5 text-softLinen"
            >
              <option value="inside">Inside Office (50m)</option>
              <option value="outside">Outside Perimeter (10km)</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-steelGray">Action</label>
            <select
              value={punchType}
              onChange={(e) => setPunchType(e.target.value as any)}
              className="w-full bg-midnightOnyx border border-platinumSilver/10 rounded p-1.5 text-softLinen"
            >
              <option value="punch_in">Punch In</option>
              <option value="punch_out">Punch Out</option>
            </select>
          </div>
        </div>

        <button
          onClick={handlePunchAttendance}
          className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg transition-colors shadow flex items-center justify-center space-x-1"
        >
          <span>Log Punch Event</span>
        </button>

        {punchMessage && (
          <p className={`text-[11px] font-bold text-center mt-1 p-1 rounded font-mono ${
            punchMessage.includes('failed') ? 'bg-red-950/40 text-red-400 border border-red-500/10' : 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/10'
          }`}>
            {punchMessage}
          </p>
        )}
      </div>

      {/* Quick Security opens generator */}
      <div className="p-3 bg-red-950/20 rounded-xl border border-red-500/10 space-y-1.5">
        <span className="block text-[10px] font-bold text-red-400 uppercase tracking-wider">
          Security Threat Sandbox
        </span>
        <p className="text-[10px] text-steelGray leading-normal">
          Evaluate anti-scraping: Click "Open Detail" on card repeatedly to test Captcha (20 opens) or Lockout (50 opens).
        </p>
      </div>

    </div>
  );
};
