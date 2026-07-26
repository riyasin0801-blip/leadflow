"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const pg_1 = require("pg");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const seedPool = new pg_1.Pool({
    connectionString: 'postgresql://localhost:5432/leadflow_db'
});
const seedData = async () => {
    const client = await seedPool.connect();
    try {
        await client.query('BEGIN');
        // 1. Seed Tenants
        const tenantSeeds = [
            {
                id: 'tenant-1',
                name: 'Apex Global Solutions',
                admin_email: 'admin@apexglobal.com',
                status: 'active',
                currency: '₹',
                region: 'IN',
                office_lat: 12.9716,
                office_lng: 77.5946,
                vertical: 'education',
                subscription_tier: 'Enterprise',
                billing_status: 'paid',
                payment_history: JSON.stringify([
                    { date: '2026-06-01', amount: 45000, invoiceUrl: '#' },
                    { date: '2026-07-01', amount: 45000, invoiceUrl: '#' }
                ]),
                custom_fields: JSON.stringify([
                    { id: 'course', name: 'course', label: 'Course Interested In', type: 'text' },
                    { id: 'qualification', name: 'qualification', label: 'Current Qualification', type: 'select', options: ['High School', 'Graduate', 'Post Graduate'] }
                ])
            },
            {
                id: 'tenant-2',
                name: 'Horizon Care USA',
                admin_email: 'admin@horizon.com',
                status: 'active',
                currency: '$',
                region: 'GLOBAL',
                office_lat: 40.7128,
                office_lng: -74.0060,
                vertical: 'healthcare',
                subscription_tier: 'Growth',
                billing_status: 'trial',
                payment_history: JSON.stringify([]),
                custom_fields: JSON.stringify([
                    { id: 'treatment', name: 'treatment', label: 'Recommended Treatment', type: 'text' },
                    { id: 'ward', name: 'ward', label: 'Ward Assigned', type: 'select', options: ['General Ward', 'Pediatric ICU', 'Private Room'] }
                ])
            }
        ];
        for (const t of tenantSeeds) {
            await client.query(`INSERT INTO tenants (id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscription_tier, billing_status, payment_history, custom_fields)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO NOTHING`, [t.id, t.name, t.admin_email, t.status, t.currency, t.region, t.office_lat, t.office_lng, t.vertical, t.subscription_tier, t.billing_status, t.payment_history, t.custom_fields]);
        }
        // 2. Seed Tenant Roles for Tenant 1 (Apex)
        const roleSeeds = [
            { id: 'role-ceo', tenant_id: 'tenant-1', name: 'Chancellor / CEO', tier: 1, reporting_to_role_id: null },
            { id: 'role-dir', tenant_id: 'tenant-1', name: 'Vice Chancellor', tier: 2, reporting_to_role_id: 'role-ceo' },
            { id: 'role-bhead', tenant_id: 'tenant-1', name: 'Dean of Admissions', tier: 3, reporting_to_role_id: 'role-dir' },
            { id: 'role-admin', tenant_id: 'tenant-1', name: 'Systems Registrar', tier: 4, reporting_to_role_id: null },
            { id: 'role-hr', tenant_id: 'tenant-1', name: 'HR Specialist', tier: 5, reporting_to_role_id: null },
            { id: 'role-mgr', tenant_id: 'tenant-1', name: 'Course Admissions Lead', tier: 6, reporting_to_role_id: 'role-bhead' },
            { id: 'role-tlead', tenant_id: 'tenant-1', name: 'Counselor Supervisor', tier: 7, reporting_to_role_id: 'role-mgr' },
            { id: 'role-exec', tenant_id: 'tenant-1', name: 'Admissions Counselor', tier: 8, reporting_to_role_id: 'role-tlead' },
            { id: 'role-founder', tenant_id: 'tenant-1', name: 'Founder (Bypass)', tier: 0, reporting_to_role_id: null }
        ];
        // Seed roles for Tenant 2 (Horizon)
        const roleSeeds2 = [
            { id: 't2-role-ceo', tenant_id: 'tenant-2', name: 'Chief Medical Officer', tier: 1, reporting_to_role_id: null },
            { id: 't2-role-dir', tenant_id: 'tenant-2', name: 'Medical Director', tier: 2, reporting_to_role_id: 't2-role-ceo' },
            { id: 't2-role-bhead', tenant_id: 'tenant-2', name: 'Chief of Case Operations', tier: 3, reporting_to_role_id: 't2-role-dir' },
            { id: 't2-role-admin', tenant_id: 'tenant-2', name: 'Clinic Coordinator', tier: 4, reporting_to_role_id: null },
            { id: 't2-role-hr', tenant_id: 'tenant-2', name: 'Staff Scheduler', tier: 5, reporting_to_role_id: null },
            { id: 't2-role-mgr', tenant_id: 'tenant-2', name: 'Case Supervisor', tier: 6, reporting_to_role_id: 't2-role-bhead' },
            { id: 't2-role-tlead', tenant_id: 'tenant-2', name: 'Duty Lead Nurse', tier: 7, reporting_to_role_id: 't2-role-mgr' },
            { id: 't2-role-exec', tenant_id: 'tenant-2', name: 'Nurse Consultant', tier: 8, reporting_to_role_id: 't2-role-tlead' },
            { id: 't2-role-founder', tenant_id: 'tenant-2', name: 'Founder (Bypass)', tier: 0, reporting_to_role_id: null }
        ];
        const allRoles = [...roleSeeds, ...roleSeeds2];
        for (const r of allRoles) {
            await client.query(`INSERT INTO tenant_roles (id, tenant_id, name, tier, reporting_to_role_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`, [r.id, r.tenant_id, r.name, r.tier, r.reporting_to_role_id]);
        }
        // 3. Seed Users
        const userSeeds = [
            // Super Admin platform owner
            {
                id: 'user-superadmin',
                tenant_id: 'platform-yugantar', // note: need a platform tenant first
                full_name: 'Yugantar Ventures Platform Owner',
                employee_id: 'EMP-SUPER-01',
                role: 'Super Admin',
                reporting_to_id: null,
                team_id: null,
                photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1980-01-01',
                doj: '2020-01-01',
                anniversary: '2020-01-01',
                caller_id: '+180055599',
                leave_balance_paid: 30,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            // Tenant 1 Users
            {
                id: 'user-ceo',
                tenant_id: 'tenant-1',
                full_name: 'Anand Mahindra (CEO)',
                employee_id: 'EMP-001',
                role: 'role-ceo',
                reporting_to_id: null,
                team_id: null,
                photo: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1970-05-15',
                doj: '2020-01-01',
                anniversary: '2005-11-20',
                caller_id: '+919999900001',
                leave_balance_paid: 15,
                leave_balance_unpaid: 5,
                leave_balance_exhausted: 2,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-bhead',
                tenant_id: 'tenant-1',
                full_name: 'Rajesh Kumar (Dean of Admissions)',
                employee_id: 'EMP-002',
                role: 'role-bhead',
                reporting_to_id: 'user-ceo',
                team_id: null,
                photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1978-08-22',
                doj: '2021-04-10',
                anniversary: '2008-05-14',
                caller_id: '+919999900002',
                leave_balance_paid: 20,
                leave_balance_unpaid: 10,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-manager-1',
                tenant_id: 'tenant-1',
                full_name: 'Priyanka Sharma (Admissions Manager)',
                employee_id: 'EMP-005',
                role: 'role-mgr',
                reporting_to_id: 'user-bhead',
                team_id: 'team-1',
                photo: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1990-09-30',
                doj: '2023-01-20',
                anniversary: '2018-12-25',
                caller_id: '+919999900005',
                leave_balance_paid: 14,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 4,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-teamlead-1',
                tenant_id: 'tenant-1',
                full_name: 'Vikram Mehta (Counselor Supervisor)',
                employee_id: 'EMP-004',
                role: 'role-tlead',
                reporting_to_id: 'user-manager-1',
                team_id: 'team-1',
                photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1985-06-18',
                doj: '2022-08-15',
                anniversary: '2015-02-18',
                caller_id: '+919999900004',
                leave_balance_paid: 18,
                leave_balance_unpaid: 2,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-exec-1',
                tenant_id: 'tenant-1',
                full_name: 'Rohan Gupta (Admissions Counselor)',
                employee_id: 'EMP-006',
                role: 'role-exec',
                reporting_to_id: 'user-teamlead-1',
                team_id: 'team-1',
                photo: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1995-11-04',
                doj: '2023-06-01',
                anniversary: '2023-06-01',
                caller_id: '+919999900006',
                leave_balance_paid: 10,
                leave_balance_unpaid: 1,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-exec-2',
                tenant_id: 'tenant-1',
                full_name: 'Karan Malhotra (Admissions Counselor)',
                employee_id: 'EMP-007',
                role: 'role-exec',
                reporting_to_id: 'user-teamlead-1',
                team_id: 'team-1',
                photo: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1998-03-24',
                doj: '2024-02-15',
                anniversary: '2024-02-15',
                caller_id: '+919999900007',
                leave_balance_paid: 8,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-exec-ojt',
                tenant_id: 'tenant-1',
                full_name: 'Sneha Patel (OJT Intern)',
                employee_id: 'EMP-008',
                role: 'role-exec',
                reporting_to_id: 'user-teamlead-1',
                team_id: 'team-1',
                photo: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '2001-07-12',
                doj: '2024-05-01',
                anniversary: '2024-05-01',
                caller_id: '+919999900008',
                leave_balance_paid: 5,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: true
            },
            {
                id: 'user-admin',
                tenant_id: 'tenant-1',
                full_name: 'HR & Systems Admin',
                employee_id: 'EMP-A01',
                role: 'role-admin',
                reporting_to_id: null,
                team_id: null,
                photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1984-02-14',
                doj: '2021-01-10',
                anniversary: '2021-01-10',
                caller_id: '+919999900010',
                leave_balance_paid: 15,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-hr',
                tenant_id: 'tenant-1',
                full_name: 'HR Specialist',
                employee_id: 'EMP-H01',
                role: 'role-hr',
                reporting_to_id: null,
                team_id: null,
                photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1988-04-20',
                doj: '2022-01-15',
                anniversary: '2022-01-15',
                caller_id: '+919999900011',
                leave_balance_paid: 12,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            },
            {
                id: 'user-founder',
                tenant_id: 'tenant-1',
                full_name: 'Workspace Founder (Bypass)',
                employee_id: 'EMP-F00',
                role: 'role-founder',
                reporting_to_id: null,
                team_id: null,
                photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80',
                dob: '1992-06-12',
                doj: '2020-01-01',
                anniversary: '2020-01-01',
                caller_id: '+919999900000',
                leave_balance_paid: 30,
                leave_balance_unpaid: 0,
                leave_balance_exhausted: 0,
                status: 'active',
                is_ojt: false
            }
        ];
        // Create the global platform owner tenant placeholder first to satisfy FK constraint
        await client.query(`INSERT INTO tenants (id, name, admin_email, status, office_lat, office_lng, vertical)
       VALUES ('platform-yugantar', 'Yugantar Ventures Platform Context', 'platform@yugantar.com', 'active', 0, 0, 'it')
       ON CONFLICT (id) DO NOTHING`);
        // 4. Seed Teams
        const teamSeeds = [
            {
                id: 'team-1',
                tenant_id: 'tenant-1',
                name: 'North Zone Admissions',
                shuffle_days: 16,
                leader_id: null, // set to null first to avoid circular FK issue during creation
                is_active: true
            }
        ];
        for (const t of teamSeeds) {
            await client.query(`INSERT INTO teams (id, tenant_id, name, shuffle_days, leader_id, is_active)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`, [t.id, t.tenant_id, t.name, t.shuffle_days, t.leader_id, t.is_active]);
        }
        const defaultPasswordHash = bcryptjs_1.default.hashSync('password123', 12);
        // Now seed Users (they reference teams)
        for (const u of userSeeds) {
            await client.query(`INSERT INTO users (id, tenant_id, full_name, employee_id, role, reporting_to_id, team_id, photo, dob, doj, anniversary, caller_id, leave_balance_paid, leave_balance_unpaid, leave_balance_exhausted, status, is_ojt, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         ON CONFLICT (id) DO NOTHING`, [u.id, u.tenant_id, u.full_name, u.employee_id, u.role, u.reporting_to_id, u.team_id, u.photo, u.dob, u.doj, u.anniversary, u.caller_id, u.leave_balance_paid, u.leave_balance_unpaid, u.leave_balance_exhausted, u.status, u.is_ojt, defaultPasswordHash]);
        }
        // Now update team leader FK reference
        await client.query(`UPDATE teams SET leader_id = 'user-teamlead-1' WHERE id = 'team-1'`);
        // 5. Seed Leads
        const leadSeeds = [
            {
                id: 'lead-1',
                tenant_id: 'tenant-1',
                name: 'Aarav Singhania',
                email: 'aarav.singhania@yahoo.com',
                phone: '+919876543210',
                status: 'claimed_p1',
                priority: 'high',
                owner_id: 'user-exec-1',
                owner_name: 'Rohan Gupta (Admissions Counselor)',
                team_id: 'team-1',
                vertical: 'education',
                created_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
                claimed_at: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000),
                last_activity_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                days_old: 10,
                comments: JSON.stringify(['Interested in Full Stack Web Development program.', 'Requested weekend batch.']),
                last_comment: 'Requested weekend batch.',
                last_followup: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                next_followup: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                revenue: 0,
                utilization_count: 5,
                claimed_by_history: JSON.stringify(['user-exec-1']),
                approval_status: 'approved',
                approval_requested_by: null,
                approval_chain_owner: null,
                source: 'facebook',
                is_blurred: false,
                custom_field_values: JSON.stringify({ course: 'Full Stack Web Development', qualification: 'Graduate' })
            },
            {
                id: 'lead-2',
                tenant_id: 'tenant-1',
                name: 'Ishaan Deshmukh',
                email: 'ishaan.d@gmail.com',
                phone: '+919988776655',
                status: 'claimed_p1',
                priority: 'medium',
                owner_id: 'user-exec-1',
                owner_name: 'Rohan Gupta (Admissions Counselor)',
                team_id: 'team-1',
                vertical: 'education',
                created_at: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
                claimed_at: new Date(Date.now() - 13 * 24 * 60 * 60 * 1000),
                last_activity_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
                days_old: 14,
                comments: JSON.stringify(['Wants standard MBA counseling.', 'Needs dynamic loan options.']),
                last_comment: 'Needs dynamic loan options.',
                last_followup: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                next_followup: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                revenue: 0,
                utilization_count: 3,
                claimed_by_history: JSON.stringify(['user-exec-1']),
                approval_status: 'approved',
                approval_requested_by: null,
                approval_chain_owner: null,
                source: 'justdial',
                is_blurred: false,
                custom_field_values: JSON.stringify({ course: 'Executive MBA', qualification: 'Post Graduate' })
            },
            {
                id: 'lead-3',
                tenant_id: 'tenant-1',
                name: 'Meera Nair',
                email: 'meera.nair@live.com',
                phone: '+917766554433',
                status: 'claimed_p1',
                priority: 'low',
                owner_id: 'user-exec-2',
                owner_name: 'Karan Malhotra (Admissions Counselor)',
                team_id: 'team-1',
                vertical: 'education',
                created_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000),
                claimed_at: new Date(Date.now() - 24 * 24 * 60 * 60 * 1000),
                last_activity_at: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
                days_old: 25,
                comments: JSON.stringify(['Sent brochure, no response to calls.', 'Wants to postpone course startup.']),
                last_comment: 'Wants to postpone course startup.',
                last_followup: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                next_followup: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                revenue: 0,
                utilization_count: 2,
                claimed_by_history: JSON.stringify(['user-exec-2']),
                approval_status: 'approved',
                approval_requested_by: null,
                approval_chain_owner: null,
                source: 'website',
                is_blurred: false,
                custom_field_values: JSON.stringify({ course: 'Data Science Bootcamp', qualification: 'Graduate' })
            },
            {
                id: 'lead-won-1',
                tenant_id: 'tenant-1',
                name: 'Vijay Mallya',
                email: 'vijay.m@kingfisher.com',
                phone: '+919999988888',
                status: 'closed_won',
                priority: 'high',
                owner_id: 'user-exec-1',
                owner_name: 'Rohan Gupta (Admissions Counselor)',
                team_id: 'team-1',
                vertical: 'education',
                created_at: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
                claimed_at: new Date(Date.now() - 19 * 24 * 60 * 60 * 1000),
                last_activity_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                days_old: 20,
                comments: JSON.stringify(['Closed registration, received INR 1,50,000.']),
                last_comment: 'Closed registration, received INR 1,50,000.',
                last_followup: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toLocaleDateString(),
                next_followup: 'None',
                revenue: 150000,
                utilization_count: 8,
                claimed_by_history: JSON.stringify(['user-exec-1']),
                approval_status: 'approved',
                approval_requested_by: null,
                approval_chain_owner: null,
                source: 'website',
                is_blurred: false,
                custom_field_values: JSON.stringify({ course: 'Executive MBA', qualification: 'Post Graduate' })
            }
        ];
        for (const l of leadSeeds) {
            await client.query(`INSERT INTO leads (id, tenant_id, name, email, phone, status, priority, owner_id, owner_name, team_id, vertical, created_at, claimed_at, last_activity_at, days_old, comments, last_comment, last_followup, next_followup, revenue, utilization_count, claimed_by_history, approval_status, approval_requested_by, approval_chain_owner, source, is_blurred, custom_field_values)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28)
         ON CONFLICT (id) DO NOTHING`, [l.id, l.tenant_id, l.name, l.email, l.phone, l.status, l.priority, l.owner_id, l.owner_name, l.team_id, l.vertical, l.created_at, l.claimed_at, l.last_activity_at, l.days_old, l.comments, l.last_comment, l.last_followup, l.next_followup, l.revenue, l.utilization_count, l.claimed_by_history, l.approval_status, l.approval_requested_by, l.approval_chain_owner, l.source, l.is_blurred, l.custom_field_values]);
        }
        // 6. Seed Knowledge Base
        const knowledgeSeeds = [
            { id: 'k-edu-1', tenant_id: 'tenant-1', vertical: 'education', category: 'Admissions', title: 'Executive MBA Criteria', content: 'Requires minimum 3 years of professional work experience, a graduation rate above 50%, and clearing the executive aptitude diagnostic.' },
            { id: 'k-edu-2', tenant_id: 'tenant-1', vertical: 'education', category: 'Pricing', title: 'Scholarship Discretion Guideline', content: 'Scholarships up to 15% can be approved directly by Team Leads. 15-30% requires Sales Director approval. >30% goes to Business Head.' },
            { id: 'k-health-1', tenant_id: 'tenant-2', vertical: 'healthcare', category: 'Treatments', title: 'Cardio Rehab Plan Ingestion', content: 'Initial consult within 24 hours of discharge. Patient must complete the Cardiac Stress Evaluation profile before scheduling rehabilitation cycles.' },
            { id: 'k-health-2', tenant_id: 'tenant-2', vertical: 'healthcare', category: 'Billing', title: 'Co-pay Insurance Protocols', content: 'Verify pre-auth code with regional TPA. Under-insured patients qualify for the HealthCare Credit Assistance program if family income is under 8L/annum.' }
        ];
        for (const k of knowledgeSeeds) {
            await client.query(`INSERT INTO knowledge_base (id, tenant_id, vertical, category, title, content)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`, [k.id, k.tenant_id, k.vertical, k.category, k.title, k.content]);
        }
        await client.query('COMMIT');
        console.log('Database seeded successfully with all dynamic model records!');
    }
    catch (error) {
        await client.query('ROLLBACK');
        console.error('Error seeding database:', error);
        throw error;
    }
    finally {
        client.release();
    }
};
seedData()
    .then(() => seedPool.end())
    .catch(() => seedPool.end());
