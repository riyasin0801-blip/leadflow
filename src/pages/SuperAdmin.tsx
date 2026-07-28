import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../config';
import { db, type Tenant, SUBSCRIPTION_TIERS, logAudit, offboardTenantAsync, cancelOffboardTenantAsync, exportCompliancePackageAsync, onboardNewCompanyAsync, fetchTenantsAsync } from '../db/base44BaaS';
import { Building, ShieldCheck, AlertTriangle, RefreshCcw, Activity, Download, Undo2, Trash2, Plus, X, Copy, MessageSquare } from 'lucide-react';

export const SuperAdmin: React.FC = () => {
  const [tenants, setTenants] = useState<Tenant[]>(() => db.getTenants());
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  useEffect(() => {
    fetchTenantsAsync().then(data => {
      if (data && data.length > 0) {
        setTenants(data);
      }
    });
  }, []);

  // Onboard New Company modal states
  const [showOnboardModal, setShowOnboardModal] = useState<boolean>(false);
  const [onboardOrgName, setOnboardOrgName] = useState<string>('');
  const [onboardFullName, setOnboardFullName] = useState<string>('');
  const [onboardEmail, setOnboardEmail] = useState<string>('');
  const [onboardPhone, setOnboardPhone] = useState<string>('');
  const [onboardWhatsapp, setOnboardWhatsapp] = useState<string>('');
  const [onboardPassword, setOnboardPassword] = useState<string>('password123');
  const [onboardVertical, setOnboardVertical] = useState<'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it'>('education');
  const [onboardTier, setOnboardTier] = useState<'Starter' | 'Growth' | 'Enterprise'>('Growth');
  const [onboardLoading, setOnboardLoading] = useState<boolean>(false);
  const [onboardMsg, setOnboardMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Welcome email popup state
  const [createdCompanyPackage, setCreatedCompanyPackage] = useState<{
    org_name: string;
    full_name: string;
    email: string;
    password: string;
    phone?: string;
    whatsapp?: string;
  } | null>(null);

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardMsg(null);
    setOnboardLoading(true);

    try {
      const res = await onboardNewCompanyAsync({
        org_name: onboardOrgName,
        full_name: onboardFullName,
        employee_id: onboardEmail,
        password: onboardPassword,
        phone: onboardPhone,
        whatsapp: onboardWhatsapp,
        vertical: onboardVertical,
        subscriptionTier: onboardTier
      });

      if (res.error) {
        setOnboardMsg({ type: 'error', text: res.error });
      } else {
        setTenants(db.getTenants());
        setCreatedCompanyPackage({
          org_name: onboardOrgName,
          full_name: onboardFullName,
          email: onboardEmail,
          password: onboardPassword || 'password123',
          phone: onboardPhone,
          whatsapp: onboardWhatsapp
        });
        setShowOnboardModal(false);
        setOnboardOrgName('');
        setOnboardFullName('');
        setOnboardEmail('');
        setOnboardPhone('');
        setOnboardWhatsapp('');
        setOnboardMsg(null);
      }
    } catch (err: any) {
      setOnboardMsg({ type: 'error', text: err.message || 'Onboarding failed.' });
    } finally {
      setOnboardLoading(false);
    }
  };

  const handleOffboard = async (tenantId: string) => {
    if (confirm('Are you sure you want to initiate tenant offboarding? This will block user logins and schedule a 30-day soft-delete grace period.')) {
      await offboardTenantAsync(tenantId);
      const updated = tenants.map(t => t.id === tenantId ? { ...t, status: 'pending_deletion' as const } : t);
      db.setTenants(updated);
      setTenants(updated);
      if (selectedTenant && selectedTenant.id === tenantId) {
        setSelectedTenant({ ...selectedTenant, status: 'pending_deletion' });
      }
    }
  };

  const handleCancelOffboard = async (tenantId: string) => {
    await cancelOffboardTenantAsync(tenantId);
    const updated = tenants.map(t => t.id === tenantId ? { ...t, status: 'active' as const } : t);
    db.setTenants(updated);
    setTenants(updated);
    if (selectedTenant && selectedTenant.id === tenantId) {
      setSelectedTenant({ ...selectedTenant, status: 'active' });
    }
  };

  const handleExportCompliance = async (tenantId: string) => {
    const res = await exportCompliancePackageAsync(tenantId);
    if (res.downloadUrl) {
      window.open(`${API_BASE_URL}${res.downloadUrl}`, '_blank');
    } else {
      alert(res.error || 'Export failed');
    }
  };
  
  const handleStatusToggle = (tenantId: string) => {
    const updated = tenants.map(t => {
      if (t.id === tenantId) {
        const nextStatus = t.status === 'active' ? 'suspended' : 'active';
        logAudit(
          'platform-yugantar',
          'user-superadmin',
          'Super Admin',
          null,
          null,
          'tenant_status_change',
          `Tenant workspace ${t.name} (${t.id}) status set to ${nextStatus.toUpperCase()}`
        );
        return { ...t, status: nextStatus as any };
      }
      return t;
    });
    db.setTenants(updated);
    setTenants(updated);
    if (selectedTenant && selectedTenant.id === tenantId) {
      setSelectedTenant(updated.find(t => t.id === tenantId) || null);
    }
  };

  const handleTierChange = (tenantId: string, tier: 'Starter' | 'Growth' | 'Enterprise') => {
    const updated = tenants.map(t => {
      if (t.id === tenantId) {
        logAudit(
          'platform-yugantar',
          'user-superadmin',
          'Super Admin',
          null,
          null,
          'tenant_plan_upgrade',
          `Tenant workspace ${t.name} subscription updated from ${t.subscriptionTier} to ${tier}`
        );
        return { ...t, subscriptionTier: tier };
      }
      return t;
    });
    db.setTenants(updated);
    setTenants(updated);
    if (selectedTenant && selectedTenant.id === tenantId) {
      setSelectedTenant(updated.find(t => t.id === tenantId) || null);
    }
  };

  const totalTenants = tenants.length;
  const activeTenants = tenants.filter(t => t.status === 'active').length;
  const suspendedTenants = tenants.filter(t => t.status === 'suspended').length;
  const totalRevenue = tenants.reduce((acc, t) => {
    const activeSeats = db.getUsers().filter(u => u.tenant_id === t.id).length;
    const tierCost = t.subscriptionTier === 'Enterprise' ? 250 : t.subscriptionTier === 'Growth' ? 75 : 15;
    return acc + (activeSeats * tierCost);
  }, 0);

  return (
    <div className="p-6 space-y-6 max-h-screen overflow-y-auto w-full select-none">
      {/* Header */}
      <div className="flex justify-between items-center bg-white border border-platinumSilver p-6 rounded-2xl shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-6 h-6 text-deepEmerald" />
            <h1 className="text-2xl font-serif font-bold text-midnightOnyx">Yugantar Ventures Platform Owner Console</h1>
          </div>
          <p className="text-xs text-steelGray">
            Platform-wide settings, subscription controls, and tenant isolation directories.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => setShowOnboardModal(true)}
            className="px-4 py-2.5 bg-deepEmerald hover:bg-emerald-900 text-white rounded-xl text-xs font-bold transition-all shadow flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-300" />
            <span>🏢 Onboard New Company</span>
          </button>
          <div className="flex items-center space-x-2 bg-red-50 border border-red-200 px-4 py-2.5 rounded-xl text-red-700 text-xs font-semibold">
            <Activity className="w-4 h-4 text-red-500 animate-pulse" />
            <span>RLS Enforced: Platform Owner zero-data visibility active.</span>
          </div>
        </div>
      </div>

      {/* Aggregate Stats Cards */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-white border border-platinumSilver p-5 rounded-2xl shadow-sm space-y-2">
          <span className="text-[10px] uppercase font-bold text-steelGray tracking-wider">Total Onboarded Clients</span>
          <p className="text-3xl font-serif font-bold text-midnightOnyx">{totalTenants}</p>
        </div>
        <div className="bg-white border border-platinumSilver p-5 rounded-2xl shadow-sm space-y-2">
          <span className="text-[10px] uppercase font-bold text-steelGray tracking-wider">Active Instances</span>
          <p className="text-3xl font-serif font-bold text-emerald-600">{activeTenants}</p>
        </div>
        <div className="bg-white border border-platinumSilver p-5 rounded-2xl shadow-sm space-y-2">
          <span className="text-[10px] uppercase font-bold text-steelGray tracking-wider">Suspended Instances</span>
          <p className="text-3xl font-serif font-bold text-red-600">{suspendedTenants}</p>
        </div>
        <div className="bg-white border border-platinumSilver p-5 rounded-2xl shadow-sm space-y-2">
          <span className="text-[10px] uppercase font-bold text-steelGray tracking-wider">MRR (Est. Aggregate)</span>
          <p className="text-3xl font-serif font-bold text-indigo-600">${totalRevenue}/mo</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Tenants List */}
        <div className="col-span-2 bg-white border border-platinumSilver rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-platinumSilver bg-softLinen flex justify-between items-center">
            <h2 className="text-sm font-serif font-bold text-midnightOnyx">Active Tenant Directories</h2>
            <button 
              type="button"
              onClick={() => fetchTenantsAsync().then(data => setTenants(data))}
              className="p-1 hover:bg-platinumSilver rounded transition-colors text-steelGray cursor-pointer"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-platinumSilver max-h-[450px] overflow-y-auto">
            {tenants.map(t => {
              const activeSeats = db.getUsers().filter(u => u.tenant_id === t.id).length;
              const limit = (SUBSCRIPTION_TIERS as any)[t.subscriptionTier]?.maxSeats ?? 100;
              return (
                <div 
                  key={t.id} 
                  onClick={() => setSelectedTenant(t)}
                  className={`p-4 hover:bg-softLinen/40 transition-colors cursor-pointer flex justify-between items-center ${
                    selectedTenant?.id === t.id ? 'bg-softLinen/70 border-l-4 border-deepEmerald' : ''
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                      <Building className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-midnightOnyx">{t.name}</p>
                      <p className="text-[10px] text-steelGray">{t.admin_email}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-4">
                    <div className="text-right">
                      <span className="text-[10px] bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded text-indigo-700 font-mono">
                        {t.subscriptionTier}
                      </span>
                      <p className="text-[9px] text-steelGray mt-0.5">{activeSeats} / {limit} Seats utilized</p>
                    </div>

                    <span className={`text-[10px] px-2 py-0.5 rounded font-semibold border ${
                      t.status === 'active' 
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}>
                      {t.status.toUpperCase()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Tenant Control Details Panel */}
        <div className="bg-white border border-platinumSilver rounded-2xl shadow-sm p-5 space-y-4">
          <h2 className="text-sm font-serif font-bold text-midnightOnyx border-b border-platinumSilver pb-2">
            Tenant Control Panel
          </h2>
          
          {selectedTenant ? (
            <div className="space-y-5">
              <div className="space-y-1.5 bg-slate-50 border border-platinumSilver p-3 rounded-xl">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-mono text-steelGray">TENANT ID: {selectedTenant.id}</span>
                  <span className="text-[9px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded border border-emerald-200">ACTIVE WORKSPACE</span>
                </div>
                <p className="text-sm font-serif font-bold text-midnightOnyx">{selectedTenant.name}</p>
                <p className="text-xs text-steelGray font-semibold">Admin Login: <span className="font-mono text-midnightOnyx font-bold">{selectedTenant.admin_email}</span></p>

                <button
                  type="button"
                  onClick={() => {
                    const clientPkg = `🎉 Welcome to LeadYard by Ramansh Ventures!\n\nYour dedicated company workspace for ${selectedTenant.name} has been provisioned:\n\n🌐 Login Portal: https://leadflow-em31.vercel.app\n👤 Admin Username: ${selectedTenant.admin_email}\n🔑 Password: password123\n\nQuick Start Guide:\n1. Log in at https://leadflow-em31.vercel.app\n2. Navigate to "HR & Org Structure" to onboard counselors & managers.\n3. Start adding leads in your "Student Pipeline"!\n\nFor support, contact LeadYard by Ramansh Ventures.`;
                    navigator.clipboard.writeText(clientPkg);
                    alert(`✅ Client Onboarding Package for "${selectedTenant.name}" copied to your clipboard!\n\nYou can now paste and send it to ${selectedTenant.admin_email} via WhatsApp or Email.`);
                  }}
                  className="w-full mt-2 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-indigo-200" />
                  <span>📋 Copy Client Welcome Email & Credentials</span>
                </button>
              </div>

              {/* Workspace State & Offboarding Controls */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-midnightOnyx uppercase tracking-wider block">Workspace & Retention Controls</span>
                
                {selectedTenant.status === 'pending_deletion' ? (
                  <div className="bg-amber-50 border border-amber-300 p-3 rounded-xl space-y-2">
                    <div className="flex items-center space-x-2 text-amber-900 text-xs font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Pending Deletion (30-Day Safety Hold Active)</span>
                    </div>
                    <p className="text-[10px] text-amber-800">
                      User logins are blocked. Data is retained for 30 days before automated purging.
                    </p>
                    <button
                      onClick={() => handleCancelOffboard(selectedTenant.id)}
                      className="w-full py-2 px-3 bg-deepEmerald hover:bg-emerald-800 text-white text-xs font-bold rounded-lg flex items-center justify-center space-x-1.5 shadow-sm transition-colors"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>Cancel Offboarding / Restore Tenant</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleStatusToggle(selectedTenant.id)}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-all ${
                        selectedTenant.status === 'active'
                          ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {selectedTenant.status === 'active' ? 'Suspend Instance' : 'Activate Instance'}
                    </button>
                    
                    <button
                      onClick={() => handleOffboard(selectedTenant.id)}
                      className="py-2 px-3 bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold rounded-lg flex items-center justify-center space-x-1 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-600" />
                      <span>Offboard Tenant</span>
                    </button>
                  </div>
                )}

                {/* DPDP Compliance Export Button */}
                <button
                  onClick={() => handleExportCompliance(selectedTenant.id)}
                  className="w-full py-2 px-3 bg-softLinen border border-platinumSilver hover:bg-platinumSilver/40 text-midnightOnyx text-xs font-semibold rounded-lg flex items-center justify-center space-x-2 transition-colors mt-2"
                >
                  <Download className="w-3.5 h-3.5 text-deepImperialBlue" />
                  <span>Download Compliance Export (24h Signed Link)</span>
                </button>
              </div>

              {/* Tier Controls */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-midnightOnyx uppercase tracking-wider block">Change Subscription Plan</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['Starter', 'Growth', 'Enterprise'] as const).map(tier => {
                    const isSelected = selectedTenant.subscriptionTier === tier;
                    return (
                      <button
                        key={tier}
                        onClick={() => handleTierChange(selectedTenant.id, tier)}
                        className={`py-1.5 px-2 text-xs font-semibold rounded border transition-all ${
                          isSelected
                            ? 'bg-deepImperialBlue border-deepImperialBlue text-white shadow-sm'
                            : 'bg-white border-platinumSilver text-steelGray hover:border-steelGray'
                        }`}
                      >
                        {tier}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Billing / Payment History */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-midnightOnyx uppercase tracking-wider block">Billing History (Invoices)</span>
                {selectedTenant?.paymentHistory && selectedTenant.paymentHistory.length > 0 ? (
                  <div className="bg-softLinen rounded-xl border border-platinumSilver p-3 space-y-2 max-h-36 overflow-y-auto">
                    {selectedTenant.paymentHistory.map((inv, idx) => (
                      <div key={idx} className="flex justify-between items-center text-xs border-b border-platinumSilver/40 pb-1.5 last:border-b-0 last:pb-0">
                        <span className="text-steelGray">{inv.date}</span>
                        <span className="font-semibold text-midnightOnyx">${inv.amount}</span>
                        <a href={inv.invoiceUrl} className="text-[10px] text-deepImperialBlue hover:underline font-semibold">
                          View PDF
                        </a>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-steelGray italic bg-softLinen p-3 rounded-xl border border-platinumSilver text-center">
                    No billing history records found (Free trial/promo active).
                  </p>
                )}
              </div>

              {/* Platform Access Constraint Alert */}
              <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-start space-x-2 text-[10px] text-amber-800 leading-normal">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Strict Isolation Enforced:</strong> As Super Admin, you are structurally barred from viewing any CRM data, leads list, or document content belonging to {selectedTenant.name}.
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center text-steelGray border-2 border-dashed border-platinumSilver rounded-2xl">
              <Building className="w-8 h-8 mb-2 text-platinumSilver" />
              <p className="text-xs">Select a tenant company from the directory list to administer.</p>
            </div>
          )}
        </div>
      </div>

      {/* Onboard New Company Modal */}
      {showOnboardModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-platinumSilver shadow-2xl max-w-md w-full p-6 space-y-5 animate-fade-in">
            <div className="flex items-center justify-between border-b border-platinumSilver pb-3">
              <div className="flex items-center space-x-2">
                <Building className="w-5 h-5 text-deepEmerald" />
                <h3 className="text-lg font-serif font-bold text-midnightOnyx">
                  Onboard New Company Workspace
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowOnboardModal(false)}
                className="p-1 text-steelGray hover:text-midnightOnyx rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onboardMsg && (
              <div className={`p-3 rounded-xl text-xs font-mono font-bold ${
                onboardMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'
              }`}>
                {onboardMsg.text}
              </div>
            )}

            <form onSubmit={handleOnboardSubmit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Company / Organization Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex Global Education"
                  value={onboardOrgName}
                  onChange={(e) => setOnboardOrgName(e.target.value)}
                  className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 focus:ring-1 focus:ring-deepEmerald outline-none font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Admin Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rajesh Sharma"
                  value={onboardFullName}
                  onChange={(e) => setOnboardFullName(e.target.value)}
                  className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 focus:ring-1 focus:ring-deepEmerald outline-none font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Admin Email / Employee ID</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. admin@apex.com"
                  value={onboardEmail}
                  onChange={(e) => setOnboardEmail(e.target.value)}
                  className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 focus:ring-1 focus:ring-deepEmerald outline-none font-medium"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Mobile Number</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={onboardPhone}
                    onChange={(e) => setOnboardPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 font-mono focus:ring-1 focus:ring-deepEmerald outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">WhatsApp Number (Optional)</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={onboardWhatsapp}
                    onChange={(e) => setOnboardWhatsapp(e.target.value)}
                    className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 font-mono focus:ring-1 focus:ring-deepEmerald outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Industry Vertical</label>
                  <select
                    value={onboardVertical}
                    onChange={(e: any) => setOnboardVertical(e.target.value)}
                    className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 font-semibold focus:ring-1 focus:ring-deepEmerald outline-none"
                  >
                    <option value="education">Education CRM</option>
                    <option value="healthcare">Healthcare CRM</option>
                    <option value="real_estate">Real Estate CRM</option>
                    <option value="manufacturing">Manufacturing CRM</option>
                    <option value="it">B2B IT Services</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Subscription Tier</label>
                  <select
                    value={onboardTier}
                    onChange={(e: any) => setOnboardTier(e.target.value)}
                    className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 font-semibold focus:ring-1 focus:ring-deepEmerald outline-none"
                  >
                    <option value="Starter">Starter (25 Seats)</option>
                    <option value="Growth">Growth (100 Seats)</option>
                    <option value="Enterprise">Enterprise (Unlimited)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">Initial Password</label>
                <input
                  type="password"
                  required
                  value={onboardPassword}
                  onChange={(e) => setOnboardPassword(e.target.value)}
                  className="w-full bg-slate-50 border border-platinumSilver rounded-lg p-2.5 font-mono focus:ring-1 focus:ring-deepEmerald outline-none"
                />
              </div>

              <div className="flex space-x-2 pt-3">
                <button
                  type="submit"
                  disabled={onboardLoading}
                  className="flex-1 py-3 bg-deepEmerald hover:bg-emerald-900 text-white rounded-xl text-xs font-bold transition-all shadow flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Building className="w-4 h-4 text-emerald-300" />
                  <span>{onboardLoading ? 'Provisioning Workspace...' : 'Create & Provision Company Workspace'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Welcome Email Dispatch Confirmation Modal */}
      {createdCompanyPackage && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-emerald-300 shadow-2xl max-w-lg w-full p-6 space-y-5 animate-fade-in">
            <div className="flex items-center justify-between border-b border-platinumSilver pb-3">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-6 h-6 text-deepEmerald" />
                <div>
                  <h3 className="text-base font-serif font-bold text-midnightOnyx">
                    Workspace Provisioned & Email Package Dispatched
                  </h3>
                  <span className="text-[10px] text-emerald-600 font-mono font-bold">
                    SMTP DISPATCH LOGGED TO SERVER CONSOLE
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatedCompanyPackage(null)}
                className="p-1 text-steelGray hover:text-midnightOnyx rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex justify-between items-center text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                <span>Status: Dispatched via LeadYard Gateway</span>
                <span className="bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded font-mono">DELIVERED</span>
              </div>
              <p className="text-slate-700 font-medium leading-relaxed">
                The onboarding email and login credentials for <strong>{createdCompanyPackage.org_name}</strong> have been generated for <strong>{createdCompanyPackage.full_name}</strong> (<span className="font-mono text-emerald-900 font-bold">{createdCompanyPackage.email}</span>).
              </p>
            </div>

            <div className="bg-slate-900 text-slate-100 rounded-xl p-4 space-y-2 font-mono text-[11px] leading-relaxed relative">
              <span className="text-[9px] uppercase font-bold text-slate-400 block border-b border-slate-700 pb-1">
                Generated Client Access Credentials Package
              </span>
              <p className="text-emerald-400 font-bold">Company: {createdCompanyPackage.org_name}</p>
              <p>Portal: https://leadflow-em31.vercel.app</p>
              <p>Username: {createdCompanyPackage.email}</p>
              <p>Password: {createdCompanyPackage.password}</p>
            </div>

            <div className="flex flex-col space-y-2 pt-2">
              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    const pkgText = `🎉 Welcome to LeadYard by Ramansh Ventures!\n\nYour dedicated company workspace for ${createdCompanyPackage.org_name} has been provisioned:\n\n🌐 Login Portal: https://leadflow-em31.vercel.app\n👤 Admin Username: ${createdCompanyPackage.email}\n🔑 Password: ${createdCompanyPackage.password}\n\nQuick Start Guide:\n1. Open https://leadflow-em31.vercel.app\n2. Log in with your admin credentials.\n3. Navigate to "HR & Org Structure" to invite your counselors & managers.\n\nFor support, contact LeadYard by Ramansh Ventures.`;
                    navigator.clipboard.writeText(pkgText);
                    alert(`✅ Credentials Package for ${createdCompanyPackage.org_name} copied to clipboard! You can now send it to ${createdCompanyPackage.email} via WhatsApp or Email.`);
                  }}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-indigo-200" />
                  <span>📋 Copy Credentials</span>
                </button>

                {createdCompanyPackage.whatsapp && (
                  <a
                    href={`https://wa.me/${createdCompanyPackage.whatsapp.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                      `🎉 Welcome to LeadYard by Ramansh Ventures!\n\nYour dedicated company workspace for ${createdCompanyPackage.org_name} has been provisioned:\n\n🌐 Login Portal: https://leadflow-em31.vercel.app\n👤 Admin Username: ${createdCompanyPackage.email}\n🔑 Password: ${createdCompanyPackage.password}\n\nFor support, contact LeadYard by Ramansh Ventures.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-200" />
                    <span>💬 WhatsApp</span>
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => setCreatedCompanyPackage(null)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
