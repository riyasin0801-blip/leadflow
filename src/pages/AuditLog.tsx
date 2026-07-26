import React, { useState, useEffect } from 'react';
import { type UserProfile, type AuditEntry, type CallLog, db, type Lead, getPermissionActions } from '../db/base44BaaS';
import { ShieldCheck, Calendar, Lock, Play, Pause, FileText, Search } from 'lucide-react';

interface AuditLogProps {
  currentUser: UserProfile;
  leads: Lead[];
}

export const AuditLog: React.FC<AuditLogProps> = ({ currentUser, leads }) => {
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [activePlayCallId, setActivePlayCallId] = useState<string | null>(null);
  const [auditFilter, setAuditFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    setAuditLogs(db.getAuditLogs());
    setCallLogs(db.getCallLogs());
  }, [leads]);

  // Evaluate RBAC permissions from the centralized matrix
  const actions = getPermissionActions(currentUser.tenant_id, currentUser.role, 'audit_logs');
  const hasAuditLogAccess = actions.read !== 'none';

  // Apply RLS and permissions scope isolation
  const filteredAudits = auditLogs
    .filter(log => log.tenant_id === currentUser.tenant_id) // Tenant Isolation
    .filter(log => {
      // Scoping
      if (actions.read === 'own') return log.user_id === currentUser.id;
      if (actions.read === 'team') {
        const teamUsers = db.getUsers().filter(u => u.team_id === currentUser.team_id).map(u => u.id);
        return teamUsers.includes(log.user_id) || log.user_id === currentUser.id;
      }
      return true; // 'all'
    })
    .filter(log => {
      if (auditFilter === 'all') return true;
      return log.action === auditFilter;
    })
    .filter(log => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        log.user_name.toLowerCase().includes(q) ||
        (log.lead_name && log.lead_name.toLowerCase().includes(q)) ||
        log.details.toLowerCase().includes(q)
      );
    });

  const filteredCallLogs = callLogs
    .filter(log => log.tenant_id === currentUser.tenant_id)
    .filter(log => {
      if (actions.read === 'own') return log.user_id === currentUser.id;
      if (actions.read === 'team') {
        const teamUsers = db.getUsers().filter(u => u.team_id === currentUser.team_id).map(u => u.id);
        return teamUsers.includes(log.user_id) || log.user_id === currentUser.id;
      }
      return true;
    });

  // Simulated status snapshotting (7 Days Ago vs Current Status)
  const getSnapshotItems = () => {
    return [
      {
        name: 'Aarav Singhania',
        vertical: 'Education',
        status7DaysAgo: 'new_unclaimed',
        currentStatus: 'claimed_p1',
        owner: 'Rohan Gupta',
        details: 'Claimed and approved by प्रियंका (TL) on Day 2.'
      },
      {
        name: 'Ishaan Deshmukh',
        vertical: 'Education',
        status7DaysAgo: 'claimed_p1',
        currentStatus: 'shuffled',
        owner: 'Karan Malhotra',
        details: 'Day 16 automatic lifecycle shuffle re-assigned from Rohan Gupta.'
      },
      {
        name: 'Meera Nair',
        vertical: 'Education',
        status7DaysAgo: 'claimed_p1',
        currentStatus: 'deadpool',
        owner: 'None (Deadpool)',
        details: 'Day 30 reached without resolution. Expired to Deadpool vault.'
      },
      {
        name: 'Vijay Mallya',
        vertical: 'Education',
        status7DaysAgo: 'claimed_p1',
        currentStatus: 'closed_won',
        owner: 'Rohan Gupta',
        details: 'Closed registration deal worth INR 1.5 Lakh.'
      }
    ];
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'new_unclaimed': return 'bg-slate-100 text-slate-700 border border-slate-200';
      case 'claimed_p1': return 'bg-blue-100 text-blue-800 border border-blue-200';
      case 'shuffled': return 'bg-amber-100 text-amber-800 border border-amber-200';
      case 'deadpool': return 'bg-red-100 text-red-800 border border-red-200';
      case 'closed_won': return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'new_unclaimed': return 'Unclaimed Pool';
      case 'claimed_p1': return 'Phase 1 Active';
      case 'shuffled': return 'Rotated P2';
      case 'deadpool': return 'Deadpool';
      case 'closed_won': return 'Closed Won';
      default: return status;
    }
  };

  return (
    <div className="space-y-6 select-none p-2">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 gap-4">
        <div>
          <h2 className="text-3xl font-serif font-bold text-midnightOnyx">
            Immutable Audit Trail & Call Vault
          </h2>
          <p className="text-sm text-steelGray">
            Regulatory compliance logs, RLS checks, and status snapshotting history timelines.
          </p>
        </div>

        <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-xl border border-platinumSilver shadow-sm text-xs font-semibold text-deepImperialBlue">
          <Lock className="w-3.5 h-3.5" />
          <span>History Lockdown: READ-ONLY (Admin Head Write Bypass)</span>
        </div>
      </div>

      {/* Grid: Status Snapshotting vs Audio Recorder Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Status Snapshotting (7 Days Ago vs Current Status) */}
        <div className="bg-white rounded-xl border border-platinumSilver p-5 shadow-sm">
          <h3 className="text-lg font-serif font-bold text-midnightOnyx mb-1 flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-deepImperialBlue" />
            <span>Pipeline Status Snapshotting</span>
          </h3>
          <p className="text-xs text-steelGray mb-4">
            Visual progression comparisons of lead state metrics over a 7-day lookback window.
          </p>

          <div className="space-y-4">
            {getSnapshotItems().map((item, idx) => (
              <div key={idx} className="border border-platinumSilver rounded-lg p-3 text-xs bg-softLinen/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-midnightOnyx text-sm">{item.name}</span>
                  <span className="text-[10px] text-steelGray uppercase tracking-wider font-semibold">{item.vertical}</span>
                </div>
                <div className="flex items-center space-x-3 text-[11px] font-mono">
                  <div className="flex flex-col">
                    <span className="text-[9px] text-steelGray">7 Days Ago</span>
                    <span className={`px-2 py-0.5 rounded text-center font-bold ${getStatusBadgeClass(item.status7DaysAgo)}`}>
                      {getStatusLabel(item.status7DaysAgo)}
                    </span>
                  </div>
                  <span className="text-steelGray font-bold text-sm">→</span>
                  <div className="flex flex-col">
                    <span className="text-[9px] text-steelGray">Current Status</span>
                    <span className={`px-2 py-0.5 rounded text-center font-bold ${getStatusBadgeClass(item.currentStatus)}`}>
                      {getStatusLabel(item.currentStatus)}
                    </span>
                  </div>
                  <div className="flex-1 text-right">
                    <span className="text-[9px] text-steelGray block">Owner</span>
                    <span className="font-semibold text-deepCharcoal">{item.owner}</span>
                  </div>
                </div>
                <p className="text-[11px] text-steelGray border-t border-platinumSilver/60 pt-1.5 italic">
                  Note: {item.details}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Outbound call recordings directory */}
        <div className="bg-white rounded-xl border border-platinumSilver p-5 shadow-sm flex flex-col">
          <h3 className="text-lg font-serif font-bold text-midnightOnyx mb-1 flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-deepEmerald" />
            <span>Call Recordings Directory</span>
          </h3>
          <p className="text-xs text-steelGray mb-4">
            Outbound counselor record logs, duration validation, and RAG indexable AI summaries.
          </p>

          <div className="space-y-4 flex-1 overflow-y-auto max-h-[380px]">
            {filteredCallLogs.map(call => {
              const isPlaying = activePlayCallId === call.id;
              return (
                <div key={call.id} className="border border-platinumSilver rounded-lg p-3 bg-white text-xs space-y-2 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-midnightOnyx">{call.lead_name}</p>
                      <p className="text-[10px] text-steelGray">Placed by: {call.user_name}</p>
                    </div>

                    <button
                      onClick={() => setActivePlayCallId(isPlaying ? null : call.id)}
                      className={`p-2 rounded-full border transition-all ${
                        isPlaying 
                          ? 'bg-red-50 text-red-600 border-red-200' 
                          : 'bg-emerald-50 text-deepEmerald border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Play Waveform animation if playing */}
                  {isPlaying && (
                    <div className="flex items-center justify-center space-x-1 py-1.5 bg-slate-50 border border-slate-100 rounded-lg">
                      <span className="w-1 h-3 bg-deepEmerald animate-bounce" style={{ animationDelay: '0.1s' }} />
                      <span className="w-1 h-5 bg-deepEmerald animate-bounce" style={{ animationDelay: '0.2s' }} />
                      <span className="w-1 h-2 bg-deepEmerald animate-bounce" style={{ animationDelay: '0.3s' }} />
                      <span className="w-1 h-6 bg-deepEmerald animate-bounce" style={{ animationDelay: '0.4s' }} />
                      <span className="w-1 h-4 bg-deepEmerald animate-bounce" style={{ animationDelay: '0.5s' }} />
                      <span className="w-1.5 font-mono text-[10px] text-steelGray pl-2">Playing Call Recording...</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-steelGray font-mono">
                    <span>Outcome: <strong className="text-deepCharcoal">{call.outcome}</strong></span>
                    <span>Duration: <strong className="text-deepCharcoal">{call.duration}s</strong></span>
                  </div>

                  <div className="bg-softLinen p-2 rounded text-[11px] leading-relaxed border border-platinumSilver/50 italic text-deepCharcoal">
                    {call.ai_summary}
                  </div>
                </div>
              );
            })}

            {filteredCallLogs.length === 0 && (
              <div className="py-12 text-center text-xs text-steelGray italic border border-dashed border-platinumSilver rounded-xl flex-1 flex flex-col items-center justify-center">
                <FileText className="w-8 h-8 text-platinumSilver mb-2" />
                <span>No call recordings simulated yet in this workspace session.</span>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Immutable General Audit logs table */}
      <div className="bg-white rounded-xl border border-platinumSilver p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 mb-4 gap-4">
          <h3 className="text-lg font-serif font-bold text-midnightOnyx">
            Immutable Activity Log
          </h3>
          <div className="flex items-center space-x-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Search operators or target..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-white border border-platinumSilver text-xs rounded-lg pl-7 pr-2.5 py-1.5 focus:ring-1 focus:ring-deepEmerald focus:outline-none w-48 font-sans"
              />
              <Search className="absolute left-2.5 top-2.5 w-3 h-3 text-steelGray" />
            </div>
            <select
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              className="bg-white border border-platinumSilver text-xs rounded-lg p-2 focus:ring-1 focus:ring-deepEmerald"
            >
              <option value="all">All Logs</option>
              <option value="unmask">Unmask Actions</option>
              <option value="claim_request">Claim Requests</option>
              <option value="claim_approved">Claim Approvals</option>
              <option value="call_recording">Call Recording summaries</option>
              <option value="deactivate_killswitch">Killswitch Activations</option>
              <option value="security_lockout">Security lockouts</option>
              <option value="attendance_punch">Attendance</option>
            </select>
          </div>
        </div>

        {!hasAuditLogAccess ? (
          <div className="py-12 text-center text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl max-w-lg mx-auto p-6 space-y-3">
            <Lock className="w-8 h-8 mx-auto" />
            <h4 className="font-serif font-bold text-sm">Row Level Security Restriction</h4>
            <p className="leading-relaxed">
              Your active role (<strong>{currentUser.role}</strong>) does not possess global compliance clearance. Access to the immutable security audit log is restricted to Admin Head, HR Admin, VP, Business Head, and Founder roles.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[300px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-platinumSilver text-[10px] font-semibold text-steelGray uppercase tracking-wider bg-softLinen/50">
                  <th className="py-2.5 px-4 rounded-l-lg">Timestamp</th>
                  <th className="py-2.5 px-4">Operator</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Target Record</th>
                  <th className="py-2.5 px-4 rounded-r-lg">Details Description</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {filteredAudits.map(log => (
                  <tr key={log.id} className="border-b border-platinumSilver last:border-b-0 hover:bg-softLinen/30">
                    <td className="py-3 px-4 font-mono text-[10px] text-steelGray">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-semibold text-deepCharcoal">
                      {log.user_name}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-bold font-mono uppercase tracking-wider ${
                        log.action === 'security_lockout' || log.action.includes('unmask')
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : log.action.includes('claim')
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-deepImperialBlue font-semibold">
                      {log.lead_name || 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-steelGray">
                      {log.details}
                    </td>
                  </tr>
                ))}

                {filteredAudits.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-steelGray italic">
                      No matching audit logs recorded in this session.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};
