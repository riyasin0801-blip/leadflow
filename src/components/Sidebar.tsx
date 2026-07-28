import { 
  LayoutDashboard, 
  GitBranch, 
  Users, 
  ShieldAlert, 
  BookOpen, 
  Activity,
  FolderLock,
  ShieldCheck,
  LogOut
} from 'lucide-react';
import { type UserProfile, type Tenant, type TenantRole, db, getRoleCustomName } from '../db/base44BaaS';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: UserProfile;
  industryMask: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  activeTab, 
  setActiveTab, 
  currentUser,
  industryMask,
  onLogout
}) => {
  
  // Custom label relabeling for Industry Masking
  const getVerticalLabel = (base: string) => {
    if (base === 'Pipeline') {
      if (industryMask === 'education') return 'Student Pipeline';
      if (industryMask === 'healthcare') return 'Patient Intake';
      if (industryMask === 'real_estate') return 'Property Buyers';
      if (industryMask === 'manufacturing') return 'Supply Intake';
      if (industryMask === 'it') return 'IT Software Deals';
    }
    if (base === 'Knowledge') {
      if (industryMask === 'education') return 'University Syllabus';
      if (industryMask === 'healthcare') return 'Medical Wiki';
      if (industryMask === 'real_estate') return 'RERA Regulations';
      if (industryMask === 'manufacturing') return 'Mfg SLA Standards';
      if (industryMask === 'it') return 'SOC2 Compliance Library';
    }
    return base;
  };

  // Resolve user tier for navigation item filtering
  const tenant = db.getTenants().find((t: Tenant) => t.id === currentUser.tenant_id);
  const roleObj = tenant?.roles?.find((r: TenantRole) => r.id === currentUser.role);
  const userTier = roleObj !== undefined ? roleObj.tier : (
    currentUser.role === 'Super Admin' ? -1 :
    currentUser.role.includes('founder') ? 0 :
    currentUser.role.includes('ceo') ? 1 :
    currentUser.role.includes('dir') ? 2 :
    currentUser.role.includes('bhead') ? 3 :
    currentUser.role.includes('admin') ? 4 :
    currentUser.role.includes('hr') ? 5 :
    currentUser.role.includes('mgr') ? 6 :
    currentUser.role.includes('tlead') ? 7 : 8
  );

  const navItems = [
    { id: 'superadmin', label: 'Super Admin Panel', icon: ShieldCheck, tiers: [-1] },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, tiers: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
    { id: 'pipeline', label: getVerticalLabel('Pipeline'), icon: GitBranch, tiers: [0, 1, 2, 3, 6, 7, 8] },
    { id: 'hr', label: 'HR & Org Structure', icon: Users, tiers: [0, 1, 2, 4, 5] },
    { id: 'audit', label: 'Audit & Records', icon: ShieldAlert, tiers: [0, 1, 2, 3, 4, 5, 6, 7] },
    { id: 'knowledge', label: getVerticalLabel('Knowledge'), icon: BookOpen, tiers: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
  ];

  const allowedItems = navItems.filter(item => 
    item.tiers.includes(userTier)
  );

  return (
    <div className="w-64 bg-midnightOnyx text-white flex flex-col h-screen select-none border-r border-deepCharcoal transition-all duration-300">
      {/* Brand Logo Header */}
      <div className="p-6 border-b border-deepCharcoal flex items-center space-x-3">
        <div className="w-8 h-8 rounded-lg bg-deepEmerald flex items-center justify-center font-serif text-lg font-bold text-softLinen shadow-md border border-emerald-500/20">
          LY
        </div>
        <div>
          <h1 className="text-xl font-serif font-bold text-softLinen leading-none">LeadYard</h1>
          <span className="text-[9px] text-emerald-400 tracking-wider font-mono font-semibold block mt-0.5">by Ramansh Ventures</span>
        </div>
      </div>

      {/* User Information Display */}
      <div className="p-4 mx-4 my-3 bg-deepCharcoal/50 rounded-xl border border-platinumSilver/5 flex items-center space-x-3">
        <img 
          src={currentUser.photo} 
          alt={currentUser.full_name} 
          className="w-10 h-10 rounded-full object-cover ring-2 ring-deepEmerald/50"
        />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-softLinen truncate">{currentUser.full_name}</p>
          <div className="flex flex-col space-y-0.5">
            <span className="text-[9px] text-blue-300 font-mono uppercase tracking-wider truncate">
              {getRoleCustomName(currentUser.tenant_id, currentUser.role)}
            </span>
            {currentUser.is_ojt && (
              <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded font-mono uppercase w-fit">
                OJT
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-2 space-y-1">
        {allowedItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group ${
                isActive 
                  ? 'bg-deepCharcoal text-softLinen shadow-inner border-l-4 border-deepEmerald' 
                  : 'text-steelGray hover:text-softLinen hover:bg-deepCharcoal/30'
              }`}
            >
              <Icon className={`w-4 h-4 transition-transform duration-200 group-hover:scale-110 ${isActive ? 'text-deepEmerald' : 'text-steelGray'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}

        {onLogout && (
          <button
            onClick={onLogout}
            className="w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-950/20 transition-all duration-200 group mt-4 border border-red-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
            <span>Logout Session</span>
          </button>
        )}
      </nav>

      {/* Security Level Indicator / Vault Badge */}
      <div className="p-4 border-t border-deepCharcoal flex flex-col space-y-2">
        <div className="flex items-center justify-between text-[11px] text-steelGray">
          <span className="flex items-center space-x-1">
            <FolderLock className="w-3.5 h-3.5 text-deepEmerald" />
            <span>Vault Monogram:</span>
          </span>
          <span className="font-mono font-bold text-deepImperialBlue bg-blue-900/20 px-1 py-0.5 rounded">
            {currentUser.employee_id.replace('EMP-', '')}
          </span>
        </div>
        <div className="flex items-center space-x-2 bg-black/20 p-2 rounded border border-red-900/10">
          <Activity className="w-3.5 h-3.5 text-red-400 animate-pulse" />
          <span className="text-[10px] text-steelGray font-mono truncate">
            {currentUser.tenant_id === 'platform-yugantar' ? 'RLS: Fully Isolated Platform' : `RLS Active: ${currentUser.tenant_id}`}
          </span>
        </div>
      </div>
    </div>
  );
};
