import React from 'react';
import { type Lead, type UserProfile, formatCurrency } from '../db/base44BaaS';
import { Clock, Lock, ShieldCheck, ArrowRight } from 'lucide-react';

interface LeadCardProps {
  lead: Lead;
  currentUser: UserProfile;
  industryMask: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  onClaim: (leadId: string) => void;
  onOpenDetails: (leadId: string) => void;
  currencySetting: string;
  regionSetting: 'IN' | 'GLOBAL';
}

export const LeadCard: React.FC<LeadCardProps> = ({
  lead,
  currentUser: _currentUser,
  industryMask,
  onClaim,
  onOpenDetails,
  currencySetting,
  regionSetting
}) => {
  // Label swapping for Industry Masking
  const getLabel = (base: string) => {
    if (base === 'Lead') {
      if (industryMask === 'education') return 'Student';
      if (industryMask === 'healthcare') return 'Patient';
      if (industryMask === 'real_estate') return 'Property Buyer';
      if (industryMask === 'manufacturing') return 'Distributor';
      if (industryMask === 'it') return 'Enterprise Client';
    }
    if (base === 'Counselor') {
      if (industryMask === 'education') return 'Admissions Rep';
      if (industryMask === 'healthcare') return 'Case Manager';
      if (industryMask === 'real_estate') return 'Broker Agent';
      if (industryMask === 'manufacturing') return 'Sales Engineer';
      if (industryMask === 'it') return 'Account Executive';
    }
    return base;
  };

  // Urgent timer clock condition (Day 14 or 15)
  const isUrgent = lead.days_old === 14 || lead.days_old === 15;

  // Webhook drop blur check
  const isWebIngestedUnclaimed = lead.status === 'new_unclaimed';

  // Format revenue if closed won
  const formattedRevenue = lead.status === 'closed_won' 
    ? formatCurrency(lead.revenue, currencySetting, regionSetting)
    : null;

  return (
    <div className="relative group rounded-xl bg-white border border-platinumSilver p-4 shadow-sm hover:shadow-md transition-all duration-200">
      
      {/* 1. Ingestion Card Blur Overlay */}
      {isWebIngestedUnclaimed && (
        <div className="absolute inset-0 z-10 backdrop-blur-[6px] bg-softLinen/40 rounded-xl flex flex-col items-center justify-center p-3 text-center transition-all duration-300">
          <div className="bg-white/95 border border-deepEmerald/30 rounded-xl p-3 shadow-md max-w-[200px] animate-pulse-border">
            <span className="text-[9px] font-bold text-deepEmerald bg-emerald-50 px-2 py-0.5 rounded-full block w-max mx-auto mb-1 uppercase tracking-wider">
              {lead.source.toUpperCase()} Drop
            </span>
            <p className="text-xs font-serif font-bold text-midnightOnyx mb-2">New Webhook Intake</p>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClaim(lead.id);
              }}
              className="w-full py-1.5 bg-deepEmerald text-white font-semibold text-xs rounded-lg hover:bg-emerald-800 transition-colors shadow"
            >
              Claim {getLabel('Lead')}
            </button>
          </div>
        </div>
      )}

      {/* Card Header */}
      <div className="flex items-start justify-between mb-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-steelGray block">
            {getLabel('Lead')} Age: {lead.days_old} Days
          </span>
          <h4 className="font-serif font-bold text-base text-midnightOnyx group-hover:text-deepEmerald transition-colors">
            {lead.name}
          </h4>
        </div>

        {/* Urgency Cue Indicator */}
        {isUrgent && (
          <div className="flex items-center space-x-1 text-red-600 bg-red-50 border border-red-100 rounded px-1.5 py-0.5 animate-bounce">
            <Clock className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold">16d Shuffle Alert!</span>
          </div>
        )}
      </div>

      {/* PII Masked Data Display */}
      <div className="bg-softLinen/50 rounded-lg p-2 border border-platinumSilver/40 space-y-1 mb-3 text-[11px] font-mono text-steelGray">
        <div className="flex items-center justify-between">
          <span>Phone:</span>
          <span className="flex items-center space-x-1">
            <Lock className="w-2.5 h-2.5 text-deepImperialBlue" />
            <span>********</span>
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Email:</span>
          <span className="flex items-center space-x-1">
            <Lock className="w-2.5 h-2.5 text-deepImperialBlue" />
            <span>********</span>
          </span>
        </div>
      </div>

      {/* Audit-Locked details summary */}
      <div className="text-xs space-y-1.5 text-midnightOnyx">
        <div className="flex items-center justify-between">
          <span className="text-steelGray">Source:</span>
          <span className="font-semibold text-deepCharcoal">{lead.source.toUpperCase()}</span>
        </div>
        
        {lead.owner_name && (
          <div className="flex items-center justify-between">
            <span className="text-steelGray">Owner:</span>
            <span className="font-medium truncate max-w-[120px]">{lead.owner_name}</span>
          </div>
        )}

        {formattedRevenue && (
          <div className="flex items-center justify-between bg-emerald-50 border border-emerald-100 text-deepEmerald font-bold px-2 py-0.5 rounded-md">
            <span>Closed Revenue:</span>
            <span>{formattedRevenue}</span>
          </div>
        )}

        {lead.last_comment && (
          <div className="border-t border-platinumSilver/60 pt-1.5 mt-1.5">
            <span className="text-steelGray text-[10px] block font-semibold uppercase tracking-wider">Last Note</span>
            <p className="text-[11px] italic text-deepCharcoal truncate">{lead.last_comment}</p>
          </div>
        )}
      </div>

      {/* Action Footer */}
      {!isWebIngestedUnclaimed && (
        <div className="mt-3 pt-2.5 border-t border-platinumSilver flex items-center justify-between">
          {/* Claim Approval Status details */}
          {lead.approval_status === 'pending' ? (
            <span className="text-[10px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-100 animate-pulse">
              Awaiting Claim Sign-off
            </span>
          ) : (
            <span className="text-[10px] text-steelGray flex items-center space-x-1">
              <ShieldCheck className="w-3.5 h-3.5 text-deepEmerald" />
              <span>RLS Monitored</span>
            </span>
          )}

          <button
            onClick={() => onOpenDetails(lead.id)}
            className="flex items-center space-x-1 text-xs font-bold text-deepImperialBlue hover:text-blue-800 transition-colors"
          >
            <span>Open Detail</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
