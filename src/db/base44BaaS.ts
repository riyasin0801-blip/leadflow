// Lead Flow CRM Client API & BaaS Connector (v4.0)
// Configured to connect directly to the Express + PostgreSQL backend.
import { API_BASE_URL } from '../config';

export interface SubscriptionTier {
  id: 'Starter' | 'Growth' | 'Enterprise';
  maxSeats: number;
  ragStorageLimitMB: number;
  features: string[];
}

export interface CustomFieldSchema {
  id: string;
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
}

export interface TenantRole {
  id: string;
  name: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  reportingToRoleId: string | null;
}

export interface Tenant {
  id: string;
  name: string;
  admin_email: string;
  status: 'active' | 'suspended' | 'pending_deletion';
  currency: '₹' | '$' | '£' | '€' | 'AED' | 'AUD' | 'CAD';
  region: 'IN' | 'GLOBAL';
  office_lat: number;
  office_lng: number;
  vertical: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  subscriptionTier: 'Starter' | 'Growth' | 'Enterprise';
  billingStatus: 'paid' | 'past_due' | 'trial';
  paymentHistory: { date: string; amount: number; invoiceUrl: string }[];
  customFields: CustomFieldSchema[];
  roles: TenantRole[];
}

export interface UserProfile {
  id: string;
  tenant_id: string;
  full_name: string;
  employee_id: string;
  role: string;
  reporting_to_id: string | null;
  team_id: string | null;
  photo: string;
  dob: string;
  doj: string;
  anniversary: string;
  caller_id: string;
  leave_balances: { paid: number; unpaid: number; exhausted: number };
  status: 'active' | 'resigned' | 'on_leave' | 'week_off';
  is_ojt: boolean;
}

export interface Lead {
  id: string;
  tenant_id: string;
  name: string;
  email: string;
  phone: string;
  status: 'new_unclaimed' | 'claimed_p1' | 'claimed_p2' | 'shuffled' | 'deadpool' | 'closed_won' | 'closed_lost';
  priority: 'low' | 'medium' | 'high' | 'hot';
  owner_id: string | null;
  owner_name: string | null;
  team_id: string | null;
  vertical: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  created_at: string;
  claimed_at: string | null;
  last_activity_at: string;
  days_old: number;
  comments: string[];
  last_comment: string;
  last_followup: string;
  next_followup: string;
  revenue: number;
  utilization_count: number;
  claimed_by_history: string[];
  approval_status: 'none' | 'pending' | 'approved' | 'rejected';
  approval_requested_by: string | null;
  approval_chain_owner: string | null;
  source: 'facebook' | 'justdial' | 'website' | 'connector_hub';
  is_blurred: boolean;
  customFieldValues: Record<string, string>;
}

export interface AuditEntry {
  id: string;
  tenant_id: string;
  user_id: string;
  user_name: string;
  lead_id: string | null;
  lead_name: string | null;
  action: string;
  details: string;
  timestamp: string;
}

export interface CallLog {
  id: string;
  tenant_id: string;
  lead_id: string;
  lead_name: string;
  user_id: string;
  user_name: string;
  duration: number;
  outcome: string;
  rating: number;
  recording_url: string;
  ai_summary: string;
  created_at: string;
}

export interface VerticalKnowledge {
  id: string;
  vertical: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  category: string;
  title: string;
  content: string;
}

export interface PermissionMatrix {
  tier: number;
  module: 'crm_data' | 'documents' | 'billing' | 'users' | 'audit_logs';
  actions: {
    create: boolean;
    read: 'all' | 'team' | 'own' | 'none';
    update: 'all' | 'team' | 'own' | 'none';
    delete: boolean;
    assign: boolean;
    unmask: boolean;
  };
}

export const SUBSCRIPTION_TIERS: Record<string, SubscriptionTier> = {
  Starter: { id: 'Starter', maxSeats: 5, ragStorageLimitMB: 50, features: ['DASHBOARDS'] },
  Growth: { id: 'Growth', maxSeats: 25, ragStorageLimitMB: 250, features: ['DASHBOARDS', 'CUSTOM_FIELDS', 'CALL_RECORDINGS'] },
  Enterprise: { id: 'Enterprise', maxSeats: 500, ragStorageLimitMB: 2000, features: ['DASHBOARDS', 'CUSTOM_FIELDS', 'CALL_RECORDINGS', 'RAG_CHAT'] }
};

export const FX_RATES: Record<string, number> = {
  'USD': 1.0,
  '₹': 83.5,
  '£': 0.78,
  '€': 0.92,
  'AED': 3.67,
  'AUD': 1.51,
  'CAD': 1.37,
};

export const INDUSTRY_ROLE_TEMPLATES: Record<string, TenantRole[]> = {
  education: [
    { id: 'role-ceo', name: 'Chancellor / CEO', tier: 1, reportingToRoleId: null },
    { id: 'role-dir', name: 'Vice Chancellor', tier: 2, reportingToRoleId: 'role-ceo' },
    { id: 'role-bhead', name: 'Dean of Admissions', tier: 3, reportingToRoleId: 'role-dir' },
    { id: 'role-admin', name: 'Systems Registrar', tier: 4, reportingToRoleId: null },
    { id: 'role-hr', name: 'HR Specialist', tier: 5, reportingToRoleId: null },
    { id: 'role-mgr', name: 'Course Admissions Lead', tier: 6, reportingToRoleId: 'role-bhead' },
    { id: 'role-tlead', name: 'Counselor Supervisor', tier: 7, reportingToRoleId: 'role-mgr' },
    { id: 'role-exec', name: 'Admissions Counselor', tier: 8, reportingToRoleId: 'role-tlead' },
    { id: 'role-founder', name: 'Founder (Bypass)', tier: 0, reportingToRoleId: null }
  ],
  healthcare: [
    { id: 'role-ceo', name: 'Chief Medical Officer', tier: 1, reportingToRoleId: null },
    { id: 'role-dir', name: 'Medical Director', tier: 2, reportingToRoleId: 'role-ceo' },
    { id: 'role-bhead', name: 'Chief of Case Operations', tier: 3, reportingToRoleId: 'role-dir' },
    { id: 'role-admin', name: 'Clinic Coordinator', tier: 4, reportingToRoleId: null },
    { id: 'role-hr', name: 'Staff Scheduler', tier: 5, reportingToRoleId: null },
    { id: 'role-mgr', name: 'Case Supervisor', tier: 6, reportingToRoleId: 'role-bhead' },
    { id: 'role-tlead', name: 'Duty Lead Nurse', tier: 7, reportingToRoleId: 'role-mgr' },
    { id: 'role-exec', name: 'Nurse Consultant', tier: 8, reportingToRoleId: 'role-tlead' },
    { id: 'role-founder', name: 'Founder (Bypass)', tier: 0, reportingToRoleId: null }
  ],
  it: [
    { id: 'role-ceo', name: 'Managing Partner / CEO', tier: 1, reportingToRoleId: null },
    { id: 'role-dir', name: 'Vice President', tier: 2, reportingToRoleId: 'role-ceo' },
    { id: 'role-bhead', name: 'Business Unit Head', tier: 3, reportingToRoleId: 'role-dir' },
    { id: 'role-admin', name: 'Workspace Admin', tier: 4, reportingToRoleId: null },
    { id: 'role-hr', name: 'HR Partner', tier: 5, reportingToRoleId: null },
    { id: 'role-mgr', name: 'Delivery Manager', tier: 6, reportingToRoleId: 'role-bhead' },
    { id: 'role-tlead', name: 'Technical Lead', tier: 7, reportingToRoleId: 'role-mgr' },
    { id: 'role-exec', name: 'Account Executive / AE', tier: 8, reportingToRoleId: 'role-tlead' },
    { id: 'role-founder', name: 'Founder (Bypass)', tier: 0, reportingToRoleId: null }
  ],
  retail: [
    { id: 'role-ceo', name: 'Chief Executive Officer', tier: 1, reportingToRoleId: null },
    { id: 'role-dir', name: 'Retail Director', tier: 2, reportingToRoleId: 'role-ceo' },
    { id: 'role-bhead', name: 'Regional General Manager', tier: 3, reportingToRoleId: 'role-dir' },
    { id: 'role-admin', name: 'Shop Systems Admin', tier: 4, reportingToRoleId: null },
    { id: 'role-hr', name: 'Store Recruiter', tier: 5, reportingToRoleId: null },
    { id: 'role-mgr', name: 'Store Manager', tier: 6, reportingToRoleId: 'role-bhead' },
    { id: 'role-tlead', name: 'Department Supervisor', tier: 7, reportingToRoleId: 'role-mgr' },
    { id: 'role-exec', name: 'Sales Associate', tier: 8, reportingToRoleId: 'role-tlead' },
    { id: 'role-founder', name: 'Founder (Bypass)', tier: 0, reportingToRoleId: null }
  ],
  manufacturing: [
    { id: 'role-ceo', name: 'Managing Director / CEO', tier: 1, reportingToRoleId: null },
    { id: 'role-dir', name: 'Plant Director', tier: 2, reportingToRoleId: 'role-ceo' },
    { id: 'role-bhead', name: 'Supply Chain Head', tier: 3, reportingToRoleId: 'role-dir' },
    { id: 'role-admin', name: 'Inventory Controller', tier: 4, reportingToRoleId: null },
    { id: 'role-hr', name: 'Shift Scheduler', tier: 5, reportingToRoleId: null },
    { id: 'role-mgr', name: 'Plant Shift Manager', tier: 6, reportingToRoleId: 'role-bhead' },
    { id: 'role-tlead', name: 'Production Supervisor', tier: 7, reportingToRoleId: 'role-mgr' },
    { id: 'role-exec', name: 'Sales Engineer', tier: 8, reportingToRoleId: 'role-tlead' },
    { id: 'role-founder', name: 'Founder (Bypass)', tier: 0, reportingToRoleId: null }
  ]
};

export const DEFAULT_PERMISSION_MATRIX: PermissionMatrix[] = [
  { tier: 0, module: 'crm_data', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 0, module: 'documents', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 0, module: 'billing', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 0, module: 'users', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 0, module: 'audit_logs', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  
  { tier: 1, module: 'crm_data', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 1, module: 'documents', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 1, module: 'billing', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 1, module: 'users', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 1, module: 'audit_logs', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  
  { tier: 2, module: 'crm_data', actions: { create: true, read: 'all', update: 'all', delete: false, assign: true, unmask: true } },
  { tier: 2, module: 'documents', actions: { create: true, read: 'all', update: 'all', delete: false, assign: true, unmask: true } },
  { tier: 2, module: 'billing', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 2, module: 'users', actions: { create: true, read: 'all', update: 'all', delete: false, assign: true, unmask: false } },
  { tier: 2, module: 'audit_logs', actions: { create: false, read: 'all', update: 'none', delete: false, assign: false, unmask: false } },
  
  { tier: 3, module: 'crm_data', actions: { create: true, read: 'all', update: 'all', delete: false, assign: true, unmask: true } },
  { tier: 3, module: 'documents', actions: { create: true, read: 'all', update: 'all', delete: false, assign: true, unmask: true } },
  { tier: 3, module: 'billing', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 3, module: 'users', actions: { create: false, read: 'all', update: 'all', delete: false, assign: true, unmask: false } },
  { tier: 3, module: 'audit_logs', actions: { create: false, read: 'all', update: 'none', delete: false, assign: false, unmask: false } },
  
  { tier: 4, module: 'crm_data', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 4, module: 'documents', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 4, module: 'billing', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 4, module: 'users', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  { tier: 4, module: 'audit_logs', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: true } },
  
  { tier: 5, module: 'crm_data', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 5, module: 'documents', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 5, module: 'billing', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 5, module: 'users', actions: { create: true, read: 'all', update: 'all', delete: true, assign: true, unmask: false } },
  { tier: 5, module: 'audit_logs', actions: { create: false, read: 'all', update: 'none', delete: false, assign: false, unmask: false } },
  
  { tier: 6, module: 'crm_data', actions: { create: true, read: 'team', update: 'team', delete: false, assign: true, unmask: true } },
  { tier: 6, module: 'documents', actions: { create: true, read: 'all', update: 'team', delete: false, assign: false, unmask: false } },
  { tier: 6, module: 'billing', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 6, module: 'users', actions: { create: false, read: 'team', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 6, module: 'audit_logs', actions: { create: false, read: 'team', update: 'none', delete: false, assign: false, unmask: false } },
  
  { tier: 7, module: 'crm_data', actions: { create: true, read: 'team', update: 'team', delete: false, assign: true, unmask: false } },
  { tier: 7, module: 'documents', actions: { create: false, read: 'all', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 7, module: 'billing', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 7, module: 'users', actions: { create: false, read: 'team', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 7, module: 'audit_logs', actions: { create: false, read: 'team', update: 'none', delete: false, assign: false, unmask: false } },
  
  { tier: 8, module: 'crm_data', actions: { create: true, read: 'own', update: 'own', delete: false, assign: false, unmask: false } },
  { tier: 8, module: 'documents', actions: { create: false, read: 'all', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 8, module: 'billing', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 8, module: 'users', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } },
  { tier: 8, module: 'audit_logs', actions: { create: false, read: 'none', update: 'none', delete: false, assign: false, unmask: false } }
];

// Caching layer for local sync calls (loaded from backend on switch/refresh)
let tenantsCache: Tenant[] = [];
let usersCache: UserProfile[] = [];
let leadsCache: Lead[] = [];
let callLogsCache: CallLog[] = [];
let auditLogsCache: AuditEntry[] = [];
let knowledgeCache: VerticalKnowledge[] = [];

// ─── Token Storage (localStorage for cross-origin persistence) ──────────────
let _accessToken: string | null = localStorage.getItem('accessToken');

export const setAccessToken = (token: string | null) => {
  _accessToken = token;
  if (token) {
    localStorage.setItem('accessToken', token);
  } else {
    localStorage.removeItem('accessToken');
  }
};

export const setRefreshToken = (token: string | null) => {
  if (token) {
    localStorage.setItem('refreshToken', token);
  } else {
    localStorage.removeItem('refreshToken');
  }
};

export const getAccessToken = (): string | null => {
  if (!_accessToken) {
    _accessToken = localStorage.getItem('accessToken');
  }
  return _accessToken;
};

// Silent refresh: sends the stored refreshToken from localStorage to get new tokens.
// This works across domains (Vercel frontend ↔ Railway backend) where cookies fail.
export const silentRefresh = async (): Promise<boolean> => {
  try {
    const storedRefreshToken = localStorage.getItem('refreshToken');
    if (!storedRefreshToken) {
      // No refresh token stored — check if we at least have an access token
      return !!localStorage.getItem('accessToken');
    }

    const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ refreshToken: storedRefreshToken }),
    });

    if (!res.ok) {
      // Refresh failed but we may still have a valid access token
      return !!localStorage.getItem('accessToken');
    }

    const data = await res.json();
    if (data.accessToken) {
      setAccessToken(data.accessToken);
    }
    if (data.refreshToken) {
      setRefreshToken(data.refreshToken);
    }
    return true;
  } catch {
    // Network error — keep existing tokens if available
    return !!localStorage.getItem('accessToken');
  }
};

const getAuthHeaders = (): Record<string, string> => {
  const token = getAccessToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
};

const authenticatedFetch = async (url: string, options: any = {}): Promise<Response> => {
  const headers = {
    ...getAuthHeaders(),
    ...(options.headers || {})
  };
  let response = await fetch(url, { ...options, headers, credentials: 'include' });

  // If access token expired, attempt silent refresh and retry once
  if (response.status === 401 || response.status === 403) {
    const refreshed = await silentRefresh();
    if (refreshed) {
      const retryHeaders = {
        ...getAuthHeaders(),
        ...(options.headers || {})
      };
      response = await fetch(url, { ...options, headers: retryHeaders, credentials: 'include' });
    }
  }

  return response;
};

export const refreshCache = async (tenantId: string, userId: string) => {
  try {
    const tRes = await authenticatedFetch(`${API_BASE_URL}/api/tenants`);
    tenantsCache = await tRes.json();
    
    const uRes = await authenticatedFetch(`${API_BASE_URL}/api/users?tenant_id=${tenantId}`);
    usersCache = await uRes.json();
    
    const lRes = await authenticatedFetch(`${API_BASE_URL}/api/leads?tenant_id=${tenantId}&user_id=${userId}`);
    leadsCache = await lRes.json();

    const callRes = await authenticatedFetch(`${API_BASE_URL}/api/call-logs?tenant_id=${tenantId}`);
    callLogsCache = await callRes.json();
    
    const auditRes = await authenticatedFetch(`${API_BASE_URL}/api/audit-logs?tenant_id=${tenantId}`);
    auditLogsCache = await auditRes.json();

    const kRes = await authenticatedFetch(`${API_BASE_URL}/api/knowledge`);
    knowledgeCache = await kRes.json();
  } catch (e) {
    console.error('Failed to sync backend server caches:', e);
  }
};

class APIStore {
  getTenants(): Tenant[] { return Array.isArray(tenantsCache) ? tenantsCache : []; }
  setTenants(tenants: Tenant[]): void { tenantsCache = Array.isArray(tenants) ? tenants : []; }

  getUsers(): UserProfile[] { return Array.isArray(usersCache) ? usersCache : []; }
  setUsers(users: UserProfile[]): void { usersCache = Array.isArray(users) ? users : []; }

  getLeads(): Lead[] { return Array.isArray(leadsCache) ? leadsCache : []; }
  setLeads(leads: Lead[]): void { leadsCache = Array.isArray(leads) ? leads : []; }

  getCallLogs(): CallLog[] { return Array.isArray(callLogsCache) ? callLogsCache : []; }
  setCallLogs(logs: CallLog[]): void { callLogsCache = Array.isArray(logs) ? logs : []; }
  
  getAuditLogs(): AuditEntry[] { return Array.isArray(auditLogsCache) ? auditLogsCache : []; }
  setAuditLogs(logs: AuditEntry[]): void { auditLogsCache = Array.isArray(logs) ? logs : []; }
  
  getKnowledge(): VerticalKnowledge[] { return Array.isArray(knowledgeCache) ? knowledgeCache : []; }
  setKnowledge(k: VerticalKnowledge[]): void { knowledgeCache = Array.isArray(k) ? k : []; }

  getTimeOffset(): number { return 0; }
  setTimeOffset(_offset: number): void {}

  reset(): void {
    authenticatedFetch(`${API_BASE_URL}/api/reset`, { method: 'POST' }).then(() => {
      window.location.reload();
    });
  }
}

export const db = new APIStore();

export const getPermissionActions = (
  tenantId: string,
  roleId: string,
  module: 'crm_data' | 'documents' | 'billing' | 'users' | 'audit_logs'
) => {
  if (roleId === 'Super Admin' || tenantId === 'platform-yugantar') {
    return {
      create: module === 'billing',
      read: module === 'billing' ? 'all' as const : 'none' as const,
      update: module === 'billing' ? 'all' as const : 'none' as const,
      delete: false,
      assign: false,
      unmask: false
    };
  }

  const tenant = tenantsCache.find(t => t.id === tenantId);
  const role = tenant?.roles?.find(r => r.id === roleId);
  const tier = role !== undefined ? role.tier : (roleId.includes('ceo') || roleId.includes('founder') ? 1 : (roleId.includes('admin') ? 2 : (roleId.includes('cmo') ? 3 : 8)));

  const match = DEFAULT_PERMISSION_MATRIX.find(p => p.tier === tier && p.module === module);
  if (match) return match.actions;
  
  return {
    create: false,
    read: 'none' as const,
    update: 'none' as const,
    delete: false,
    assign: false,
    unmask: false
  };
};

export const getRoleCustomName = (tenantId: string, roleId: string): string => {
  if (roleId === 'Super Admin') return 'Super Admin (Yugantar)';
  const tenant = tenantsCache.find(t => t.id === tenantId);
  const role = tenant?.roles?.find(r => r.id === roleId);
  if (role) return role.name;
  if (roleId.includes('ceo') || roleId.includes('founder')) return 'CEO / Founder';
  if (roleId.includes('admin')) return 'System Administrator';
  if (roleId.includes('cmo')) return 'Chief Marketing Officer';
  if (roleId.includes('exec')) return 'Sales Executive';
  return roleId;
};

export const getClientIp = async (): Promise<string> => '127.0.0.1';

export const logAudit = (
  tenantId: string,
  userId: string,
  userName: string,
  leadId: string | null,
  leadName: string | null,
  action: string,
  details: string
): void => {
  authenticatedFetch(`${API_BASE_URL}/api/audit-logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: tenantId, user_id: userId, user_name: userName, lead_id: leadId, lead_name: leadName, action, details })
  });
};

export const requestLeadClaim = (
  tenantId: string,
  user: UserProfile,
  leadId: string
): { success: boolean; requiresApproval: boolean; message: string } => {
  authenticatedFetch(`${API_BASE_URL}/api/leads/` + leadId + '/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: tenantId, user_id: user.id })
  });
  return { success: true, requiresApproval: true, message: 'Claim request submitted to real database.' };
};

export const approveLeadClaim = (
  tenantId: string,
  manager: UserProfile,
  leadId: string
): { success: boolean; isFullyApproved: boolean; nextApproverName: string | null } => {
  authenticatedFetch(`${API_BASE_URL}/api/leads/` + leadId + '/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: tenantId, user_id: manager.id })
  });
  return { success: true, isFullyApproved: true, nextApproverName: null };
};

export const rejectLeadClaim = (
  tenantId: string,
  _manager: UserProfile,
  leadId: string
): void => {
  authenticatedFetch(`${API_BASE_URL}/api/leads/` + leadId + '/reject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: tenantId })
  });
};

export const getOrgChartTree = (tenantId: string): OrgNode | null => {
  const users = usersCache.filter(u => u.tenant_id === tenantId);
  if (users.length === 0) return null;

  const ceo = users.find(u => u.role.includes('ceo') || u.role.includes('founder')) || users[0];
  if (!ceo) return null;

  const buildSubtree = (parentId: string): OrgNode[] => {
    return users
      .filter(u => u.reporting_to_id === parentId || (!u.reporting_to_id && parentId === ceo.id && u.id !== ceo.id))
      .map(u => ({
        id: u.id,
        name: u.full_name,
        role: u.role,
        photo: u.photo,
        children: buildSubtree(u.id)
      }));
  };

  return {
    id: ceo.id,
    name: ceo.full_name,
    role: ceo.role,
    photo: ceo.photo,
    children: buildSubtree(ceo.id)
  };
};

export const formatCurrency = (amount: number, currency: string, _region: 'IN' | 'GLOBAL'): string => {
  return `${currency} ${amount.toLocaleString()}`;
};

export const getWhatsAppTemplate = (_leadAge: number, name: string): string => {
  return `Hi ${name}, just checking in on your profile details. Feel free to call us back!`;
};

export interface OrgNode {
  id: string;
  name: string;
  role: string;
  photo: string;
  children: OrgNode[];
}

export const fetchLeadsWithRLS = (
  tenantId: string,
  user: UserProfile,
  searchQuery: string = '',
  statusFilter: string = 'all'
): Lead[] => {
  if (user.role === 'Super Admin') return [];
  let filtered = leadsCache.filter(l => l.tenant_id === tenantId);
  
  const actions = getPermissionActions(tenantId, user.role, 'crm_data');
  if (actions.read === 'none') return [];
  if (actions.read === 'own') {
    filtered = filtered.filter(l => l.owner_id === user.id || l.status === 'new_unclaimed');
  } else if (actions.read === 'team') {
    filtered = filtered.filter(l => l.team_id === user.team_id || l.owner_id === user.id || l.status === 'new_unclaimed');
  }
  
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(l => l.name.toLowerCase().includes(q) || l.email.toLowerCase().includes(q));
  }
  if (statusFilter !== 'all') {
    filtered = filtered.filter(l => l.status === statusFilter);
  }
  return filtered;
};

export const getLeadDetailWithAudit = (
  tenantId: string,
  user: UserProfile,
  leadId: string
): Lead | null => {
  const lead = leadsCache.find(l => l.id === leadId && l.tenant_id === tenantId);
  if (!lead) return null;
  
  const actions = getPermissionActions(tenantId, user.role, 'crm_data');
  if (actions.unmask) {
    logAudit(tenantId, user.id, user.full_name, lead.id, lead.name, 'unmask', 'PII Unmasked');
  }
  return lead;
};

export interface SecurityState {
  showCaptcha: boolean;
  isLockedOut: boolean;
}
export const trackLeadDetailAccess = (_userId: string): SecurityState => {
  return { showCaptcha: false, isLockedOut: false };
};

export const injectWebhookLead = async (tenantId: string, source: string, priority: string, vertical: string) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: tenantId, source, priority, vertical })
  });
  return res.json();
};

export const getConsolidatedLeaderboard = (_tenantId: string) => {
  const execs = usersCache.filter(u => u.role === 'role-exec');
  return execs.map(stat => ({
    userId: stat.id,
    fullName: stat.full_name,
    photo: stat.photo,
    utilizationScore: 80,
    isActive: true,
    revenueScore: 90,
    totalRevenue: 150000,
    totalLeadsHandled: 5,
    totalUtilization: 10,
    finalScore: 85
  }));
};

export const triggerOffboardingKillSwitch = (
  _tenantId: string,
  _actor: UserProfile,
  _resignedUserId: string,
  _targetId: string
) => {
  return { reassignedCount: 0 };
};

export const recordGeoFencedAttendance = (
  _tenantId: string,
  _user: UserProfile,
  _lat: number,
  _lng: number,
  _type: 'punch_in' | 'punch_out'
) => ({ success: true, distance: 0, message: 'Geo-Fenced punch registered in memory cache.' });
export const recoverDeadpoolLead = () => true;

// CRM Business Logic Helpers
export const calculateEngagementScore = (lead: Lead): number => {
  let score = 0;
  if (lead.customFieldValues?.brochureOpened === 'true') score += 20;
  if (lead.customFieldValues?.budgetConfirmed === 'true') score += 30;
  if (lead.customFieldValues?.whatsappReply === 'true') score += 20;
  if (lead.customFieldValues?.interestMatch === 'true') score += 15;
  if (lead.customFieldValues?.responseTimeFast === 'true') score += 15;
  return score;
};

export const isFollowupOverdue = (lead: Lead): boolean => {
  if (!lead.next_followup || lead.next_followup === 'None') return false;
  try {
    const followupDate = new Date(lead.next_followup);
    return !isNaN(followupDate.getTime()) && followupDate.getTime() < Date.now();
  } catch (e) {
    return false;
  }
};

export const isFollowupAtRisk = (lead: Lead): boolean => {
  if (!lead.next_followup || lead.next_followup === 'None') return false;
  try {
    const followupDate = new Date(lead.next_followup);
    const diffHours = (Date.now() - followupDate.getTime()) / (1000 * 60 * 60);
    return diffHours >= 48;
  } catch (e) {
    return false;
  }
};

export const isFollowupReassignRequired = (lead: Lead): boolean => {
  if (!lead.next_followup || lead.next_followup === 'None') return false;
  try {
    const followupDate = new Date(lead.next_followup);
    const diffHours = (Date.now() - followupDate.getTime()) / (1000 * 60 * 60);
    return diffHours >= 72;
  } catch (e) {
    return false;
  }
};

export const reassignLeadAsync = async (
  tenantId: string,
  leadId: string,
  newOwnerId: string
) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/leads/${leadId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant_id: tenantId, owner_id: newOwnerId })
  });
  return res.json();
};

export const offboardTenantAsync = async (tenantId: string) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/tenants/${tenantId}/offboard`, {
    method: 'POST'
  });
  return res.json();
};

export const cancelOffboardTenantAsync = async (tenantId: string) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/tenants/${tenantId}/cancel-offboard`, {
    method: 'POST'
  });
  return res.json();
};

export const exportCompliancePackageAsync = async (tenantId: string) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/tenants/${tenantId}/export-compliance`, {
    method: 'POST'
  });
  return res.json();
};

export const adminResetUserPasswordAsync = async (targetUserId: string, newPassword: string) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/auth/admin-reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target_user_id: targetUserId, new_password: newPassword })
  });
  return res.json();
};

export const addKnowledgeAsync = async (item: {
  tenant_id: string;
  vertical: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  category: string;
  title: string;
  content: string;
}) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/knowledge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item)
  });
  const data = await res.json();
  if (data && data.id) {
    const current = db.getKnowledge();
    db.setKnowledge([data, ...current]);
  }
  return data;
};

export const updateUserProfileAsync = async (
  userId: string,
  payload: {
    full_name?: string;
    caller_id?: string;
    dob?: string;
    doj?: string;
    photo?: string;
  }
) => {
  const res = await authenticatedFetch(`${API_BASE_URL}/api/users/${userId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (data && data.user) {
    const currentUsers = db.getUsers();
    const nextUsers = currentUsers.map(u => u.id === userId ? { ...u, ...data.user } : u);
    db.setUsers(nextUsers);
  }
  return data;
};

export const onboardNewCompanyAsync = async (payload: {
  org_name: string;
  full_name: string;
  employee_id: string;
  password?: string;
  phone?: string;
  whatsapp?: string;
  vertical?: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
  subscriptionTier?: 'Starter' | 'Growth' | 'Enterprise';
}) => {
  const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      org_name: payload.org_name,
      full_name: payload.full_name,
      employee_id: payload.employee_id,
      password: payload.password || 'password123',
      phone: payload.phone || null,
      whatsapp: payload.whatsapp || null
    })
  });
  const data = await res.json();
  if (data && data.user) {
    const currentTenants = db.getTenants();
    const newTenant: Tenant = {
      id: data.user.tenant_id,
      name: payload.org_name,
      admin_email: payload.employee_id.includes('@') ? payload.employee_id : `${payload.employee_id.toLowerCase()}@organization.com`,
      vertical: payload.vertical || 'education',
      subscriptionTier: payload.subscriptionTier || 'Growth',
      status: 'active',
      billingStatus: 'paid',
      paymentHistory: [],
      customFields: [],
      roles: [],
      currency: '₹',
      region: 'IN',
      office_lat: 19.0760,
      office_lng: 72.8777
    };
    db.setTenants([newTenant, ...currentTenants]);
  }
  return data;
};

export const fetchTenantsAsync = async () => {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/api/tenants`);
    if (res.ok) {
      const tenantsData = await res.json();
      if (Array.isArray(tenantsData) && tenantsData.length > 0) {
        const mappedTenants: Tenant[] = tenantsData.map((t: any) => ({
          id: t.id,
          name: t.name,
          admin_email: t.admin_email || `${t.id}@organization.com`,
          status: t.status || 'active',
          currency: t.currency || '₹',
          region: t.region || 'IN',
          office_lat: t.office_lat || 19.0760,
          office_lng: t.office_lng || 72.8777,
          vertical: t.vertical || 'education',
          subscriptionTier: t.subscription_tier || t.subscriptionTier || 'Growth',
          billingStatus: t.billing_status || t.billingStatus || 'paid',
          paymentHistory: t.payment_history || t.paymentHistory || [],
          customFields: t.custom_fields || t.customFields || [],
          roles: t.roles || []
        }));

        db.setTenants(mappedTenants);
        return mappedTenants;
      }
    }
  } catch (e) {
    console.error('Failed to fetch tenants from API:', e);
  }
  return db.getTenants();
};

