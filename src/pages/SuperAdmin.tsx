import React, { useState } from 'react';
import { API_BASE_URL } from '../config';
import { db, type Tenant, SUBSCRIPTION_TIERS, logAudit, offboardTenantAsync, cancelOffboardTenantAsync, exportCompliancePackageAsync } from '../db/base44BaaS';
import { Building, ShieldCheck, AlertTriangle, RefreshCcw, Activity, Download, Undo2, Trash2 } from 'lucide-react';

export const SuperAdmin: React.FC = () => {
  const [tenants, setTenants] = useState<Tenant[]>(() => db.getTenants());
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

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
        <div className="flex items-center space-x-2 bg-red-50 border border-red-200 px-4 py-2.5 rounded-xl text-red-700 text-xs font-semibold">
          <Activity className="w-4 h-4 text-red-500 animate-pulse" />
          <span>RLS Enforced: Platform Owner zero-data visibility active.</span>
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
              onClick={() => setTenants(db.getTenants())}
              className="p-1 hover:bg-platinumSilver rounded transition-colors text-steelGray"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-platinumSilver max-h-[450px] overflow-y-auto">
            {tenants.map(t => {
              const activeSeats = db.getUsers().filter(u => u.tenant_id === t.id).length;
              const limit = SUBSCRIPTION_TIERS[t.subscriptionTier].maxSeats;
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
              <div className="space-y-1">
                <span className="text-[9px] font-mono text-steelGray">TENANT ID: {selectedTenant.id}</span>
                <p className="text-sm font-bold text-midnightOnyx">{selectedTenant.name}</p>
                <p className="text-xs text-steelGray">Admin Email: {selectedTenant.admin_email}</p>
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
                {selectedTenant.paymentHistory.length > 0 ? (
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
    </div>
  );
};
