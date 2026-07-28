import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../config';
import { 
  type UserProfile, 
  type OrgNode, 
  type CustomFieldSchema,
  type TenantRole,
  type Tenant,
  db, 
  triggerOffboardingKillSwitch, 
  getOrgChartTree, 
  getRoleCustomName,
  SUBSCRIPTION_TIERS,
  logAudit,
  exportCompliancePackageAsync,
  adminResetUserPasswordAsync,
  updateUserProfileAsync
} from '../db/base44BaaS';
import { Calendar, Heart, UserMinus, ShieldAlert, Settings, Users, Key, Plus, Trash2, Building, ArrowUpCircle, Download, Edit2, Lock, Save } from 'lucide-react';

interface UserProfileViewProps {
  currentUser: UserProfile;
  refreshData: () => void;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  currentUser,
  refreshData
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'hierarchy' | 'directory' | 'settings'>('hierarchy');
  const [selectedUser, setSelectedUser] = useState<UserProfile>(currentUser);
  const [orgTree, setOrgTree] = useState<OrgNode | null>(null);
  
  // Admin password reset state
  const [showAdminResetModal, setShowAdminResetModal] = useState<boolean>(false);
  const [adminResetNewPassword, setAdminResetNewPassword] = useState<string>('');
  const [adminResetMsg, setAdminResetMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleAdminResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminResetMsg(null);
    try {
      const res = await adminResetUserPasswordAsync(selectedUser.id, adminResetNewPassword);
      if (res.error) {
        setAdminResetMsg({ type: 'error', text: res.error });
      } else {
        setAdminResetMsg({ type: 'success', text: res.message || 'Password updated successfully!' });
        setAdminResetNewPassword('');
        setTimeout(() => {
          setShowAdminResetModal(false);
          setAdminResetMsg(null);
        }, 3000);
      }
    } catch (err: any) {
      setAdminResetMsg({ type: 'error', text: err.message || 'Failed to reset password.' });
    }
  };

  // Profile Editing states
  const [isEditingProfile, setIsEditingProfile] = useState<boolean>(false);
  const [photoSourceMode, setPhotoSourceMode] = useState<'file' | 'link'>('file');
  const [editFullName, setEditFullName] = useState<string>(selectedUser.full_name);
  const [editCallerId, setEditCallerId] = useState<string>(selectedUser.caller_id || '');
  const [editDob, setEditDob] = useState<string>(selectedUser.dob ? new Date(selectedUser.dob).toISOString().split('T')[0] : '');
  const [editDoj, setEditDoj] = useState<string>(selectedUser.doj ? new Date(selectedUser.doj).toISOString().split('T')[0] : '');
  const [editPhoto, setEditPhoto] = useState<string>(selectedUser.photo || '');
  const [profileEditMsg, setProfileEditMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);

  // Handle local device image file upload
  const handleDeviceImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64Url = event.target?.result as string;
        if (base64Url) {
          setEditPhoto(base64Url);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Helper to normalize Google Drive share link into direct image URL
  const handleLinkInput = (url: string) => {
    let finalUrl = url.trim();
    if (finalUrl.includes('drive.google.com/file/d/')) {
      const match = finalUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        finalUrl = `https://drive.google.com/uc?export=view&id=${match[1]}`;
      }
    }
    setEditPhoto(finalUrl);
  };

  useEffect(() => {
    setEditFullName(selectedUser.full_name);
    setEditCallerId(selectedUser.caller_id || '');
    setEditDob(selectedUser.dob ? new Date(selectedUser.dob).toISOString().split('T')[0] : '');
    setEditDoj(selectedUser.doj ? new Date(selectedUser.doj).toISOString().split('T')[0] : '');
    setEditPhoto(selectedUser.photo || '');
  }, [selectedUser]);

  const handleProfileEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileEditMsg(null);
    setIsSavingProfile(true);

    try {
      const res = await updateUserProfileAsync(selectedUser.id, {
        full_name: editFullName,
        caller_id: editCallerId,
        dob: editDob,
        doj: editDoj,
        photo: editPhoto
      });

      if (res.error) {
        setProfileEditMsg({ type: 'error', text: res.error });
      } else {
        setProfileEditMsg({ type: 'success', text: 'Profile details updated successfully!' });
        if (res.user) {
          setSelectedUser(res.user);
        }
        refreshData();
        setTimeout(() => {
          setIsEditingProfile(false);
          setProfileEditMsg(null);
        }, 2000);
      }
    } catch (err: any) {
      setProfileEditMsg({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Offboarding kill-switch wizard states
  const [showKillSwitchWizard, setShowKillSwitchWizard] = useState<boolean>(false);
  const [targetReassignId, setTargetReassignId] = useState<string>('');
  const [wizardSuccessMsg, setWizardSuccessMsg] = useState<string>('');

  // Workspace settings states
  const [tenants, setTenants] = useState(() => db.getTenants());
  const fallbackTenant: Tenant = {
    id: currentUser.tenant_id || 'tenant-1',
    name: 'Ramansh Ventures',
    admin_email: 'admin@ramansh.com',
    status: 'active',
    currency: '₹',
    region: 'IN',
    office_lat: 12.9716,
    office_lng: 77.5946,
    vertical: 'education',
    subscriptionTier: 'Enterprise',
    billingStatus: 'paid',
    paymentHistory: [],
    customFields: [],
    roles: [
      { id: 'role-ceo', name: 'Chancellor / CEO', tier: 1, reportingToRoleId: null },
      { id: 'role-bhead', name: 'Business Head / Dean', tier: 3, reportingToRoleId: 'role-ceo' },
      { id: 'role-admin', name: 'Admin Head', tier: 4, reportingToRoleId: 'role-bhead' },
      { id: 'role-hr', name: 'HR Lead', tier: 5, reportingToRoleId: 'role-admin' },
      { id: 'role-mgr', name: 'Manager / HOD', tier: 6, reportingToRoleId: 'role-admin' },
      { id: 'role-tlead', name: 'Team Leader', tier: 7, reportingToRoleId: 'role-mgr' },
      { id: 'role-exec', name: 'Admissions Counselor', tier: 8, reportingToRoleId: 'role-tlead' },
    ]
  };
  const currentTenant: Tenant = tenants.find(t => t.id === currentUser.tenant_id) || tenants[0] || fallbackTenant;
  
  // Custom Field Form states
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'number' | 'date' | 'select'>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');

  // Dynamic roles state loaded from tenant model
  const [roles, setRoles] = useState<TenantRole[]>(() => currentTenant.roles || fallbackTenant.roles);

  const users = db.getUsers().filter(u => u.tenant_id === currentUser.tenant_id);
  const activeExcs = users.filter(u => u.role === 'Executive' && u.status === 'active' && u.id !== selectedUser.id);

  useEffect(() => {
    const loadedTenants = db.getTenants();
    if (loadedTenants.length > 0) {
      setTenants(loadedTenants);
      const found = loadedTenants.find(t => t.id === currentUser.tenant_id) || loadedTenants[0];
      if (found && found.roles) {
        setRoles(found.roles);
      }
    }
    setOrgTree(getOrgChartTree(currentUser.tenant_id));
    const updated = db.getUsers().find(u => u.id === selectedUser.id);
    if (updated) setSelectedUser(updated);
  }, [currentUser.tenant_id, selectedUser.id]);

  const handleKillSwitchTrigger = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetReassignId) return;

    try {
      const res = triggerOffboardingKillSwitch(
        currentUser.tenant_id,
        currentUser,
        selectedUser.id,
        targetReassignId
      );

      setWizardSuccessMsg(
        `SUCCESS: Employee deactivated. Bulk reassigned ${res.reassignedCount} leads successfully to target counselor.`
      );
      
      refreshData();
      
      const updated = db.getUsers().find(u => u.id === selectedUser.id);
      if (updated) setSelectedUser(updated);

      setTimeout(() => {
        setWizardSuccessMsg('');
        setShowKillSwitchWizard(false);
      }, 5000);
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Add Custom Field
  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldLabel.trim()) return;

    const fieldId = newFieldLabel.toLowerCase().replace(/\s+/g, '_');
    const newField: CustomFieldSchema = {
      id: fieldId,
      name: fieldId,
      label: newFieldLabel,
      type: newFieldType,
      options: newFieldType === 'select' ? newFieldOptions.split(',').map(s => s.trim()).filter(Boolean) : undefined
    };

    const updatedTenant = {
      ...currentTenant,
      customFields: [...currentTenant.customFields, newField]
    };

    const nextTenants = tenants.map(t => t.id === currentTenant.id ? updatedTenant : t);
    db.setTenants(nextTenants);
    setTenants(nextTenants);
    
    setNewFieldLabel('');
    setNewFieldOptions('');

    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      null,
      null,
      'field_created',
      `Admin created custom field: ${newField.label} (${newField.type.toUpperCase()})`
    );
  };

  // Delete Custom Field
  const handleDeleteCustomField = (fieldId: string) => {
    const updatedTenant = {
      ...currentTenant,
      customFields: currentTenant.customFields.filter((f: CustomFieldSchema) => f.id !== fieldId)
    };

    const nextTenants = tenants.map(t => t.id === currentTenant.id ? updatedTenant : t);
    db.setTenants(nextTenants);
    setTenants(nextTenants);

    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      null,
      null,
      'field_deleted',
      `Admin deleted custom field ID: ${fieldId}`
    );
  };

  // Save Role Configurations Custom Names and Tiers
  const handleSaveRoleConfigs = (e: React.FormEvent) => {
    e.preventDefault();

    const updatedTenant = {
      ...currentTenant,
      roles: roles
    };

    const nextTenants = tenants.map(t => t.id === currentTenant.id ? updatedTenant : t);
    db.setTenants(nextTenants);
    setTenants(nextTenants);

    alert('Workspace hierarchy roles configuration updated successfully!');

    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      null,
      null,
      'roles_schema_updated',
      `Admin updated dynamic roles hierarchy configuration and tiers.`
    );
  };

  const handleRoleChange = (index: number, key: keyof TenantRole, value: any) => {
    const nextRoles = [...roles];
    nextRoles[index] = {
      ...nextRoles[index],
      [key]: value
    };
    setRoles(nextRoles);
  };

  const handleAddRole = () => {
    const newRoleId = `role-custom-${Date.now()}`;
    const newRole: TenantRole = {
      id: newRoleId,
      name: 'New Custom Role',
      tier: 8,
      reportingToRoleId: roles.length > 0 ? roles[roles.length - 1].id : null
    };
    setRoles([...roles, newRole]);
  };

  const handleDeleteRole = (roleId: string) => {
    const assigned = db.getUsers().some(u => u.role === roleId && u.tenant_id === currentUser.tenant_id);
    if (assigned) {
      alert('Cannot delete role: active users are currently assigned to this role.');
      return;
    }
    setRoles(roles.filter(r => r.id !== roleId));
  };

  const handleRequestUpgrade = () => {
    logAudit(
      currentUser.tenant_id,
      currentUser.id,
      currentUser.full_name,
      null,
      null,
      'upgrade_request',
      `Tenant requested subscription upgrade from current tier: ${currentTenant.subscriptionTier}`
    );
    alert('Subscription upgrade request logged successfully. Yugantar Ventures platform owners have been notified.');
  };

  // Recursive org node rendering
  const renderOrgNode = (node: OrgNode) => {
    const isNodeSelected = selectedUser.id === node.id;
    const customRoleName = getRoleCustomName(currentUser.tenant_id, node.role);
    return (
      <div key={node.id} className="flex flex-col items-center">
        {/* Node Card */}
        <div 
          onClick={() => {
            const found = db.getUsers().find(u => u.id === node.id);
            if (found) setSelectedUser(found);
          }}
          className={`cursor-pointer p-3 rounded-xl border text-center transition-all duration-200 min-w-[150px] shadow-sm flex flex-col items-center ${
            isNodeSelected 
              ? 'bg-deepImperialBlue text-white border-blue-600 scale-105 ring-2 ring-blue-400' 
              : 'bg-white text-midnightOnyx border-platinumSilver hover:border-deepEmerald hover:shadow'
          }`}
        >
          <img 
            src={node.photo} 
            alt={node.name} 
            className="w-9 h-9 rounded-full object-cover mb-1 border border-platinumSilver/40"
          />
          <span className="text-[11px] font-bold block truncate max-w-[130px]">{node.name}</span>
          <span className={`text-[8px] px-1.5 py-0.5 rounded font-mono uppercase tracking-wider mt-1 font-bold ${
            isNodeSelected ? 'bg-blue-900/30 text-blue-200' : 'bg-slate-100 text-steelGray'
          }`}>
            {customRoleName}
          </span>
        </div>

        {/* Children Render */}
        {node.children.length > 0 && (
          <div className="flex flex-col items-center w-full mt-4">
            <div className="w-0.5 h-4 bg-platinumSilver" />
            <div className="flex justify-center gap-6 border-t border-platinumSilver pt-4 relative w-full px-4">
              {node.children.map(child => renderOrgNode(child))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const currentTier = db.getTenants().find(t => t.id === currentUser.tenant_id)?.roles?.find(r => r.id === currentUser.role)?.tier ?? 8;
  const isAdminOrCEO = [0, 1, 4].includes(currentTier);
  const tierLimit = SUBSCRIPTION_TIERS[currentTenant.subscriptionTier];
  const seatsUsed = db.getUsers().filter(u => u.tenant_id === currentUser.tenant_id).length;

  return (
    <div className="space-y-6 select-none p-2 max-h-screen overflow-y-auto w-full">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 gap-4">
        <div className="space-y-1">
          <h2 className="text-3xl font-serif font-bold text-midnightOnyx">
            Workspace HR & Administration
          </h2>
          <p className="text-xs text-steelGray">
            Verify profiles, check leaves, configure custom fields schema, and manage workspace role names.
          </p>
        </div>

        {/* Inner Sub tabs switcher */}
        <div className="flex bg-slate-100 p-1.5 rounded-xl border border-platinumSilver w-max text-xs font-semibold">
          <button
            onClick={() => setActiveSubTab('hierarchy')}
            className={`py-2 px-4 rounded-lg transition-all flex items-center space-x-1.5 ${
              activeSubTab === 'hierarchy' 
                ? 'bg-white text-midnightOnyx shadow-sm' 
                : 'text-steelGray hover:text-midnightOnyx'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Org Hierarchy Tree</span>
          </button>
          <button
            onClick={() => setActiveSubTab('directory')}
            className={`py-2 px-4 rounded-lg transition-all flex items-center space-x-1.5 ${
              activeSubTab === 'directory' 
                ? 'bg-white text-midnightOnyx shadow-sm' 
                : 'text-steelGray hover:text-midnightOnyx'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Employee Directory</span>
          </button>
          {isAdminOrCEO && (
            <button
              onClick={() => setActiveSubTab('settings')}
              className={`py-2 px-4 rounded-lg transition-all flex items-center space-x-1.5 ${
                activeSubTab === 'settings' 
                  ? 'bg-white text-midnightOnyx shadow-sm' 
                  : 'text-steelGray hover:text-midnightOnyx'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Workspace Configuration</span>
            </button>
          )}
        </div>
      </div>

      {activeSubTab === 'hierarchy' ? (
        <div className="bg-white rounded-2xl border border-platinumSilver p-8 shadow-sm space-y-6 animate-fade-in">
          <div>
            <h3 className="text-xl font-serif font-bold text-midnightOnyx mb-1">
              Visual Reporting Org Chart Hierarchy Tree
            </h3>
            <p className="text-xs text-steelGray">
              Interactive organization tree. Click nodes to inspect employee details, DOB/DOJ records, and reporting chains.
            </p>
          </div>

          <div className="flex-1 flex items-center justify-center p-8 bg-softLinen/50 rounded-2xl border border-platinumSilver/60 min-h-[450px] overflow-auto">
            {orgTree ? renderOrgNode(orgTree) : (
              <p className="text-xs text-steelGray italic">Building Org chart tree representation...</p>
            )}
          </div>
          
          <div className="border-t border-platinumSilver/60 pt-4 text-center text-xs text-steelGray italic font-semibold">
            Hierarchy compliance is walked recursively. Approvals escalate up to the Business Head and CEO.
          </div>
        </div>
      ) : activeSubTab === 'directory' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start animate-fade-in">
          
          {/* User profile */}
          <div className="bg-white rounded-xl border border-platinumSilver p-6 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-platinumSilver pb-3">
              <h3 className="text-base font-serif font-bold text-midnightOnyx">
                360° Employee Details
              </h3>
              <div className="flex items-center space-x-2">
                {(selectedUser.id === currentUser.id || isAdminOrCEO) && (
                  <button
                    type="button"
                    onClick={() => { setIsEditingProfile(!isEditingProfile); setProfileEditMsg(null); }}
                    className="px-2.5 py-1 bg-deepCharcoal text-softLinen hover:bg-black rounded-lg text-[11px] font-bold transition-all flex items-center space-x-1 cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3 text-emerald-400" />
                    <span>{isEditingProfile ? 'Cancel Edit' : 'Edit Profile'}</span>
                  </button>
                )}
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  selectedUser.status === 'active' 
                    ? 'bg-emerald-50 text-deepEmerald border border-emerald-200' 
                    : selectedUser.status === 'resigned' 
                    ? 'bg-red-50 text-red-700 border border-red-200' 
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}>
                  {selectedUser.status}
                </span>
              </div>
            </div>

            {profileEditMsg && (
              <div className={`p-3 rounded-xl text-xs font-bold font-mono leading-relaxed ${
                profileEditMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'
              }`}>
                {profileEditMsg.text}
              </div>
            )}

            {!isEditingProfile ? (
              <>
                <div className="flex items-center space-x-4">
                  <img 
                    src={selectedUser.photo} 
                    alt={selectedUser.full_name} 
                    className="w-16 h-16 rounded-full object-cover ring-2 ring-platinumSilver"
                  />
                  <div>
                    <h4 className="text-lg font-serif font-bold text-midnightOnyx leading-tight">
                      {selectedUser.full_name}
                    </h4>
                    <p className="text-xs text-steelGray font-semibold mt-0.5">{getRoleCustomName(currentUser.tenant_id, selectedUser.role)}</p>
                    <p className="text-[10px] font-mono text-deepImperialBlue bg-blue-50 px-2 py-0.5 rounded mt-1.5 w-max font-bold flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-steelGray" />
                      <span>{selectedUser.employee_id}</span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="bg-softLinen p-3 rounded-lg border border-platinumSilver/40">
                    <span className="text-[9px] text-steelGray block font-semibold uppercase tracking-wider font-bold">Date of Birth</span>
                    <span className="font-medium text-deepCharcoal flex items-center gap-1 mt-1 font-semibold">
                      <Heart className="w-3.5 h-3.5 text-red-400" />
                      {selectedUser?.dob ? new Date(selectedUser.dob).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                  <div className="bg-softLinen p-3 rounded-lg border border-platinumSilver/40">
                    <span className="text-[9px] text-steelGray block font-semibold uppercase tracking-wider font-bold">Date of Joining</span>
                    <span className="font-medium text-deepCharcoal flex items-center gap-1 mt-1 font-semibold">
                      <Calendar className="w-3.5 h-3.5 text-blue-400" />
                      {selectedUser?.doj ? new Date(selectedUser.doj).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                  <div className="bg-softLinen p-3 rounded-lg border border-platinumSilver/40 col-span-2">
                    <span className="text-[9px] text-steelGray block font-semibold uppercase tracking-wider font-bold">Official Caller ID</span>
                    <span className="font-mono text-deepCharcoal mt-1 block font-bold">
                      {selectedUser?.caller_id || 'Not Assigned'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <form onSubmit={handleProfileEditSubmit} className="space-y-4 bg-slate-50 border border-platinumSilver rounded-xl p-4 animate-fade-in">
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[10px] font-mono text-amber-800 font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                  <span>Immutable Identity: Employee ID & Org Email given by tenant admin cannot be altered.</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1 col-span-2">
                    <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Full Name</label>
                    <input
                      type="text"
                      required
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="w-full bg-white border border-platinumSilver rounded-lg p-2 focus:ring-1 focus:ring-deepEmerald outline-none font-medium"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-amber-600" /> Employee ID
                    </label>
                    <input
                      type="text"
                      disabled
                      value={selectedUser.employee_id}
                      className="w-full bg-slate-100 border border-platinumSilver rounded-lg p-2 font-mono text-steelGray cursor-not-allowed font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-amber-600" /> Org Email ID
                    </label>
                    <input
                      type="text"
                      disabled
                      value={currentTenant.admin_email || `${selectedUser.employee_id.toLowerCase()}@organization.com`}
                      className="w-full bg-slate-100 border border-platinumSilver rounded-lg p-2 font-mono text-steelGray cursor-not-allowed font-bold truncate"
                    />
                  </div>

                  <div className="space-y-1 col-span-2">
                    <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Official Caller ID / Phone</label>
                    <input
                      type="text"
                      required
                      value={editCallerId}
                      onChange={(e) => setEditCallerId(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full bg-white border border-platinumSilver rounded-lg p-2 font-mono focus:ring-1 focus:ring-deepEmerald outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Date of Birth</label>
                    <input
                      type="date"
                      required
                      value={editDob}
                      onChange={(e) => setEditDob(e.target.value)}
                      className="w-full bg-white border border-platinumSilver rounded-lg p-2 focus:ring-1 focus:ring-deepEmerald outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Date of Joining</label>
                    <input
                      type="date"
                      required
                      value={editDoj}
                      onChange={(e) => setEditDoj(e.target.value)}
                      className="w-full bg-white border border-platinumSilver rounded-lg p-2 focus:ring-1 focus:ring-deepEmerald outline-none"
                    />
                  </div>

                  {/* Multi-Source Profile Photo Selector */}
                  <div className="space-y-2 col-span-2 border-t border-platinumSilver/60 pt-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider block">
                        Profile Picture
                      </label>
                      <div className="flex bg-slate-200/60 p-0.5 rounded-lg text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setPhotoSourceMode('file')}
                          className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                            photoSourceMode === 'file' ? 'bg-white text-midnightOnyx shadow-xs' : 'text-steelGray'
                          }`}
                        >
                          📁 Upload Device File
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoSourceMode('link')}
                          className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                            photoSourceMode === 'link' ? 'bg-white text-midnightOnyx shadow-xs' : 'text-steelGray'
                          }`}
                        >
                          🔗 Link (Drive/Web)
                        </button>
                      </div>
                    </div>

                    {/* Preview Avatar */}
                    {editPhoto && (
                      <div className="flex items-center space-x-3 bg-white p-2.5 rounded-xl border border-platinumSilver">
                        <img
                          src={editPhoto}
                          alt="Preview"
                          className="w-12 h-12 rounded-full object-cover ring-2 ring-deepEmerald/40 shrink-0"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';
                          }}
                        />
                        <div className="text-[10px] text-steelGray space-y-0.5 min-w-0">
                          <span className="font-bold text-midnightOnyx block">Photo Preview</span>
                          <span className="font-mono text-[9px] block truncate text-steelGray">{editPhoto.substring(0, 45)}...</span>
                        </div>
                      </div>
                    )}

                    {photoSourceMode === 'file' ? (
                      <div className="space-y-1">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleDeviceImageUpload}
                          className="w-full bg-white border border-platinumSilver rounded-lg text-xs p-2 file:mr-3 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-deepEmerald file:text-white cursor-pointer"
                        />
                        <span className="text-[9px] text-steelGray block font-mono">Select any image file from your computer or phone (.JPG, .PNG, .WEBP)</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <input
                          type="url"
                          value={editPhoto}
                          onChange={(e) => handleLinkInput(e.target.value)}
                          placeholder="Paste Google Drive share link, Unsplash, or direct image URL..."
                          className="w-full bg-white border border-platinumSilver rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-deepEmerald outline-none"
                        />
                        <span className="text-[9px] text-steelGray block font-mono">Supports Google Drive share links, Dropbox, Unsplash, or direct image links.</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex space-x-2 pt-2">
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="flex-1 py-2.5 bg-deepEmerald hover:bg-emerald-900 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all shadow flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{isSavingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsEditingProfile(false); setProfileEditMsg(null); }}
                    className="px-3 py-2.5 bg-white border border-platinumSilver rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="bg-slate-50 border border-platinumSilver rounded-xl p-4 space-y-2">
              <span className="block text-[10px] font-bold text-steelGray uppercase tracking-wider">
                Leave Balances (Current Cycle)
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-white p-2 rounded border border-platinumSilver/50">
                  <span className="text-deepEmerald font-bold text-sm block">
                    {selectedUser?.leave_balances?.paid ?? 12}
                  </span>
                  <span className="text-[9px] text-steelGray uppercase font-semibold">Paid</span>
                </div>
                <div className="bg-white p-2 rounded border border-platinumSilver/50">
                  <span className="text-amber-600 font-bold text-sm block">
                    {selectedUser?.leave_balances?.unpaid ?? 0}
                  </span>
                  <span className="text-[9px] text-steelGray uppercase font-semibold">Unpaid</span>
                </div>
                <div className="bg-white p-2 rounded border border-platinumSilver/50">
                  <span className="text-red-600 font-bold text-sm block">
                    {selectedUser?.leave_balances?.exhausted ?? 0}
                  </span>
                  <span className="text-[9px] text-steelGray uppercase font-semibold">Exhausted</span>
                </div>
              </div>
            </div>

            {isAdminOrCEO && selectedUser.status === 'active' && (
              <div className="border-t border-platinumSilver pt-4 space-y-3">
                {/* Reset Password Section */}
                {!showAdminResetModal ? (
                  <button
                    type="button"
                    onClick={() => { setShowAdminResetModal(true); setAdminResetMsg(null); }}
                    className="w-full py-2.5 bg-deepCharcoal text-softLinen hover:bg-black border border-platinumSilver/20 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow-sm"
                  >
                    <Key className="w-4 h-4 text-emerald-400" />
                    <span>Reset Employee Password</span>
                  </button>
                ) : (
                  <form onSubmit={handleAdminResetPasswordSubmit} className="bg-slate-50 border border-platinumSilver rounded-xl p-4 space-y-3 animate-fade-in">
                    <div className="flex items-center space-x-1.5 text-xs text-midnightOnyx font-bold">
                      <Key className="w-4 h-4 text-deepEmerald" />
                      <span>Admin Password Reset: {selectedUser.full_name}</span>
                    </div>

                    {adminResetMsg && (
                      <div className={`p-2.5 rounded text-xs font-bold leading-normal font-mono ${
                        adminResetMsg.type === 'success' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-red-100 text-red-800 border border-red-300'
                      }`}>
                        {adminResetMsg.text}
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[10px] text-steelGray uppercase tracking-wider block font-bold">New Password (Min 6 chars)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={adminResetNewPassword}
                        onChange={(e) => setAdminResetNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-white border border-platinumSilver text-xs rounded p-2 focus:ring-1 focus:ring-deepEmerald outline-none"
                      />
                    </div>

                    <div className="flex space-x-2">
                      <button
                        type="submit"
                        disabled={!adminResetNewPassword}
                        className="flex-1 py-2 bg-deepEmerald hover:bg-deepEmerald/90 text-white rounded font-bold text-xs transition-colors shadow disabled:opacity-50 cursor-pointer"
                      >
                        Update Password
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowAdminResetModal(false); setAdminResetMsg(null); }}
                        className="px-3 py-2 bg-white border border-platinumSilver rounded text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {selectedUser.id !== currentUser.id && (
                  <div>
                    {!showKillSwitchWizard ? (
                      <button
                        type="button"
                        onClick={() => setShowKillSwitchWizard(true)}
                        className="w-full py-2.5 bg-red-100 text-red-700 hover:bg-red-200 border border-red-300/40 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <UserMinus className="w-4 h-4" />
                        <span>Launch Off-Boarding Kill-Switch</span>
                      </button>
                    ) : (
                  <form onSubmit={handleKillSwitchTrigger} className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-3 animate-fade-in">
                    <div className="flex items-center space-x-1.5 text-xs text-red-800 font-bold">
                      <ShieldAlert className="w-4 h-4 text-red-600 animate-bounce" />
                      <span>Deactivation & Lead Reassignment</span>
                    </div>
                    
                    <p className="text-[11px] text-red-700 leading-normal">
                      This will immediately deactivate {selectedUser.full_name}'s profile. Choose a peer executive to inherit their active leads pipeline.
                    </p>

                    <div className="space-y-1">
                      <label className="text-[10px] text-steelGray uppercase tracking-wider block font-bold">Target Inheritor Counselor</label>
                      <select
                        value={targetReassignId}
                        onChange={(e) => setTargetReassignId(e.target.value)}
                        required
                        className="w-full bg-white border border-platinumSilver text-xs rounded p-2"
                      >
                        <option value="">-- Select Active Officer --</option>
                        {activeExcs.map(u => (
                          <option key={u.id} value={u.id}>{u.full_name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex space-x-2">
                      <button
                        type="submit"
                        disabled={!targetReassignId}
                        className="flex-1 py-1.5 bg-red-700 hover:bg-red-800 text-white rounded font-bold text-xs transition-colors shadow disabled:opacity-50"
                      >
                        Trigger Deactivation
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowKillSwitchWizard(false)}
                        className="px-3 py-1.5 bg-white border border-platinumSilver rounded text-xs font-semibold hover:bg-slate-50 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>

                    {wizardSuccessMsg && (
                      <div className="p-2 bg-emerald-950 text-emerald-400 font-bold border border-emerald-800 text-[10px] rounded leading-normal font-mono mt-2">
                        {wizardSuccessMsg}
                      </div>
                    )}
                  </form>
                )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Org Chart Visualization Tree */}
          <div className="bg-white rounded-xl border border-platinumSilver p-6 shadow-sm lg:col-span-2 overflow-auto min-h-[500px] flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-serif font-bold text-midnightOnyx mb-1">
                Visual Reporting Org Chart Hierarchy
              </h3>
              <p className="text-xs text-steelGray mb-6">
                Interactive organization tree. Click nodes to load DOB/DOJ and HR profile details.
              </p>
            </div>

            <div className="flex-1 flex items-center justify-center p-4">
              {orgTree ? renderOrgNode(orgTree) : (
                <p className="text-xs text-steelGray italic">Building Org chart tree representation...</p>
              )}
            </div>
            
            <div className="border-t border-platinumSilver/60 pt-4 mt-6 text-center text-[10px] text-steelGray italic font-semibold">
              Hierarchy compliance is walked recursively. Approvals escalate up to the Business Head.
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start animate-fade-in">
          
          {/* Section A: Custom Field Builder */}
          <div className="bg-white border border-platinumSilver rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center space-x-2 border-b border-platinumSilver pb-2">
              <Plus className="w-5 h-5 text-deepEmerald" />
              <h3 className="text-base font-serif font-bold text-midnightOnyx">Custom Fields Builder</h3>
            </div>
            
            {/* Field Addition Form */}
            <form onSubmit={handleAddCustomField} className="space-y-4 bg-softLinen p-4 rounded-xl border border-platinumSilver/40">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Field Label name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Passport Number"
                    value={newFieldLabel}
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                    className="w-full bg-white border border-platinumSilver text-xs rounded p-2 focus:ring-1 focus:ring-deepEmerald focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Data Type</label>
                  <select
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value as any)}
                    className="w-full bg-white border border-platinumSilver text-xs rounded p-2 focus:outline-none"
                  >
                    <option value="text">Text (String)</option>
                    <option value="number">Number (Integer)</option>
                    <option value="date">Date</option>
                    <option value="select">Dropdown Choice</option>
                  </select>
                </div>
              </div>

              {newFieldType === 'select' && (
                <div className="space-y-1 animate-fade-in">
                  <label className="text-[10px] font-bold text-steelGray uppercase tracking-wider">Dropdown Options (Comma separated)</label>
                  <input
                    type="text"
                    required
                    placeholder="Yes, No, Pending"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    className="w-full bg-white border border-platinumSilver text-xs rounded p-2 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2 bg-deepEmerald text-white font-bold text-xs rounded-lg hover:bg-emerald-800 transition-colors shadow-sm"
              >
                Insert Custom Field Schema
              </button>
            </form>

            {/* Existing Custom Fields list */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-midnightOnyx uppercase tracking-wider">Existing Dynamic Fields</span>
              {currentTenant.customFields.length > 0 ? (
                <div className="divide-y divide-platinumSilver border border-platinumSilver rounded-xl overflow-hidden text-xs">
                  {currentTenant.customFields.map((field: CustomFieldSchema) => (
                    <div key={field.id} className="p-3 bg-white flex justify-between items-center">
                      <div>
                        <p className="font-bold text-midnightOnyx">{field.label}</p>
                        <p className="text-[10px] text-steelGray font-mono">ID: {field.id} | Type: {field.type.toUpperCase()}</p>
                      </div>
                      <button 
                        onClick={() => handleDeleteCustomField(field.id)}
                        className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-steelGray italic bg-softLinen p-4 rounded-xl border border-dashed border-platinumSilver text-center">
                  No custom fields configured. Core CRM remains industry agnostic.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-6">
            {/* Section B: Custom Role Names Configurator */}
            <div className="bg-white border border-platinumSilver rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center space-x-2 border-b border-platinumSilver pb-2">
                <Key className="w-5 h-5 text-deepImperialBlue" />
                <h3 className="text-base font-serif font-bold text-midnightOnyx">Workspace Role Configurator</h3>
              </div>

              <form onSubmit={handleSaveRoleConfigs} className="space-y-4">
                <p className="text-xs text-steelGray leading-normal">
                  Define workspace roles, adjust hierarchy weights (abstract tiers 1 to 8), and configure chain of reporting.
                </p>
                
                <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                  {roles.map((rc, idx) => (
                    <div key={rc.id} className="bg-softLinen p-3 rounded-xl border border-platinumSilver/60 space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="font-mono text-[10px] font-bold text-steelGray uppercase">ID: {rc.id}</span>
                        {rc.id !== 'role-ceo' && rc.id !== 'role-admin' && rc.id !== 'role-founder' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRole(rc.id)}
                            className="text-red-500 hover:text-red-700 font-bold text-[10px] uppercase"
                          >
                            Delete Role
                          </button>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[9px] text-steelGray uppercase tracking-wider block font-bold">Role Title</label>
                          <input
                            type="text"
                            required
                            value={rc.name}
                            onChange={(e) => handleRoleChange(idx, 'name', e.target.value)}
                            className="w-full bg-white border border-platinumSilver text-xs rounded p-1.5 focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] text-steelGray uppercase tracking-wider block font-bold">Permission Tier</label>
                          <select
                            value={rc.tier}
                            onChange={(e) => handleRoleChange(idx, 'tier', Number(e.target.value))}
                            className="w-full bg-white border border-platinumSilver text-xs rounded p-1.5 focus:outline-none"
                          >
                            <option value="1">Tier 1 (CEO / Owner)</option>
                            <option value="2">Tier 2 (Director)</option>
                            <option value="3">Tier 3 (Business Head)</option>
                            <option value="4">Tier 4 (Admin Config)</option>
                            <option value="5">Tier 5 (HR / Non-CRM)</option>
                            <option value="6">Tier 6 (Team Manager)</option>
                            <option value="7">Tier 7 (Team Leader)</option>
                            <option value="8">Tier 8 (Executive / Sales)</option>
                            <option value="0">Tier 0 (Founder Bypass)</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] text-steelGray uppercase tracking-wider block font-bold">Reports To Role</label>
                        <select
                          value={rc.reportingToRoleId || ''}
                          onChange={(e) => handleRoleChange(idx, 'reportingToRoleId', e.target.value || null)}
                          className="w-full bg-white border border-platinumSilver text-xs rounded p-1.5 focus:outline-none"
                        >
                          <option value="">-- No Direct Report / Top Level --</option>
                          {roles.filter(r => r.id !== rc.id).map(r => (
                            <option key={r.id} value={r.id}>{r.name} ({r.id})</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={handleAddRole}
                    className="flex-1 py-2 bg-white border border-platinumSilver hover:bg-slate-50 text-midnightOnyx font-bold text-xs rounded-lg transition-colors shadow-sm"
                  >
                    + Add Custom Role
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-deepImperialBlue hover:bg-blue-800 text-white font-bold text-xs rounded-lg transition-colors shadow-sm"
                  >
                    Save Hierarchy
                  </button>
                </div>
              </form>
            </div>

            {/* Section C: Subscription Tier View */}
            <div className="bg-white border border-platinumSilver rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center space-x-2 border-b border-platinumSilver pb-2">
                <Building className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-serif font-bold text-midnightOnyx">Workspace Subscription</h3>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="bg-softLinen p-3 rounded-xl border border-platinumSilver/40">
                  <span className="text-[9px] text-steelGray block font-semibold uppercase tracking-wider font-bold">Active Tier Plan</span>
                  <span className="font-bold text-deepCharcoal mt-1 block text-sm">
                    {currentTenant.subscriptionTier}
                  </span>
                </div>
                <div className="bg-softLinen p-3 rounded-xl border border-platinumSilver/40">
                  <span className="text-[9px] text-steelGray block font-semibold uppercase tracking-wider font-bold">Billing Status</span>
                  <span className="font-bold text-emerald-600 mt-1 block text-sm uppercase">
                    {currentTenant.billingStatus}
                  </span>
                </div>
              </div>

              {/* Limit progress */}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-steelGray">Seats Allocation Usage:</span>
                  <span className="text-midnightOnyx">{seatsUsed} / {tierLimit.maxSeats} Users</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2">
                  <div 
                    className="bg-indigo-600 h-2 rounded-full" 
                    style={{ width: `${Math.min((seatsUsed / tierLimit.maxSeats) * 100, 100)}%` }} 
                  />
                </div>
              </div>

              <div className="bg-indigo-50 border border-indigo-200 p-3.5 rounded-xl space-y-2">
                <span className="font-bold text-[11px] text-indigo-900 block">Subscription Tier Feature Access:</span>
                <ul className="list-disc pl-4 text-[10px] text-indigo-800 space-y-1">
                  <li>RAG vector storage allowed up to {tierLimit.ragStorageLimitMB} MB</li>
                  <li>Features enabled: {tierLimit.features.join(', ') || 'Core CRM Features'}</li>
                </ul>
              </div>

              <button
                onClick={handleRequestUpgrade}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-800 text-white font-bold text-xs rounded-lg transition-all shadow-sm flex items-center justify-center space-x-1.5"
              >
                <ArrowUpCircle className="w-4 h-4" />
                <span>Request Plan Upgrade / Add Seats</span>
              </button>
            </div>

            {/* Section D: DPDP Data Export & Compliance */}
            <div className="bg-white border border-platinumSilver rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center space-x-2 border-b border-platinumSilver pb-2">
                <Download className="w-5 h-5 text-deepImperialBlue" />
                <h3 className="text-base font-serif font-bold text-midnightOnyx">DPDP Compliance Export</h3>
              </div>
              <p className="text-xs text-steelGray">
                Export a time-limited 24-hour signed download package containing your tenant's complete dataset (Users, Leads, Audit Logs, and Call Logs) for regulatory compliance or data portability.
              </p>
              <button
                onClick={async () => {
                  const res = await exportCompliancePackageAsync(currentUser.tenant_id);
                  if (res.downloadUrl) {
                    window.open(`${API_BASE_URL}${res.downloadUrl}`, '_blank');
                  } else {
                    alert(res.error || 'Export failed');
                  }
                }}
                className="w-full py-2.5 bg-deepCharcoal hover:bg-black text-white font-bold text-xs rounded-lg transition-colors shadow-sm flex items-center justify-center space-x-2"
              >
                <Download className="w-4 h-4 text-deepEmerald" />
                <span>Generate Signed DPDP Compliance Package (24h Link)</span>
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};
