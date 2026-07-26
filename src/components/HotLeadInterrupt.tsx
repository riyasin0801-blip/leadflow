import React, { useState, useEffect } from 'react';
import { type Lead, type UserProfile, logAudit } from '../db/base44BaaS';
import { Flame, ShieldAlert, Phone, Check } from 'lucide-react';

interface HotLeadInterruptProps {
  lead: Lead;
  currentUser: UserProfile;
  onResolve: (leadId: string, outcome: string, rating: number, comment: string, recordingUrl?: string) => void;
}

export const HotLeadInterrupt: React.FC<HotLeadInterruptProps> = ({ 
  lead, 
  currentUser, 
  onResolve 
}) => {
  const [unmasked, setUnmasked] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<'actions' | 'calling' | 'dispose'>('actions');
  const [disposition, setDisposition] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [rating, setRating] = useState<number>(3);
  
  // Dialer states
  const [isAutoDial, setIsAutoDial] = useState<boolean>(true);
  const [callDuration, setCallDuration] = useState<number>(0);
  const [callStatus, setCallStatus] = useState<'ringing' | 'connected' | 'completed'>('ringing');
  const [attachRecording, setAttachRecording] = useState<boolean>(true);
  const [openTime] = useState<number>(Date.now());

  // 10-minute stuck alert trigger logic
  useEffect(() => {
    const checkTimer = setInterval(() => {
      const elapsed = Date.now() - openTime;
      // 10 real minutes (600,000 ms) SLA timeout
      if (elapsed >= 600000) { 
        // We write an audit log trigger indicating stuck rep
        logAudit(
          lead.tenant_id,
          'system',
          'Sales SLA Monitor',
          lead.id,
          lead.name,
          'rep_unresponsive_alert',
          `AUTO ALERT: counselor ${currentUser.full_name} is unresponsive on active Hot Lead interrupt for ${lead.name} (SLA timeout exceeded). Team Leader notified.`
        );
        clearInterval(checkTimer);
      }
    }, 5000);
    return () => clearInterval(checkTimer);
  }, [lead, currentUser, openTime]);

  // Calling timer simulation
  useEffect(() => {
    let callTimer: any;
    if (activeView === 'calling') {
      setCallStatus('ringing');
      setCallDuration(0);
      
      const ringTimeout = setTimeout(() => {
        setCallStatus('connected');
      }, 3000);

      callTimer = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);

      return () => {
        clearTimeout(ringTimeout);
        clearInterval(callTimer);
      };
    }
  }, [activeView]);

  const handleUnmask = () => {
    if (!unmasked) {
      setUnmasked(true);
      logAudit(
        lead.tenant_id,
        currentUser.id,
        currentUser.full_name,
        lead.id,
        lead.name,
        'unmask_interrupt',
        `Unmasked HOT lead details on Forced Interrupt modal (Phone: ${lead.phone})`
      );
    }
  };

  const handleStartCall = () => {
    handleUnmask();
    setActiveView('calling');
  };

  const handleEndCall = () => {
    setCallStatus('completed');
    setActiveView('dispose');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposition) return;
    const recUrl = attachRecording ? `https://storage.base44.sh/${lead.tenant_id}/calls/rec-hot-${lead.id}.mp3` : undefined;
    onResolve(lead.id, disposition, rating, comment, recUrl);
  };

  const phoneDisplay = unmasked ? lead.phone : '********';
  const emailDisplay = unmasked ? lead.email : '********';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-md bg-midnightOnyx/75 p-4 transition-all select-none">
      <div className="w-full max-w-lg bg-white/95 rounded-3xl p-6 border border-red-500/30 shadow-2xl flex flex-col relative overflow-hidden">
        {/* Top ambient color strip */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-red-600 via-amber-500 to-red-600" />
        
        {/* Header */}
        <div className="flex items-center space-x-3 mb-5">
          <div className="p-2.5 bg-red-100 rounded-full animate-bounce">
            <Flame className="w-6 h-6 text-red-600 fill-current" />
          </div>
          <div>
            <h2 className="text-xl font-serif font-bold text-red-900 tracking-tight flex items-center">
              HOT LEAD INTERRUPT!
            </h2>
            <p className="text-[10px] text-steelGray">
              Sales accountability forced action protocol active. Immediate disposition required.
            </p>
          </div>
        </div>

        {/* Lead details summary */}
        <div className="bg-softLinen/70 rounded-xl p-4 border border-platinumSilver mb-4 space-y-3">
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-[9px] text-steelGray block font-bold uppercase">Student Name</span>
              <span className="font-serif text-sm font-bold text-midnightOnyx">{lead.name}</span>
            </div>
            <div>
              <span className="text-[9px] text-steelGray block font-bold uppercase">Course Specialty</span>
              <span className="font-bold text-deepImperialBlue">{lead.customFieldValues?.course || 'Executive MBA'}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs border-t border-platinumSilver/60 pt-2">
            <div>
              <span className="text-[9px] text-steelGray block font-bold uppercase">Lead Score Indicator</span>
              <span className="font-bold text-red-600">ENGAGEMENT SCORE: {lead.priority === 'hot' ? '95 / 100' : '80 / 100'}</span>
            </div>
            <div>
              <span className="text-[9px] text-steelGray block font-bold uppercase">Channel Source</span>
              <span className="font-semibold text-deepCharcoal">{lead.source.toUpperCase()}</span>
            </div>
          </div>

          {/* Contact Fields with unmask control */}
          <div className="space-y-2 border-t border-platinumSilver/60 pt-2 text-xs">
            <div className="flex justify-between">
              <div>
                <span className="text-steelGray">Phone: </span>
                <span className="font-mono font-bold tracking-wider">{phoneDisplay}</span>
              </div>
              <div>
                <span className="text-steelGray">Email: </span>
                <span className="font-mono tracking-wider text-right">{emailDisplay}</span>
              </div>
            </div>

            {!unmasked && (
              <button
                type="button"
                onClick={handleUnmask}
                className="w-full mt-2 py-1.5 bg-deepImperialBlue hover:bg-blue-800 text-white rounded-lg text-[10px] font-bold transition-colors"
              >
                Reveal Secure Vault Contact Details
              </button>
            )}
          </div>

          {/* History / Prior Comments */}
          {lead.comments && lead.comments.length > 0 && (
            <div className="border-t border-platinumSilver/60 pt-2">
              <span className="text-[9px] text-steelGray block font-bold uppercase mb-1">Previous Counseling History</span>
              <div className="max-h-20 overflow-y-auto bg-white/50 p-2 rounded text-[10px] text-deepCharcoal italic">
                {lead.comments.map((c, i) => (
                  <p key={i} className="border-b border-platinumSilver/20 pb-1 mb-1 last:border-b-0 last:mb-0">• {c}</p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* View 1: Default actions Selector */}
        {activeView === 'actions' && (
          <div className="space-y-3">
            <button
              onClick={handleStartCall}
              className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl flex items-center justify-center space-x-2 shadow-md transition-colors"
            >
              <Phone className="w-4 h-4 text-white fill-current" />
              <span>Call Lead Now</span>
            </button>
            <button
              onClick={() => setActiveView('dispose')}
              className="w-full py-3 bg-deepCharcoal hover:bg-slate-700 text-softLinen font-bold rounded-xl flex items-center justify-center space-x-1.5 transition-colors border border-platinumSilver/10"
            >
              <Check className="w-4 h-4" />
              <span>Proceed to Manual Disposition</span>
            </button>
          </div>
        )}

        {/* View 2: Calling simulation */}
        {activeView === 'calling' && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5 text-center space-y-4 animate-pulse">
            <div className="flex justify-center space-x-2 items-center text-red-800 font-bold text-sm">
              <Phone className="w-4 h-4 animate-bounce" />
              <span>
                {callStatus === 'ringing' ? 'OUTBOUND DIAL: RINGING...' : `CALL ACTIVE — DURATION: ${callDuration}s`}
              </span>
            </div>
            
            <div className="flex justify-center items-center space-x-4">
              <label className="flex items-center space-x-1.5 text-xs text-steelGray cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAutoDial}
                  onChange={(e) => setIsAutoDial(e.target.checked)}
                  className="rounded text-deepEmerald border-platinumSilver"
                />
                <span>Auto-Record active</span>
              </label>
            </div>

            <button
              onClick={handleEndCall}
              className="w-full py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs"
            >
              Hang Up Call & Log Disposition
            </button>
          </div>
        )}

        {/* View 3: Disposition Form */}
        {activeView === 'dispose' && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-[10px] font-bold text-midnightOnyx mb-1 uppercase">
                Counseling Outcome *
              </label>
              <select
                value={disposition}
                onChange={(e) => setDisposition(e.target.value)}
                required
                className="w-full border border-platinumSilver bg-white text-xs rounded-lg p-2.5 focus:ring-1 focus:ring-deepEmerald"
              >
                <option value="">-- Choose Disposition --</option>
                <option value="Connected - Followup Scheduled">Connected - Followup Scheduled</option>
                <option value="Busy - Retry Later">Busy - Retry Later</option>
                <option value="Not Interested - Archive">Not Interested - Archive</option>
                <option value="Closed Won / Onboarded">Closed Won / Onboarded</option>
                <option value="Spam / Invalid Lead">Spam / Invalid Lead</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-midnightOnyx mb-1 uppercase">
                  Counseling Rating
                </label>
                <div className="flex space-x-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`w-6 h-6 rounded text-xs font-bold transition-all ${
                        rating >= star ? 'bg-amber-500 text-white shadow-sm' : 'bg-platinumSilver text-steelGray'
                      }`}
                    >
                      {star}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="flex items-end justify-end">
                <span className="flex items-center space-x-1 text-[9px] text-red-600 bg-red-50 p-1.5 rounded border border-red-200">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Lock Active</span>
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-midnightOnyx mb-1 uppercase">
                Interaction Note *
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
                rows={2}
                placeholder="Details of student response..."
                className="w-full border border-platinumSilver bg-white text-xs rounded-lg p-2 focus:ring-1 focus:ring-deepEmerald"
              />
            </div>

            {callDuration > 0 && (
              <div className="flex items-center space-x-2 bg-emerald-50 border border-emerald-100 p-2.5 rounded-lg text-[10px] text-emerald-800">
                <input
                  type="checkbox"
                  checked={attachRecording}
                  onChange={(e) => setAttachRecording(e.target.checked)}
                  className="rounded text-deepEmerald border-emerald-200"
                />
                <span className="font-semibold">Attach Call Recording ({callDuration}s duration) to disposition report</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!disposition || !comment.trim()}
              className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-all shadow-md ${
                disposition && comment.trim()
                  ? 'bg-deepEmerald text-white hover:bg-emerald-800'
                  : 'bg-platinumSilver text-steelGray cursor-not-allowed'
              }`}
            >
              Submit Counseling Report & Clear Lock
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
