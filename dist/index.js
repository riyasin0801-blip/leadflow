"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const pg_1 = require("pg");
const db_1 = require("./db");
const totp_1 = require("./utils/totp");
const crypto_1 = require("./utils/crypto");
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use((0, cookie_parser_1.default)());
const authPool = new pg_1.Pool({
    connectionString: 'postgresql://leadflow_auth:auth_password_99@localhost:5432/leadflow_db'
});
// PORT
const PORT = process.env.PORT || 5001;
app.get('/', (req, res) => {
    res.send('LeadFlow CRM API Server is active. Please visit http://localhost:5173 for the User Interface.');
});
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'super-access-secret-123';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'super-refresh-secret-123';
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token)
        return res.status(401).json({ error: 'Access token required' });
    jsonwebtoken_1.default.verify(token, JWT_ACCESS_SECRET, (err, user) => {
        if (err)
            return res.status(403).json({ error: 'Access token expired or invalid' });
        req.user = user;
        next();
    });
};
const requireRoleTier = (minTier) => {
    return async (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        const { tenantId, role } = req.user;
        try {
            const roleRes = await authPool.query('SELECT tier FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [role, tenantId]);
            if (roleRes.rows.length === 0) {
                const isDev = process.env.NODE_ENV === 'development';
                return res.status(403).json({ error: isDev ? 'Role tier not defined' : 'Access denied' });
            }
            const userTier = roleRes.rows[0].tier;
            if (userTier <= minTier) {
                next();
            }
            else {
                const isDev = process.env.NODE_ENV === 'development';
                res.status(403).json({ error: isDev ? `Forbidden: requires role tier ${minTier} or higher (user is tier ${userTier})` : 'Access denied' });
            }
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    };
};
const requireSuperAdmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.user.role === 'Super Admin') {
        next();
    }
    else {
        res.status(403).json({ error: 'Access denied' });
    }
};
const requireCRMLeadAccess = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    const { role } = req.user;
    if (role === 'Super Admin' || role === 'role-admin' || role === 'role-hr') {
        const isDev = process.env.NODE_ENV === 'development';
        return res.status(403).json({ error: isDev ? 'Access denied: Role is blind to CRM/lead data' : 'Access denied' });
    }
    next();
};
// 1. POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
    const { employee_id, password, totp_token } = req.body;
    try {
        const userRes = await authPool.query('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE employee_id = $1 AND is_deleted = false', [employee_id]);
        if (userRes.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid employee ID or password' });
        }
        const user = userRes.rows[0];
        // Check account lockout
        if (user.lockout_until && new Date(user.lockout_until) > new Date()) {
            return res.status(423).json({ error: `Account locked out. Try again after ${new Date(user.lockout_until).toLocaleTimeString()}` });
        }
        // Verify Password
        const passwordMatch = bcryptjs_1.default.compareSync(password, user.password_hash);
        if (!passwordMatch) {
            // Increment failed login count
            const nextFailedCount = user.failed_login_attempts + 1;
            if (nextFailedCount >= 5) {
                const lockoutTime = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
                await authPool.query('UPDATE users SET failed_login_attempts = $1, lockout_until = $2 WHERE id = $3', [nextFailedCount, lockoutTime, user.id]);
                return res.status(423).json({ error: 'Too many failed attempts. Account locked out for 15 minutes.' });
            }
            else {
                await authPool.query('UPDATE users SET failed_login_attempts = $1 WHERE id = $2', [nextFailedCount, user.id]);
                return res.status(401).json({ error: `Invalid password. Attempt ${nextFailedCount} of 5.` });
            }
        }
        // Reset failed attempts on successful password check
        await authPool.query('UPDATE users SET failed_login_attempts = 0, lockout_until = NULL WHERE id = $1', [user.id]);
        // Verify MFA if enabled
        if (user.mfa_enabled) {
            if (!totp_token) {
                return res.json({ mfa_required: true, user_id: user.id });
            }
            const mfaValid = (0, totp_1.verifyTOTP)(user.mfa_secret, totp_token);
            if (!mfaValid) {
                return res.status(401).json({ error: 'Invalid MFA verification token' });
            }
        }
        // Generate JWTs
        const accessToken = jsonwebtoken_1.default.sign({ userId: user.id, tenantId: user.tenant_id, role: user.role }, JWT_ACCESS_SECRET, { expiresIn: '15m' });
        const refreshToken = jsonwebtoken_1.default.sign({ userId: user.id, tenantId: user.tenant_id }, JWT_REFRESH_SECRET, { expiresIn: '7d' });
        // Set HTTP-only Cookie
        res.cookie('refreshToken', refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });
        res.json({ accessToken, user: { id: user.id, tenant_id: user.tenant_id, full_name: user.full_name, role: user.role } });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 2. POST /api/auth/mfa/setup
app.post('/api/auth/mfa/setup', authenticateToken, async (req, res) => {
    const { user_id } = req.body;
    if (req.user.userId !== user_id) {
        return res.status(403).json({ error: 'Cannot setup MFA for another user.' });
    }
    try {
        const userRes = await authPool.query('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE id = $1', [user_id]);
        if (userRes.rows.length === 0)
            return res.status(404).json({ error: 'User not found' });
        const user = userRes.rows[0];
        const secret = (0, totp_1.generateTOTPSecret)();
        const otpauthUrl = `otpauth://totp/LeadFlow:${user.employee_id}?secret=${secret}&issuer=LeadFlow`;
        // Save temporary secret to user record
        await authPool.query('UPDATE users SET mfa_secret = $1 WHERE id = $2', [secret, user_id]);
        res.json({ secret, qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(otpauthUrl)}` });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 3. POST /api/auth/mfa/verify
app.post('/api/auth/mfa/verify', authenticateToken, async (req, res) => {
    const { user_id, token } = req.body;
    if (req.user.userId !== user_id) {
        return res.status(403).json({ error: 'Cannot verify MFA for another user.' });
    }
    try {
        const userRes = await authPool.query('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE id = $1', [user_id]);
        if (userRes.rows.length === 0)
            return res.status(404).json({ error: 'User not found' });
        const user = userRes.rows[0];
        if (!user.mfa_secret)
            return res.status(400).json({ error: 'MFA setup not initialized' });
        const isValid = (0, totp_1.verifyTOTP)(user.mfa_secret, token);
        if (!isValid) {
            return res.status(401).json({ error: 'Verification failed. Code is incorrect or expired.' });
        }
        // Enable MFA
        await authPool.query('UPDATE users SET mfa_enabled = true WHERE id = $1', [user_id]);
        res.json({ success: true, message: 'MFA successfully enabled!' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 4. POST /api/auth/refresh
app.post('/api/auth/refresh', async (req, res) => {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken)
        return res.status(401).json({ error: 'Refresh token not found' });
    try {
        const decoded = jsonwebtoken_1.default.verify(refreshToken, JWT_REFRESH_SECRET);
        const userRes = await authPool.query('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE id = $1 AND is_deleted = false', [decoded.userId]);
        if (userRes.rows.length === 0)
            return res.status(401).json({ error: 'User session invalid' });
        const user = userRes.rows[0];
        const accessToken = jsonwebtoken_1.default.sign({ userId: user.id, tenantId: user.tenant_id, role: user.role }, JWT_ACCESS_SECRET, { expiresIn: '15m' });
        res.json({ accessToken });
    }
    catch (error) {
        res.status(401).json({ error: 'Refresh token invalid' });
    }
});
// 5. POST /api/auth/logout
app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('refreshToken');
    res.json({ success: true });
});
// 1. GET /api/tenants (Super Admin console view)
app.get('/api/tenants', authenticateToken, requireSuperAdmin, async (req, res) => {
    try {
        const result = await db_1.pool.query('SELECT * FROM tenants ORDER BY name ASC');
        res.json(result.rows);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 2. POST /api/tenants (Onboarding Workspace registration)
app.post('/api/tenants', authenticateToken, requireSuperAdmin, async (req, res) => {
    const { id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscriptionTier, billingStatus, roles } = req.body;
    const client = await db_1.pool.connect();
    try {
        await client.query('BEGIN');
        // Insert Tenant
        await client.query(`INSERT INTO tenants (id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscription_tier, billing_status, payment_history, custom_fields)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, '[]'::jsonb, '[]'::jsonb)`, [id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscriptionTier, billingStatus]);
        // Insert Roles
        for (const r of roles) {
            await client.query(`INSERT INTO tenant_roles (id, tenant_id, name, tier, reporting_to_role_id)
         VALUES ($1, $2, $3, $4, $5)`, [r.id, id, r.name, r.tier, r.reportingToRoleId]);
        }
        // Seed default Admin User for this tenant
        const adminUserId = `user-admin-${Date.now()}`;
        await client.query(`INSERT INTO users (id, tenant_id, full_name, employee_id, role, reporting_to_id, team_id, dob, doj, anniversary, caller_id, status)
       VALUES ($1, $2, $3, $4, 'role-admin', null, null, '1985-01-01', NOW(), NOW(), '+15550001', 'active')`, [adminUserId, id, `${name} Admin`, 'EMP-ADM-01']);
        // Log audit log
        await client.query(`INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details)
       VALUES ($1, $2, 'system-onboarding', 'Public Self-Registration', 'tenant_created', $3)`, [`audit-${Date.now()}`, id, `Tenant onboarding complete. New blank workspace created for admin ${admin_email}.`]);
        await client.query('COMMIT');
        res.json({ success: true, tenantId: id });
    }
    catch (error) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: error.message });
    }
    finally {
        client.release();
    }
});
// 3. PATCH /api/tenants/:id (Super Admin update plan/status)
app.patch('/api/tenants/:id', authenticateToken, requireSuperAdmin, async (req, res) => {
    const { id } = req.params;
    const { status, subscription_tier } = req.body;
    try {
        if (status !== undefined) {
            await db_1.pool.query('UPDATE tenants SET status = $1 WHERE id = $2', [status, id]);
        }
        if (subscription_tier !== undefined) {
            await db_1.pool.query('UPDATE tenants SET subscription_tier = $1 WHERE id = $2', [subscription_tier, id]);
        }
        const updated = await db_1.pool.query('SELECT * FROM tenants WHERE id = $1', [id]);
        res.json(updated.rows[0]);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 4. GET /api/users
app.get('/api/users', authenticateToken, async (req, res) => {
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    const role = req.user.role;
    try {
        // Get user's role tier
        const tenantRes = await db_1.pool.query('SELECT roles FROM tenants WHERE id = $1', [tenant_id]);
        if (tenantRes.rows.length === 0)
            return res.status(404).json({ error: 'Tenant not found' });
        const roles = tenantRes.rows[0].roles || [];
        const userRoleObj = roles.find((r) => r.id === role);
        const tier = userRoleObj !== undefined ? userRoleObj.tier : 8;
        let result;
        if (tier === 8) {
            // Tier 8: only see themselves
            result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
        }
        else if (tier === 7 || tier === 6) {
            // Tier 7/6: see team members (users in the same team)
            const selfRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT team_id FROM users WHERE id = $1', [user_id]);
            const team_id = selfRes.rows[0]?.team_id;
            if (!team_id) {
                result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
            }
            else {
                result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE tenant_id = $1 AND team_id = $2 AND is_deleted = false ORDER BY full_name ASC', [tenant_id, team_id]);
            }
        }
        else {
            // Tier 5 or higher: can see all tenant users
            result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE tenant_id = $1 AND is_deleted = false ORDER BY full_name ASC', [tenant_id]);
        }
        res.json(result.rows);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 4b. POST /api/users (Onboarding new employee user)
app.post('/api/users', authenticateToken, requireRoleTier(4), async (req, res) => {
    const { id, full_name, employee_id, role, dob, doj, anniversary, caller_id, password } = req.body;
    const tenant_id = req.user.tenantId;
    try {
        const password_hash = bcryptjs_1.default.hashSync(password || 'password123', 12);
        await (0, db_1.queryWithTenant)(tenant_id, `INSERT INTO users (id, tenant_id, full_name, employee_id, role, dob, doj, anniversary, caller_id, status, is_ojt, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', false, $10)`, [
            id || `user-${Date.now()}`,
            tenant_id,
            full_name,
            employee_id,
            role,
            dob || '1990-01-01',
            doj || '2026-01-01',
            anniversary || '2026-01-01',
            caller_id || null,
            password_hash
        ]);
        res.status(201).json({ success: true, message: 'User onboarded successfully!' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Helper: Evaluate permission actions on server
const getPermissionsByTier = (tier) => {
    const matrix = {
        0: { read: 'all', update: 'all', create: true, delete: true, assign: true, unmask: true },
        1: { read: 'all', update: 'all', create: true, delete: true, assign: true, unmask: true },
        2: { read: 'all', update: 'all', create: true, delete: false, assign: true, unmask: true },
        3: { read: 'all', update: 'all', create: true, delete: false, assign: true, unmask: true },
        4: { read: 'all', update: 'all', create: true, delete: true, assign: true, unmask: true },
        5: { read: 'none', update: 'none', create: false, delete: false, assign: false, unmask: false },
        6: { read: 'team', update: 'team', create: true, delete: false, assign: true, unmask: true },
        7: { read: 'team', update: 'team', create: true, delete: false, assign: true, unmask: false },
        8: { read: 'own', update: 'own', create: true, delete: false, assign: false, unmask: false }
    };
    return matrix[tier] || matrix[8];
};
// 5. GET /api/leads (RLS enforced lead fetch)
app.get('/api/leads', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    const { search, status } = req.query;
    try {
        // Get user details
        const userRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
        if (userRes.rows.length === 0) {
            return res.status(404).json({ error: 'User profile not found' });
        }
        const user = userRes.rows[0];
        // Get role details for tenant
        const roleRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [user.role, tenant_id]);
        const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;
        const permissions = getPermissionsByTier(tier);
        if (permissions.read === 'none') {
            return res.json([]);
        }
        let queryStr = `SELECT * FROM leads WHERE tenant_id = $1 AND is_deleted = false`;
        const params = [tenant_id];
        if (permissions.read === 'own') {
            params.push(user_id);
            queryStr += ` AND (owner_id = $${params.length} OR status = 'new_unclaimed')`;
        }
        else if (permissions.read === 'team') {
            params.push(user.team_id, user_id);
            queryStr += ` AND (team_id = $${params.length - 1} OR owner_id = $${params.length} OR status = 'new_unclaimed')`;
        }
        // Filter deadpool unless all scope
        if (permissions.read !== 'all') {
            queryStr += ` AND status != 'deadpool'`;
        }
        // Status filter
        if (status && status !== 'all') {
            params.push(status);
            queryStr += ` AND status = $${params.length}`;
        }
        // Search query filter
        if (search) {
            params.push(`%${search}%`);
            queryStr += ` AND (name ILIKE $${params.length} OR email ILIKE $${params.length} OR owner_name ILIKE $${params.length})`;
        }
        queryStr += ` ORDER BY created_at DESC`;
        const leadsRes = await (0, db_1.queryWithTenant)(tenant_id, queryStr, params);
        const sanitizedRows = leadsRes.rows.map(row => {
            const isOwnerOrHighTier = (row.owner_id === user_id) || permissions.unmask;
            return {
                ...row,
                email: isOwnerOrHighTier ? (0, crypto_1.decryptField)(row.email) : '********',
                phone: isOwnerOrHighTier ? (0, crypto_1.decryptField)(row.phone) : '********',
                is_blurred: !isOwnerOrHighTier
            };
        });
        res.json(sanitizedRows);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/leads (Webhook simulator lead ingestion)
app.post('/api/leads', async (req, res) => {
    const { tenant_id, source, priority, vertical } = req.body;
    try {
        const leadId = `lead-webhook-${Date.now()}`;
        const name = `Inbound Lead #${Math.floor(Math.random() * 900) + 100}`;
        const email = `${name.toLowerCase().replace(/\s/g, '')}@example.com`;
        const phone = '+919999999999';
        const encEmail = (0, crypto_1.encryptField)(email);
        const encPhone = (0, crypto_1.encryptField)(phone);
        await (0, db_1.queryWithTenant)(tenant_id, `INSERT INTO leads (id, tenant_id, name, email, phone, status, priority, vertical, source, is_blurred)
       VALUES ($1, $2, $3, $4, $5, 'new_unclaimed', $6, $7, $8, true)`, [leadId, tenant_id, name, encEmail, encPhone, priority, vertical, source || 'website']);
        const newLeadRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM leads WHERE id = $1', [leadId]);
        const lead = newLeadRes.rows[0];
        res.json({
            ...lead,
            email: (0, crypto_1.decryptField)(lead.email),
            phone: (0, crypto_1.decryptField)(lead.phone)
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/reset (Resets database values - DEV ONLY)
app.post('/api/reset', async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
        return res.status(403).json({ error: 'Database reset is disabled in production.' });
    }
    try {
        await db_1.pool.query('TRUNCATE TABLE attendance_logs, call_logs, audit_logs, leads, teams, users, tenant_roles, tenants CASCADE;');
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PATCH /api/leads/:id (updates lead values in Postgres)
app.patch('/api/leads/:id', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const { id } = req.params;
    const tenant_id = req.user.tenantId;
    const { owner_id, status, next_followup, revenue, comments } = req.body;
    try {
        let owner_name = null;
        let team_id = null;
        if (owner_id) {
            const userRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [owner_id, tenant_id]);
            if (userRes.rows.length > 0) {
                owner_name = userRes.rows[0].full_name;
                team_id = userRes.rows[0].team_id;
            }
        }
        let queryStr = `UPDATE leads SET last_activity_at = NOW()`;
        const params = [];
        let paramIndex = 1;
        if (owner_id !== undefined) {
            queryStr += `, owner_id = $${paramIndex}, owner_name = $${paramIndex + 1}, team_id = $${paramIndex + 2}`;
            params.push(owner_id, owner_name, team_id);
            paramIndex += 3;
        }
        if (status !== undefined) {
            queryStr += `, status = $${paramIndex}`;
            params.push(status);
            paramIndex += 1;
        }
        if (next_followup !== undefined) {
            queryStr += `, next_followup = $${paramIndex}`;
            params.push(next_followup);
            paramIndex += 1;
        }
        if (revenue !== undefined) {
            queryStr += `, revenue = $${paramIndex}`;
            params.push(revenue);
            paramIndex += 1;
        }
        if (comments !== undefined) {
            queryStr += `, comments = $${paramIndex}::jsonb`;
            params.push(JSON.stringify(comments));
            paramIndex += 1;
        }
        params.push(id, tenant_id);
        queryStr += ` WHERE id = $${paramIndex} AND tenant_id = $${paramIndex + 1} AND is_deleted = false`;
        await (0, db_1.queryWithTenant)(tenant_id, queryStr, params);
        if (owner_id) {
            await (0, db_1.queryWithTenant)(tenant_id, `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, lead_id, action, details)
         VALUES ($1, $2, 'system', 'CRM Manager Actions', $3, 'reassign', $4)`, [`audit-${Date.now()}`, tenant_id, id, `Lead reassigned to owner ${owner_name || 'none'}`]);
        }
        const updated = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [id, tenant_id]);
        // Decrypt return values
        if (updated.rows.length > 0) {
            const row = updated.rows[0];
            res.json({
                ...row,
                email: (0, crypto_1.decryptField)(row.email),
                phone: (0, crypto_1.decryptField)(row.phone)
            });
        }
        else {
            res.status(404).json({ error: 'Lead not found or soft-deleted' });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 6. GET /api/leads/:id (unmask PII audit logged fetch)
app.get('/api/leads/:id', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const { id } = req.params;
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    try {
        const userRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
        if (userRes.rows.length === 0)
            return res.status(404).json({ error: 'User not found' });
        const user = userRes.rows[0];
        const leadRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [id, tenant_id]);
        if (leadRes.rows.length === 0)
            return res.status(404).json({ error: 'Lead not found' });
        const lead = leadRes.rows[0];
        const roleRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [user.role, tenant_id]);
        const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;
        const permissions = getPermissionsByTier(tier);
        const isOwnerOrHighTier = (lead.owner_id === user_id) || permissions.unmask;
        const decryptedEmail = isOwnerOrHighTier ? (0, crypto_1.decryptField)(lead.email) : '********';
        const decryptedPhone = isOwnerOrHighTier ? (0, crypto_1.decryptField)(lead.phone) : '********';
        if (permissions.unmask) {
            await (0, db_1.queryWithTenant)(tenant_id, `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, lead_id, lead_name, action, details)
         VALUES ($1, $2, $3, $4, $5, $6, 'unmask', $7)`, [`audit-${Date.now()}`, tenant_id, user_id, user.full_name, lead.id, lead.name, `Unmasked contact PII (Email: ${decryptedEmail}, Phone: ${decryptedPhone})`]);
        }
        res.json({
            ...lead,
            email: decryptedEmail,
            phone: decryptedPhone,
            is_blurred: !isOwnerOrHighTier
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 7. POST /api/leads/:id/claim
app.post('/api/leads/:id/claim', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const { id } = req.params;
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    try {
        const userRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2', [user_id, tenant_id]);
        if (userRes.rows.length === 0)
            return res.status(404).json({ error: 'User not found' });
        const user = userRes.rows[0];
        const leadRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2', [id, tenant_id]);
        if (leadRes.rows.length === 0)
            return res.status(404).json({ error: 'Lead not found' });
        const lead = leadRes.rows[0];
        if (lead.owner_id)
            return res.status(400).json({ error: 'Lead already owned' });
        const roleRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [user.role, tenant_id]);
        const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;
        if (tier === 0 || !user.reporting_to_id) {
            // Auto approve
            await (0, db_1.queryWithTenant)(tenant_id, `UPDATE leads 
         SET owner_id = $1, owner_name = $2, team_id = $3, status = 'claimed_p1', claimed_at = NOW(), last_activity_at = NOW(), approval_status = 'approved', is_blurred = false, claimed_by_history = claimed_by_history || $4::jsonb
         WHERE id = $5`, [user.id, user.full_name, user.team_id, JSON.stringify([user.id]), id]);
            res.json({ success: true, message: 'Lead claimed instantly.' });
        }
        else {
            // Pending manager
            await (0, db_1.queryWithTenant)(tenant_id, `UPDATE leads SET approval_status = 'pending', approval_requested_by = $1, approval_chain_owner = $2 WHERE id = $3`, [user.id, user.reporting_to_id, id]);
            res.json({ success: true, message: 'Claim request submitted. Awaiting manager approval.' });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 8. POST /api/leads/:id/approve
app.post('/api/leads/:id/approve', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const { id } = req.params;
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    try {
        const managerRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2', [user_id, tenant_id]);
        const manager = managerRes.rows[0];
        const leadRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2', [id, tenant_id]);
        const lead = leadRes.rows[0];
        const roleRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [manager.role, tenant_id]);
        const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;
        const isBusinessHeadOrAbove = [0, 1, 3].includes(tier);
        if (isBusinessHeadOrAbove || !manager.reporting_to_id) {
            // Final approval
            const execRes = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM users WHERE id = $1', [lead.approval_requested_by]);
            const exec = execRes.rows[0];
            await (0, db_1.queryWithTenant)(tenant_id, `UPDATE leads 
         SET owner_id = $1, owner_name = $2, team_id = $3, status = 'claimed_p1', claimed_at = NOW(), last_activity_at = NOW(), approval_status = 'approved', approval_chain_owner = null, is_blurred = false, claimed_by_history = claimed_by_history || $4::jsonb
         WHERE id = $5`, [lead.approval_requested_by, exec.full_name, exec.team_id, JSON.stringify([exec.id]), id]);
            res.json({ success: true, isFullyApproved: true });
        }
        else {
            // Escalate
            await (0, db_1.queryWithTenant)(tenant_id, `UPDATE leads SET approval_chain_owner = $1 WHERE id = $2`, [manager.reporting_to_id, id]);
            const nextManager = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT full_name FROM users WHERE id = $1', [manager.reporting_to_id]);
            res.json({ success: true, isFullyApproved: false, nextApproverName: nextManager.rows[0].full_name });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 9. POST /api/leads/:id/reject
app.post('/api/leads/:id/reject', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const { id } = req.params;
    const tenant_id = req.user.tenantId;
    try {
        await (0, db_1.queryWithTenant)(tenant_id, `UPDATE leads SET approval_status = 'rejected', approval_chain_owner = null, approval_requested_by = null WHERE id = $1 AND tenant_id = $2`, [id, tenant_id]);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 10. GET /api/audit-logs
app.get('/api/audit-logs', authenticateToken, requireRoleTier(7), async (req, res) => {
    const tenant_id = req.user.tenantId;
    try {
        const result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM audit_logs WHERE tenant_id = $1 ORDER BY timestamp DESC', [tenant_id]);
        res.json(result.rows);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 11. GET /api/call-logs
app.get('/api/call-logs', authenticateToken, async (req, res) => {
    const tenant_id = req.user.tenantId;
    try {
        const result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM call_logs WHERE tenant_id = $1 ORDER BY created_at DESC', [tenant_id]);
        res.json(result.rows);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 12. POST /api/call-logs
app.post('/api/call-logs', authenticateToken, async (req, res) => {
    const { lead_id, lead_name, user_name, duration, outcome, rating, recording_url, ai_summary } = req.body;
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    try {
        await (0, db_1.queryWithTenant)(tenant_id, `INSERT INTO call_logs (id, tenant_id, lead_id, lead_name, user_id, user_name, duration, outcome, rating, recording_url, ai_summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`, [`call-${Date.now()}`, tenant_id, lead_id, lead_name, user_id, user_name, duration, outcome, rating, recording_url, ai_summary]);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 13. PUT /api/leads/:id/custom-fields (saves updated custom values)
app.put('/api/leads/:id/custom-fields', authenticateToken, requireCRMLeadAccess, async (req, res) => {
    const { id } = req.params;
    const { customFieldValues } = req.body;
    const tenant_id = req.user.tenantId;
    try {
        await (0, db_1.queryWithTenant)(tenant_id, `UPDATE leads SET custom_field_values = $1 WHERE id = $2 AND tenant_id = $3 AND is_deleted = false`, [JSON.stringify(customFieldValues), id, tenant_id]);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 14. GET /api/knowledge
app.get('/api/knowledge', authenticateToken, async (req, res) => {
    const tenant_id = req.user.tenantId;
    try {
        const result = await (0, db_1.queryWithTenant)(tenant_id, 'SELECT * FROM knowledge_base WHERE tenant_id = $1', [tenant_id]);
        res.json(result.rows);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// 15. POST /api/audit-logs (Explicit write audit log)
app.post('/api/audit-logs', authenticateToken, async (req, res) => {
    const { user_name, lead_id, lead_name, action, details } = req.body;
    const tenant_id = req.user.tenantId;
    const user_id = req.user.userId;
    try {
        await (0, db_1.queryWithTenant)(tenant_id, `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, lead_id, lead_name, action, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [`audit-${Date.now()}`, tenant_id, user_id, user_name, lead_id, lead_name, action, details]);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Start listening
app.listen(PORT, () => {
    console.log(`Server is running securely on http://localhost:${PORT}`);
    // Start cloud backup and recovery test daemon
    try {
        const { startBackupScheduler } = require('./scripts/scheduler');
        startBackupScheduler();
    }
    catch (e) {
        console.error('Failed to start backup scheduler daemon:', e.message);
    }
});
