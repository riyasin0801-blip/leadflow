import React, { useState } from 'react';
import { db, type Tenant, logAudit, INDUSTRY_ROLE_TEMPLATES } from '../db/base44BaaS';
import { Sparkles, Building2, Mail, Globe, MapPin, CheckCircle2 } from 'lucide-react';

interface OnboardingProps {
  onOnboardingComplete: (newTenant: Tenant) => void;
  onBackToLogin: () => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({
  onOnboardingComplete,
  onBackToLogin
}) => {
  const [companyName, setCompanyName] = useState<string>('');
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [currency, setCurrency] = useState<'₹' | '$' | '£' | '€' | 'AED' | 'AUD' | 'CAD'>('$');
  const [vertical, setVertical] = useState<'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it'>('education');
  const [officeLat, setOfficeLat] = useState<number>(12.9716);
  const [officeLng, setOfficeLng] = useState<number>(77.5946);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showSuccess, setShowSuccess] = useState<boolean>(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !adminEmail.trim()) return;

    setIsSubmitting(true);

    setTimeout(() => {
      const region = currency === '₹' ? 'IN' : 'GLOBAL';
      const newTenant: Tenant = {
        id: `tenant-${Date.now()}`,
        name: companyName,
        admin_email: adminEmail,
        status: 'active',
        currency,
        region,
        office_lat: officeLat,
        office_lng: officeLng,
        vertical: vertical,
        subscriptionTier: 'Starter',
        billingStatus: 'trial',
        paymentHistory: [],
        customFields: [],
        roles: INDUSTRY_ROLE_TEMPLATES[vertical]
      };

      // Add to tenants list
      const tenants = db.getTenants();
      db.setTenants([...tenants, newTenant]);

      // Seed initial dummy admin for this tenant
      const users = db.getUsers();
      const newTenantAdmin = {
        id: `user-admin-${Date.now()}`,
        tenant_id: newTenant.id,
        full_name: `${companyName} Admin`,
        employee_id: 'EMP-ADM-01',
        role: 'role-admin',
        reporting_to_id: null,
        team_id: null,
        photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
        dob: '1985-01-01',
        doj: new Date().toISOString().split('T')[0],
        anniversary: new Date().toISOString().split('T')[0],
        caller_id: '+15550001',
        leave_balances: { paid: 15, unpaid: 10, exhausted: 0 },
        status: 'active' as const,
        is_ojt: false
      };
      db.setUsers([...users, newTenantAdmin]);

      // Log to audit log
      logAudit(
        newTenant.id,
        'system-onboarding',
        'Public Self-Registration',
        null,
        null,
        'tenant_created',
        `Tenant self-registration complete. New blank workspace created with admin ${adminEmail} and currency ${currency}.`
      );

      setIsSubmitting(false);
      setShowSuccess(true);

      setTimeout(() => {
        onOnboardingComplete(newTenant);
      }, 2500);

    }, 1500);
  };

  return (
    <div className="min-h-screen bg-midnightOnyx flex flex-col justify-center items-center p-4 relative overflow-hidden select-none">
      
      {/* Background ambient radial glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-deepEmerald/10 rounded-full blur-[120px] pointer-events-none z-0" />

      {/* Main card */}
      <div className="w-full max-w-lg bg-white/95 rounded-2xl p-8 border border-platinumSilver shadow-2xl relative z-10 space-y-6">
        
        {/* Success Splash Screen */}
        {showSuccess ? (
          <div className="text-center py-8 space-y-4 animate-fade-in">
            <div className="w-16 h-16 bg-emerald-100 border border-emerald-300 rounded-full flex items-center justify-center mx-auto text-deepEmerald">
              <CheckCircle2 className="w-10 h-10 animate-bounce" />
            </div>
            <h2 className="text-2xl font-serif font-bold text-midnightOnyx">Workspace Created!</h2>
            <p className="text-xs text-steelGray">
              Redirecting you to your blank, zero-data {companyName} workspace console.
            </p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="text-center space-y-2">
              <div className="w-10 h-10 bg-deepEmerald rounded-xl flex items-center justify-center font-serif text-lg font-bold text-softLinen mx-auto border border-emerald-500/20 shadow-md">
                LF
              </div>
              <h2 className="text-3xl font-serif font-bold text-midnightOnyx tracking-tight">
                Register New Tenant Workspace
              </h2>
              <p className="text-xs text-steelGray max-w-xs mx-auto">
                Create a blank corporate database instance and configure regional currency and office geo-fencing.
              </p>
            </div>

            {/* Registration Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Company name */}
              <div>
                <label className="block text-[10px] font-semibold text-midnightOnyx uppercase tracking-wider mb-1">
                  Company / Organization Name *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Corporation"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full bg-softLinen border border-platinumSilver text-sm rounded-lg pl-10 pr-3 py-2.5 focus:ring-1 focus:ring-deepEmerald focus:outline-none"
                  />
                  <Building2 className="absolute left-3 top-3.5 w-4 h-4 text-steelGray" />
                </div>
              </div>

              {/* Admin Email */}
              <div>
                <label className="block text-[10px] font-semibold text-midnightOnyx uppercase tracking-wider mb-1">
                  Workspace Administrator Email *
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder="admin@company.com"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full bg-softLinen border border-platinumSilver text-sm rounded-lg pl-10 pr-3 py-2.5 focus:ring-1 focus:ring-deepEmerald focus:outline-none"
                  />
                  <Mail className="absolute left-3 top-3.5 w-4 h-4 text-steelGray" />
                </div>
              </div>

              {/* Industry Vertical Tabs */}
              <div>
                <label className="block text-[10px] font-semibold text-midnightOnyx uppercase tracking-wider mb-1.5">
                  Select Industry Vertical *
                </label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {(['education', 'healthcare', 'real_estate', 'manufacturing', 'it'] as const).map(ind => {
                    const labels = {
                      education: 'Education',
                      healthcare: 'Healthcare',
                      real_estate: 'Real Estate',
                      manufacturing: 'Manufacturing',
                      it: 'IT / Software'
                    };
                    const isSelected = vertical === ind;
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setVertical(ind)}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-all duration-200 ${
                          isSelected
                            ? 'bg-deepEmerald border-deepEmerald text-white shadow-sm'
                            : 'bg-softLinen border-platinumSilver text-steelGray hover:text-midnightOnyx hover:border-steelGray'
                        }`}
                      >
                        {labels[ind]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Currency Settings */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold text-midnightOnyx uppercase tracking-wider mb-1">
                    Normal Currency Settings
                  </label>
                  <div className="relative">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as any)}
                      className="w-full bg-softLinen border border-platinumSilver text-sm rounded-lg pl-10 pr-3 py-2.5 focus:ring-1 focus:ring-deepEmerald focus:outline-none appearance-none"
                    >
                      <option value="₹">INR (₹) — Lakh/Crore</option>
                      <option value="$">USD ($)</option>
                      <option value="£">GBP (£)</option>
                      <option value="€">EUR (€)</option>
                      <option value="AED">AED</option>
                      <option value="CAD">CAD</option>
                      <option value="AUD">AUD</option>
                    </select>
                    <Globe className="absolute left-3 top-3.5 w-4 h-4 text-steelGray pointer-events-none" />
                  </div>
                </div>

                <div className="bg-slate-50 border border-platinumSilver p-2.5 rounded-lg flex flex-col justify-center">
                  <span className="text-[9px] text-steelGray uppercase tracking-wider font-bold">Numeric Formatting</span>
                  <span className="text-xs font-mono font-bold text-deepCharcoal mt-0.5">
                    {currency === '₹' ? 'Lakh / Crore Roster' : 'Million / Billion Roster'}
                  </span>
                </div>
              </div>

              {/* Office coordinate maps mock */}
              <div className="space-y-2">
                <label className="block text-[10px] font-semibold text-midnightOnyx uppercase tracking-wider">
                  Office GPS Headquarters coordinates (Geo-fencing)
                </label>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="relative">
                    <input
                      type="number"
                      step="0.0001"
                      required
                      value={officeLat}
                      onChange={(e) => setOfficeLat(parseFloat(e.target.value))}
                      className="w-full bg-softLinen border border-platinumSilver rounded p-2 pl-8 focus:ring-1 focus:ring-deepEmerald"
                    />
                    <MapPin className="absolute left-2 top-2.5 w-3.5 h-3.5 text-steelGray" />
                    <span className="absolute right-2 top-2.5 text-[8px] text-steelGray">Latitude</span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.0001"
                      required
                      value={officeLng}
                      onChange={(e) => setOfficeLng(parseFloat(e.target.value))}
                      className="w-full bg-softLinen border border-platinumSilver rounded p-2 pl-8 focus:ring-1 focus:ring-deepEmerald"
                    />
                    <MapPin className="absolute left-2 top-2.5 w-3.5 h-3.5 text-steelGray" />
                    <span className="absolute right-2 top-2.5 text-[8px] text-steelGray">Longitude</span>
                  </div>
                </div>
                <p className="text-[10px] text-steelGray italic leading-normal">
                  All employee punch actions will validate GPS coords within 500 meters of these settings.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col space-y-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 bg-deepEmerald text-white font-bold rounded-lg hover:bg-emerald-800 transition-colors shadow-md flex items-center justify-center space-x-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isSubmitting ? 'Registering...' : 'Provision Workspace Instance'}</span>
                </button>
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="w-full py-2 text-xs font-semibold text-deepImperialBlue hover:text-blue-800 transition-colors"
                >
                  Back to Sign-in Panel
                </button>
              </div>

            </form>
          </>
        )}
      </div>
    </div>
  );
};
