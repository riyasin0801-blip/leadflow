import { 
  LayoutDashboard, 
  GitBranch, 
  Users, 
  ShieldAlert, 
  BookOpen, 
  Activity,
  FolderLock,
  Building,
  LogOut
} from 'lucide-react';
import { type UserProfile, type Tenant, type TenantRole, db, getRoleCustomName } from '../db/base44BaaS';
import { LeadYardLogo } from './LeadYardLogo';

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
    { id: 'superadmin', label: 'Onboard New Company', icon: Building, tiers: [-1, 0, 1, 2, 3, 4] },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, tiers: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8] },
    { id: 'pipeline', label: getVerticalLabel('Pipeline'), icon: GitBranch, tiers: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8] },
    { id: 'hr', label: 'HR & Org Structure', icon: Users, tiers: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8] },
    { id: 'audit', label: 'Audit & Records', icon: ShieldAlert, tiers: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8] },
    { id: 'knowledge', label: getVerticalLabel('Knowledge'), icon: BookOpen, tiers: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8] },
  ];

  const allowedItems = navItems.filter(item => 
    item.tiers.includes(userTier)
  );

  return (
    <div className="w-64 bg-white text-gray-800 flex flex-col h-screen select-none border-r border-gray-200 transition-all duration-300">
      {/* Brand Logo Header */}
      <div className="p-6 border-b border-gray-100 flex items-center">
        <LeadYardLogo variant="lockup" darkMode={false} size={32} />
      </div>

      {/* User Information Display */}
      <div className="p-4 mx-4 my-3 bg-violet-50 rounded-xl border border-violet-100 flex items-center space-x-3">
        <img 
          src={currentUser.photo} 
          alt={currentUser.full_name} 
          className="w-10 h-10 rounded-full object-cover ring-2 ring-violet-300"
        />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-gray-900 truncate">{currentUser.full_name}</p>
          <div className="flex flex-col space-y-0.5">
            <span className="text-[9px] text-violet-600 font-mono uppercase tracking-wider truncate font-semibold">
              {getRoleCustomName(currentUser.tenant_id, currentUser.role)}
            </span>
            {currentUser.is_ojt && (
              <span className="text-[9px] bg-amber-100 text-amber-700 px-1 py-0.2 rounded font-mono uppercase w-fit font-bold border border-amber-200">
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
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 group cursor-pointer ${
                isActive 
                  ? 'bg-violet-100 text-violet-900 shadow-sm border border-violet-200' 
                  : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <Icon className={`w-4 h-4 transition-transform duration-200 group-hover:scale-110 ${isActive ? 'text-violet-600' : 'text-gray-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}

        {onLogout && (
          <button
            onClick={onLogout}
            className="w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-sm font-medium text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all duration-200 group mt-4 cursor-pointer"
          >
            <LogOut className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
            <span>Logout Session</span>
          </button>
        )}
      </nav>

      {/* Security Level Indicator / Vault Badge */}
      <div className="p-4 border-t border-gray-100 flex flex-col space-y-2">
        <div className="flex items-center justify-between text-[11px] text-gray-500">
          <span className="flex items-center space-x-1">
            <FolderLock className="w-3.5 h-3.5 text-violet-500" />
            <span>Vault Badge:</span>
          </span>
          <span className="font-mono font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded text-[10px]">
            {currentUser.employee_id}
          </span>
        </div>
        <div className="flex items-center space-x-2 bg-gray-50 p-2 rounded-xl border border-gray-200">
          <Activity className="w-3.5 h-3.5 text-violet-500 animate-pulse shrink-0" />
          <span className="text-[10px] text-gray-500 font-mono truncate font-semibold">
            {currentUser.tenant_id === 'platform-yugantar' ? 'RLS: Platform Owner' : `RLS: ${tenant?.name || 'Isolated Workspace'}`}
          </span>
        </div>
      </div>
    </div>
  );
};
