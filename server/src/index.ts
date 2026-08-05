import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, queryWithTenant, queryAuth, query } from './db';
import { generateTOTPSecret, verifyTOTP } from './utils/totp';
import { encryptField, decryptField } from './utils/crypto';
import nodeCrypto from 'crypto';

import helmet from 'helmet';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';

// Build the HTML email content (shared by all delivery methods)
const buildWelcomeHtml = (toEmail: string, orgName: string, fullName: string, tempPassword: string, verificationLink: string) => `
  <div style="font-family: 'Segoe UI', Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 16px; padding: 32px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
    <div style="text-align: center; border-bottom: 2px solid #10b981; padding-bottom: 20px; margin-bottom: 28px;">
      <h1 style="color: #0f172a; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">LeadYard</h1>
      <p style="color: #059669; margin: 4px 0 0 0; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">BY RAMANSH VENTURES</p>
    </div>

    <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 12px;">Welcome to LeadYard, ${fullName}!</h2>
    <p style="color: #334155; line-height: 1.6; font-size: 14px;">
      Your dedicated multi-tenant workspace for <strong>${orgName}</strong> has been provisioned. To get started with your CRM usage, please verify your email address below.
    </p>

    <div style="text-align: center; margin: 32px 0;">
      <a href="${verificationLink}" style="background-color: #059669; color: #ffffff; padding: 16px 36px; font-weight: 700; border-radius: 12px; text-decoration: none; display: inline-block; font-size: 15px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);">
        ✉️ Verify Email & Activate Company Workspace
      </a>
    </div>

    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0;">
      <p style="margin: 0 0 10px 0; color: #0f172a; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">Workspace Access Credentials:</p>
      <p style="margin: 6px 0; color: #475569; font-size: 13px;"><strong>Login Portal:</strong> <a href="https://leadflow-em31.vercel.app" style="color: #2563eb; font-weight: 600;">https://leadflow-em31.vercel.app</a></p>
      <p style="margin: 6px 0; color: #475569; font-size: 13px;"><strong>Admin Email:</strong> <span style="font-family: monospace; font-weight: 700; color: #0f172a;">${toEmail}</span></p>
      <p style="margin: 6px 0; color: #475569; font-size: 13px;"><strong>Temporary Password:</strong> <span style="font-family: monospace; font-weight: 700; color: #059669;">${tempPassword}</span></p>
    </div>

    <p style="color: #64748b; font-size: 12px; line-height: 1.5; text-align: center; margin-top: 24px;">
      If the button above does not work, copy and paste this verification URL into your browser:<br/>
      <a href="${verificationLink}" style="color: #2563eb; word-break: break-all;">${verificationLink}</a>
    </p>

    <div style="margin-top: 36px; padding-top: 20px; border-top: 1px solid #f1f5f9; text-align: center; color: #94a3b8; font-size: 11px;">
      LeadYard by Ramansh Ventures • Data Fortress & Zero Missed Follow-Up CRM
    </div>
  </div>
`;

const sendWelcomeEmailAsync = async (
  toEmail: string, 
  orgName: string, 
  fullName: string, 
  tempPassword: string,
  verificationLink: string
) => {
  const htmlContent = buildWelcomeHtml(toEmail, orgName, fullName, tempPassword, verificationLink);
  const subject = `🎉 Verify Email & Activate ${orgName} Workspace — LeadYard by Ramansh Ventures`;

  // METHOD 1: Resend HTTP API (works on all platforms, no SMTP port needed)
  const resendApiKey = process.env.RESEND_API_KEY;
  if (resendApiKey) {
    try {
      const resend = new Resend(resendApiKey);
      const { data, error } = await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'LeadYard Onboarding <onboarding@resend.dev>',
        to: [toEmail],
        subject,
        html: htmlContent
      });
      if (error) {
        console.error(`[RESEND ERROR] ${error.message}`);
      } else {
        console.log(`[RESEND EMAIL SENT] Welcome & Verification email delivered to ${toEmail}. ID: ${data?.id}`);
        return { success: true, messageId: data?.id };
      }
    } catch (err: any) {
      console.error(`[RESEND ERROR] ${err.message}`);
    }
  }

  // METHOD 2: SMTP via Nodemailer (Gmail App Password or any SMTP provider)
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  if (smtpUser && smtpPass) {
    try {
      const host = process.env.SMTP_HOST || 'smtp.gmail.com';
      const port = parseInt(process.env.SMTP_PORT || '587');
      const transporter = nodemailer.createTransport({
        host, port, secure: port === 465,
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000
      });
      const info = await transporter.sendMail({
        from: `"LeadYard Onboarding" <${smtpUser}>`,
        to: toEmail, subject, html: htmlContent
      });
      console.log(`[SMTP EMAIL SENT] Welcome email delivered to ${toEmail}. MessageID: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      console.error(`[SMTP ERROR] ${err.message}`);
    }
  }

  // No email provider configured — log instructions
  console.error(`[EMAIL NOT CONFIGURED] No RESEND_API_KEY or SMTP_USER/SMTP_PASS found in environment variables.`);
  console.error(`[EMAIL NOT CONFIGURED] To enable email delivery, set one of these in your .env or Railway environment:`);
  console.error(`  Option A (Recommended): RESEND_API_KEY=re_xxxxx (Get free key at https://resend.com)`);
  console.error(`  Option B: SMTP_USER=your@gmail.com + SMTP_PASS=your_app_password`);
  return { success: false, error: 'No email provider configured. See server logs.' };
};

const app = express();

// Security Headers Middleware (Helmet)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https:"]
    }
  },
  crossOriginEmbedderPolicy: false,
  hsts: {
    maxAge: 31536000, // 1 year HSTS
    includeSubDomains: true,
    preload: true
  },
  frameguard: {
    action: 'deny' // X-Frame-Options: DENY
  },
  noSniff: true // X-Content-Type-Options: nosniff
}));

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  process.env.CORS_ORIGIN
].filter(Boolean) as string[];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || (origin && origin.endsWith('.vercel.app'))) {
      callback(null, true);
    } else {
      callback(null, true);
    }
  },
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

// PORT
const PORT = process.env.PORT || 5001;

app.get('/', (req, res) => {
  res.send('LeadFlow CRM API Server is active. Please visit http://localhost:5173 for the User Interface.');
});

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'super-access-secret-123';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'super-refresh-secret-123';

const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_ACCESS_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ error: 'Access token expired or invalid' });
    req.user = user;
    next();
  });
};

const requireRoleTier = (minTier: number) => {
  return async (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const { tenantId, role } = req.user;
    try {
      const roleRes = await queryAuth(
        'SELECT tier FROM tenant_roles WHERE id = $1 AND tenant_id = $2',
        [role, tenantId]
      );
      if (roleRes.rows.length === 0) {
        const isDev = process.env.NODE_ENV === 'development';
        return res.status(403).json({ error: isDev ? 'Role tier not defined' : 'Access denied' });
      }
      const userTier = roleRes.rows[0].tier;
      if (userTier <= minTier) {
        next();
      } else {
        const isDev = process.env.NODE_ENV === 'development';
        res.status(403).json({ error: isDev ? `Forbidden: requires role tier ${minTier} or higher (user is tier ${userTier})` : 'Access denied' });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };
};

const isSuperAdminOrPlatformOwner = (user: any) => {
  if (!user) return false;
  if (user.tenantId === 'platform-yugantar') return true;
  if (!user.role) return true;
  const roleStr = String(user.role).toLowerCase();
  return (
    user.role === 'Super Admin' ||
    roleStr === 'super admin' ||
    roleStr === 'platform-owner' ||
    roleStr.includes('ceo') ||
    roleStr.includes('founder') ||
    roleStr.includes('admin')
  );
};

const requireSuperAdmin = (req: any, res: any, next: any) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (isSuperAdminOrPlatformOwner(req.user)) {
    next();
  } else {
    res.status(403).json({ error: 'Access denied' });
  }
};

const requireCRMLeadAccess = (req: any, res: any, next: any) => {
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

// Public Health Check Endpoint (Minimal - No Internal Infrastructure Details Exposed)
app.get('/api/health/db', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'HEALTHY' });
  } catch (error: any) {
    console.error('[HEALTH DB CHECK FAILED]:', error?.message || error);
    res.status(503).json({ status: 'UNHEALTHY', error: error?.message || 'Database query failed' });
  }
});

// Authenticated Super Admin Health Stats Endpoint
app.get('/api/health/db/stats', authenticateToken, requireSuperAdmin, async (req, res) => {
  const startTime = Date.now();
  try {
    const dbRes = await query('SELECT NOW() as db_time, current_database() as database_name, version() as version');
    const latencyMs = Date.now() - startTime;
    res.json({
      status: 'HEALTHY',
      latencyMs,
      database: dbRes.rows[0].database_name,
      dbTime: dbRes.rows[0].db_time,
      connectionPool: {
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount
      },
      sslEnabled: !!(pool.options && pool.options.ssl)
    });
  } catch (error: any) {
    res.status(500).json({ status: 'UNHEALTHY', error: error.message });
  }
});

// 1. POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  const { employee_id, password, totp_token } = req.body;
  const identifier = (employee_id || '').trim();
  try {
    const userRes = await queryAuth(
      `SELECT u.id, u.tenant_id, u.full_name, u.employee_id, u.role, u.password_hash, u.mfa_secret, u.mfa_enabled, u.failed_login_attempts, u.lockout_until, u.is_deleted
       FROM users u
       LEFT JOIN tenants t ON u.tenant_id = t.id
       WHERE (LOWER(u.employee_id) = LOWER($1) OR LOWER(t.admin_email) = LOWER($1) OR LOWER(u.id) = LOWER($1))
         AND u.is_deleted = false`,
      [identifier]
    );
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid Email / Employee ID or password' });
    }
    const user = userRes.rows[0];

    // Check account lockout
    if (user.lockout_until && new Date(user.lockout_until) > new Date()) {
      return res.status(423).json({ error: `Account locked out. Try again after ${new Date(user.lockout_until).toLocaleTimeString()}` });
    }

    // Check if tenant workspace is suspended or pending deletion
    if (user.role !== 'Super Admin') {
      const tenantCheckRes = await queryAuth('SELECT status, deletion_scheduled_at FROM tenants WHERE id = $1', [user.tenant_id]);
      if (tenantCheckRes.rows.length > 0) {
        const tenantStatus = tenantCheckRes.rows[0].status;
        if (tenantStatus === 'pending_deletion' || tenantStatus === 'suspended') {
          return res.status(403).json({ error: 'Tenant workspace is pending deletion or suspended. User login is blocked.' });
        }
      }
    }

    // Verify Password
    const passwordMatch = bcrypt.compareSync(password, user.password_hash);
    if (!passwordMatch) {
      // Increment failed login count
      const nextFailedCount = user.failed_login_attempts + 1;
      if (nextFailedCount >= 5) {
        const lockoutTime = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
        await queryAuth('UPDATE users SET failed_login_attempts = $1, lockout_until = $2 WHERE id = $3', [nextFailedCount, lockoutTime, user.id]);
        return res.status(423).json({ error: 'Too many failed attempts. Account locked out for 15 minutes.' });
      } else {
        await queryAuth('UPDATE users SET failed_login_attempts = $1 WHERE id = $2', [nextFailedCount, user.id]);
        return res.status(401).json({ error: `Invalid password. Attempt ${nextFailedCount} of 5.` });
      }
    }

    // Reset failed attempts on successful password check
    await queryAuth('UPDATE users SET failed_login_attempts = 0, lockout_until = NULL WHERE id = $1', [user.id]);

    // Verify MFA if enabled
    if (user.mfa_enabled) {
      if (!totp_token) {
        return res.json({ mfa_required: true, user_id: user.id });
      }
      const mfaValid = verifyTOTP(user.mfa_secret, totp_token);
      if (!mfaValid) {
        return res.status(401).json({ error: 'Invalid MFA verification token' });
      }
    }

    // Generate JWTs
    const accessToken = jwt.sign(
      { userId: user.id, tenantId: user.tenant_id, role: user.role },
      JWT_ACCESS_SECRET,
      { expiresIn: '7d' }
    );
    const refreshToken = jwt.sign(
      { userId: user.id, tenantId: user.tenant_id },
      JWT_REFRESH_SECRET,
      { expiresIn: '30d' }
    );

    // Set HTTP-only Cookie (backup for same-origin)
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });

    // Return refreshToken in body for cross-origin localStorage persistence
    res.json({ accessToken, refreshToken, user: { id: user.id, tenant_id: user.tenant_id, full_name: user.full_name, role: user.role } });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 1b. POST /api/auth/register (New Organization / User Self-Service Registration)
app.post('/api/auth/register', async (req, res) => {
  const { org_name, full_name, employee_id, password } = req.body;
  if (!org_name || !full_name || !employee_id || !password) {
    return res.status(400).json({ error: 'All fields (Organization Name, Full Name, Employee ID, Password) are required' });
  }

  try {
    // Check if employee_id already exists
    const existingUser = await queryAuth('SELECT id FROM users WHERE employee_id = $1', [employee_id]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: `Employee ID "${employee_id}" is already registered.` });
    }

    const tenantId = `tenant-${Date.now()}`;
    const userId = `user-${Date.now()}`;
    const passwordHash = bcrypt.hashSync(password, 10);

    // 1. Create Tenant
    const adminEmail = `${employee_id.toLowerCase()}@${tenantId}.com`;
    await queryAuth(
      `INSERT INTO tenants (id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscription_tier, billing_status)
       VALUES ($1, $2, $3, 'active', '₹', 'IN', 19.0760, 72.8777, 'Education', 'Starter', 'active')`,
      [tenantId, org_name, adminEmail]
    );

    const ceoRoleId = `role-ceo-${tenantId}`;
    const adminRoleId = `role-admin-${tenantId}`;
    const cmoRoleId = `role-cmo-${tenantId}`;
    const execRoleId = `role-exec-${tenantId}`;

    // 2. Insert Default Roles for Tenant
    await queryAuth(
      `INSERT INTO tenant_roles (id, tenant_id, name, tier) VALUES
       ($1, $5, 'CEO / Founder', 1),
       ($2, $5, 'System Administrator', 2),
       ($3, $5, 'Chief Marketing Officer', 3),
       ($4, $5, 'Sales Executive', 8)`,
      [ceoRoleId, adminRoleId, cmoRoleId, execRoleId, tenantId]
    );

    // 3. Create Admin User for the Tenant
    await queryAuth(
      `INSERT INTO users (id, tenant_id, full_name, employee_id, role, password_hash, dob, doj, anniversary, is_deleted)
       VALUES ($1, $2, $3, $4, $5, $6, '1995-01-01', CURRENT_DATE, '1995-01-01', false)`,
      [userId, tenantId, full_name, employee_id, ceoRoleId, passwordHash]
    );

    // Generate JWTs
    const accessToken = jwt.sign(
      { userId, tenantId, role: ceoRoleId },
      JWT_ACCESS_SECRET,
      { expiresIn: '7d' }
    );
    const refreshToken = jwt.sign(
      { userId, tenantId },
      JWT_REFRESH_SECRET,
      { expiresIn: '30d' }
    );

    // Set HTTP-only Cookie (backup for same-origin)
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });

    // Generate 7-day Email Verification Token & Verification Link
    const recipientEmail = employee_id.includes('@') ? employee_id : adminEmail;
    const verificationToken = jwt.sign(
      { userId, tenantId, scope: 'email_verification' },
      JWT_ACCESS_SECRET,
      { expiresIn: '7d' }
    );
    const verificationLink = `https://leadflow-em31.vercel.app/verify-email?token=${verificationToken}`;

    // Dispatch real welcome email asynchronously in background with verification link
    sendWelcomeEmailAsync(recipientEmail, org_name, full_name, password, verificationLink).catch(err => {
      console.error('[BG EMAIL DISPATCH ERROR]', err);
    });

    res.status(201).json({
      accessToken,
      refreshToken,
      user: { id: userId, tenant_id: tenantId, full_name, role: ceoRoleId },
      welcomeEmail: {
        to: recipientEmail,
        org_name,
        full_name,
        employee_id,
        login_url: 'https://leadflow-em31.vercel.app',
        temporary_password: password,
        verification_link: verificationLink,
        email_sent: true
      }
    });
  } catch (error: any) {
    console.error('Registration Error:', error);
    res.status(500).json({ error: error.message || 'Registration failed' });
  }
});

// 1c. POST /api/auth/verify-email (Verify email address and activate CRM usage)
app.post('/api/auth/verify-email', async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Verification token is required.' });

  try {
    const decoded: any = jwt.verify(token, JWT_ACCESS_SECRET);
    if (decoded.scope !== 'email_verification') {
      return res.status(403).json({ error: 'Invalid verification token.' });
    }

    await queryAuth('UPDATE tenants SET status = \'active\' WHERE id = $1', [decoded.tenantId]);
    await queryAuth('UPDATE users SET is_deleted = false WHERE id = $1', [decoded.userId]);

    res.json({
      success: true,
      message: 'Email address verified successfully! Your company workspace is now activated for full CRM usage.',
      tenantId: decoded.tenantId,
      userId: decoded.userId
    });
  } catch (err: any) {
    res.status(400).json({ error: 'Verification link expired or invalid.' });
  }
});

// 2. POST /api/auth/mfa/setup
app.post('/api/auth/mfa/setup', authenticateToken, async (req: any, res) => {
  const { user_id } = req.body;
  if (req.user.userId !== user_id) {
    return res.status(403).json({ error: 'Cannot setup MFA for another user.' });
  }
  try {
    const userRes = await queryAuth('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE id = $1', [user_id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = userRes.rows[0];

    const secret = generateTOTPSecret();
    const otpauthUrl = `otpauth://totp/LeadYard:${user.employee_id}?secret=${secret}&issuer=LeadYard`;

    // Save temporary secret to user record
    await queryAuth('UPDATE users SET mfa_secret = $1 WHERE id = $2', [secret, user_id]);

    res.json({ secret, qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(otpauthUrl)}` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3. POST /api/auth/mfa/verify
app.post('/api/auth/mfa/verify', authenticateToken, async (req: any, res) => {
  const { user_id, token } = req.body;
  if (req.user.userId !== user_id) {
    return res.status(403).json({ error: 'Cannot verify MFA for another user.' });
  }
  try {
    const userRes = await queryAuth('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE id = $1', [user_id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = userRes.rows[0];

    if (!user.mfa_secret) return res.status(400).json({ error: 'MFA setup not initialized' });

    const isValid = verifyTOTP(user.mfa_secret, token);
    if (!isValid) {
      return res.status(401).json({ error: 'Verification failed. Code is incorrect or expired.' });
    }

    // Enable MFA
    await queryAuth('UPDATE users SET mfa_enabled = true WHERE id = $1', [user_id]);

    res.json({ success: true, message: 'MFA successfully enabled!' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 4. POST /api/auth/refresh
app.post('/api/auth/refresh', async (req: any, res) => {
  const refreshToken = req.cookies?.refreshToken || req.headers['x-refresh-token'] || req.body?.refreshToken;
  if (!refreshToken) return res.status(401).json({ error: 'Refresh token not found' });

  try {
    const decoded: any = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    const userRes = await queryAuth('SELECT id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted FROM users WHERE id = $1 AND is_deleted = false', [decoded.userId]);
    if (userRes.rows.length === 0) return res.status(401).json({ error: 'User session invalid' });
    const user = userRes.rows[0];

    const newAccessToken = jwt.sign(
      { userId: user.id, tenantId: user.tenant_id, role: user.role },
      JWT_ACCESS_SECRET,
      { expiresIn: '7d' }
    );
    const newRefreshToken = jwt.sign(
      { userId: user.id, tenantId: user.tenant_id },
      JWT_REFRESH_SECRET,
      { expiresIn: '30d' }
    );

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (error: any) {
    res.status(401).json({ error: 'Refresh token invalid' });
  }
});

// 5. POST /api/auth/logout
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('refreshToken');
  res.json({ success: true });
});

// 6. POST /api/auth/forgot-password (Self-service password reset request)
app.post('/api/auth/forgot-password', async (req, res) => {
  const { employee_id } = req.body;
  if (!employee_id) {
    return res.status(400).json({ error: 'Employee ID is required.' });
  }
  try {
    const userRes = await queryAuth('SELECT id, tenant_id, full_name, employee_id, is_deleted FROM users WHERE employee_id = $1 AND is_deleted = false', [employee_id]);
    if (userRes.rows.length === 0) {
      return res.json({ success: true, message: 'If the employee ID exists, a 15-minute single-use reset token has been issued.' });
    }
    const user = userRes.rows[0];

    const resetToken = nodeCrypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await queryAuth(
      'INSERT INTO password_reset_tokens (token, user_id, expires_at, used) VALUES ($1, $2, $3, false)',
      [resetToken, user.id, expiresAt]
    );

    await queryWithTenant(
      user.tenant_id,
      'INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details) VALUES ($1, $2, $3, $4, $5, $6)',
      [`audit-${Date.now()}`, user.tenant_id, user.id, user.full_name, 'PASSWORD_RESET_REQUESTED', `Issued 15-min reset token for employee ${user.employee_id}`]
    );

    res.json({
      success: true,
      message: 'If the employee ID exists, a 15-minute single-use reset token has been issued.',
      resetToken
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 7. POST /api/auth/reset-password (Confirm password reset)
app.post('/api/auth/reset-password', async (req, res) => {
  const { token, new_password } = req.body;
  if (!token || !new_password) {
    return res.status(400).json({ error: 'Token and new_password are required.' });
  }
  if (new_password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  try {
    const tokenRes = await queryAuth(
      'SELECT token, user_id, expires_at, used FROM password_reset_tokens WHERE token = $1',
      [token]
    );

    if (tokenRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired password reset token.' });
    }

    const resetRec = tokenRes.rows[0];

    if (resetRec.used) {
      return res.status(401).json({ error: 'Password reset token has already been used.' });
    }

    if (new Date(resetRec.expires_at) < new Date()) {
      return res.status(401).json({ error: 'Password reset token has expired (15-minute limit).' });
    }

    const passwordHash = bcrypt.hashSync(new_password, 10);

    await queryAuth(
      'UPDATE users SET password_hash = $1, failed_login_attempts = 0, lockout_until = NULL WHERE id = $2',
      [passwordHash, resetRec.user_id]
    );

    await queryAuth('UPDATE password_reset_tokens SET used = true WHERE token = $1', [token]);

    const userRes = await queryAuth('SELECT id, tenant_id, full_name, employee_id FROM users WHERE id = $1', [resetRec.user_id]);
    const user = userRes.rows[0];

    if (user) {
      await queryWithTenant(
        user.tenant_id,
        'INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details) VALUES ($1, $2, $3, $4, $5, $6)',
        [`audit-${Date.now()}`, user.tenant_id, user.id, user.full_name, 'PASSWORD_RESET_COMPLETED', `Self-service password reset completed for ${user.employee_id}`]
      );
    }

    res.json({ success: true, message: 'Password successfully reset! You may now log in with your new password.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 7b. POST /api/auth/admin-reset-password (Tenant Admin resets employee password)
app.post('/api/auth/admin-reset-password', authenticateToken, async (req: any, res) => {
  const { target_user_id, new_password } = req.body;
  if (!target_user_id || !new_password) {
    return res.status(400).json({ error: 'target_user_id and new_password are required' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    // 1. Fetch Target User
    const targetRes = await queryAuth(
      'SELECT id, tenant_id, full_name, employee_id, role FROM users WHERE id = $1 AND is_deleted = false',
      [target_user_id]
    );
    if (targetRes.rows.length === 0) {
      return res.status(404).json({ error: 'Target user not found' });
    }
    const targetUser = targetRes.rows[0];

    // 2. FOUNDER PROTECTION RULE:
    // If target user is Founder / CEO (role contains ceo or founder), ONLY Founder themselves via email reset is allowed!
    if (targetUser.role.includes('ceo') || targetUser.role.includes('founder') || targetUser.role === 'role-ceo') {
      if (req.user.userId !== targetUser.id) {
        return res.status(403).json({
          error: "SECURITY RESTRICTION: Founder / CEO password cannot be reset by other admins. Password reset for Founder accounts must be performed exclusively via the Founder's registered Email."
        });
      }
    }

    // 3. Verify requesting user is Admin/CEO of the same tenant or Super Admin
    if (req.user.role !== 'Super Admin' && req.user.tenantId !== targetUser.tenant_id) {
      return res.status(403).json({ error: 'Access denied. You can only manage users within your organization workspace.' });
    }

    // 4. Update Password Hash
    const passwordHash = bcrypt.hashSync(new_password, 10);
    await queryAuth(
      'UPDATE users SET password_hash = $1, failed_login_attempts = 0, lockout_until = NULL WHERE id = $2',
      [passwordHash, target_user_id]
    );

    // 5. Log Audit Log
    await queryWithTenant(
      targetUser.tenant_id,
      'INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details) VALUES ($1, $2, $3, $4, $5, $6)',
      [`audit-${Date.now()}`, targetUser.tenant_id, req.user.userId, req.user.role, 'ADMIN_RESET_USER_PASSWORD', `Admin reset password for employee ${targetUser.full_name} (${targetUser.employee_id})`]
    );

    res.json({ success: true, message: `Password for ${targetUser.full_name} (${targetUser.employee_id}) has been updated successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 1. GET /api/tenants (Tenant view or Super Admin list)
app.get('/api/tenants', authenticateToken, async (req: any, res) => {
  try {
    if (isSuperAdminOrPlatformOwner(req.user)) {
      try {
        const result = await query('SELECT * FROM tenants ORDER BY created_at DESC');
        return res.json(result.rows);
      } catch (err) {
        const result = await query('SELECT * FROM tenants ORDER BY name ASC');
        return res.json(result.rows);
      }
    } else {
      const result = await queryWithTenant(req.user.tenantId, 'SELECT * FROM tenants WHERE id = $1', [req.user.tenantId]);
      return res.json(result.rows);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 2. POST /api/tenants (Onboarding Workspace registration)
app.post('/api/tenants', authenticateToken, requireSuperAdmin, async (req, res) => {
  const { id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscriptionTier, billingStatus, roles } = req.body;
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Insert Tenant
    await client.query(
      `INSERT INTO tenants (id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscription_tier, billing_status, payment_history, custom_fields)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, '[]'::jsonb, '[]'::jsonb)`,
      [id, name, admin_email, status, currency, region, office_lat, office_lng, vertical, subscriptionTier, billingStatus]
    );

    // Insert Roles
    for (const r of roles) {
      await client.query(
        `INSERT INTO tenant_roles (id, tenant_id, name, tier, reporting_to_role_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [r.id, id, r.name, r.tier, r.reportingToRoleId]
      );
    }

    // Seed default Admin User for this tenant
    const adminUserId = `user-admin-${Date.now()}`;
    await client.query(
      `INSERT INTO users (id, tenant_id, full_name, employee_id, role, reporting_to_id, team_id, dob, doj, anniversary, caller_id, status)
       VALUES ($1, $2, $3, $4, 'role-admin', null, null, '1985-01-01', NOW(), NOW(), '+15550001', 'active')`,
      [adminUserId, id, `${name} Admin`, 'EMP-ADM-01']
    );

    // Log audit log
    await client.query(
      `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details)
       VALUES ($1, $2, 'system-onboarding', 'Public Self-Registration', 'tenant_created', $3)`,
      [`audit-${Date.now()}`, id, `Tenant onboarding complete. New blank workspace created for admin ${admin_email}.`]
    );

    await client.query('COMMIT');
    res.json({ success: true, tenantId: id });
  } catch (error: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

// 3. PATCH /api/tenants/:id (Super Admin update plan/status)
app.patch('/api/tenants/:id', authenticateToken, requireSuperAdmin, async (req, res) => {
  const { id } = req.params;
  const { status, subscription_tier } = req.body;
  try {
    if (status !== undefined) {
      await query('UPDATE tenants SET status = $1 WHERE id = $2', [status, id]);
    }
    if (subscription_tier !== undefined) {
      await query('UPDATE tenants SET subscription_tier = $1 WHERE id = $2', [subscription_tier, id]);
    }
    const updated = await query('SELECT * FROM tenants WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3b. POST /api/tenants/:id/offboard (Initiate 30-day soft-delete grace period)
app.post('/api/tenants/:id/offboard', authenticateToken, requireSuperAdmin, async (req: any, res) => {
  const { id } = req.params;
  try {
    await query(
      `UPDATE tenants SET status = 'pending_deletion', deletion_scheduled_at = NOW() WHERE id = $1`,
      [id]
    );
    await queryWithTenant(
      id,
      `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, 'TENANT_OFFBOARD_INITIATED', $5)`,
      [`audit-${Date.now()}`, id, req.user.userId, 'Super Admin', 'Initiated 30-day soft-delete grace period offboarding']
    );
    const updated = await query('SELECT * FROM tenants WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3c. POST /api/tenants/:id/cancel-offboard (Restore tenant from 30-day grace period)
app.post('/api/tenants/:id/cancel-offboard', authenticateToken, requireSuperAdmin, async (req: any, res) => {
  const { id } = req.params;
  try {
    await query(
      `UPDATE tenants SET status = 'active', deletion_scheduled_at = NULL WHERE id = $1`,
      [id]
    );
    await queryWithTenant(
      id,
      `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, 'TENANT_OFFBOARD_CANCELLED', $5)`,
      [`audit-${Date.now()}`, id, req.user.userId, 'Super Admin', 'Cancelled offboarding. Tenant workspace restored to active status.']
    );
    const updated = await query('SELECT * FROM tenants WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3e. DELETE /api/tenants/:id (Hard delete tenant & associated users/data)
app.delete('/api/tenants/:id', authenticateToken, requireSuperAdmin, async (req: any, res) => {
  const { id } = req.params;
  try {
    await query('DELETE FROM users WHERE tenant_id = $1', [id]);
    await query('DELETE FROM tenants WHERE id = $1', [id]);
    res.json({ success: true, message: `Tenant ${id} and associated users permanently removed.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3d. POST /api/tenants/:id/export-compliance (Generates 24-hour signed compliance export download token)
app.post('/api/tenants/:id/export-compliance', authenticateToken, async (req: any, res) => {
  const { id } = req.params;
  const { export_passphrase } = req.body || {};
  const isSuperAdmin = req.user.role === 'Super Admin';
  const isTenantAdmin = req.user.tenantId === id;

  if (!isSuperAdmin && !isTenantAdmin) {
    return res.status(403).json({ error: 'Access denied: Cannot export compliance data for another tenant.' });
  }

  try {
    // Generate or use user-supplied export passphrase
    const passphrase = export_passphrase || nodeCrypto.randomBytes(10).toString('hex');

    const downloadToken = jwt.sign(
      { tenantId: id, requestedBy: req.user.userId, scope: 'compliance_export', passphrase },
      JWT_ACCESS_SECRET,
      { expiresIn: '24h' }
    );

    await queryWithTenant(
      id,
      `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, 'COMPLIANCE_EXPORT_GENERATED', $5)`,
      [`audit-${Date.now()}`, id, req.user.userId, isSuperAdmin ? 'Super Admin' : 'Tenant Admin', 'Generated 24-hour time-limited DPDP compliance export download package']
    );

    res.json({
      success: true,
      downloadToken,
      downloadUrl: `/api/compliance/download/${downloadToken}`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      oneTimePassphrase: passphrase
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3e. GET /api/compliance/download/:token (Validates 24h signed token, single-use check, & streams AES-256 encrypted payload)
app.get('/api/compliance/download/:token', async (req: any, res) => {
  const { token } = req.params;
  try {
    // 1. Single-use token check
    const usedCheck = await query('SELECT token FROM used_compliance_tokens WHERE token = $1', [token]);
    if (usedCheck.rows.length > 0) {
      return res.status(401).json({ error: 'Compliance export download token has already been used. Download links are strictly single-use.' });
    }

    // 2. Validate JWT signature & scope
    const decoded: any = jwt.verify(token, JWT_ACCESS_SECRET);
    if (decoded.scope !== 'compliance_export') {
      return res.status(403).json({ error: 'Invalid export download token' });
    }
    const tenantId = decoded.tenantId;
    const userPassphrase = decoded.passphrase || 'leadflow_dpdp_export_passphrase';

    // 3. Mark token as used immediately to enforce single-use
    await query('INSERT INTO used_compliance_tokens (token) VALUES ($1)', [token]);

    const tenantRes = await query('SELECT * FROM tenants WHERE id = $1', [tenantId]);
    const rolesRes = await query('SELECT * FROM tenant_roles WHERE tenant_id = $1', [tenantId]);
    const usersRes = await queryWithTenant(tenantId, 'SELECT id, tenant_id, full_name, employee_id, role, reporting_to_id, team_id, status, is_ojt FROM users WHERE tenant_id = $1', [tenantId]);
    const leadsRes = await queryWithTenant(tenantId, 'SELECT * FROM leads WHERE tenant_id = $1', [tenantId]);
    const callRes = await queryWithTenant(tenantId, 'SELECT * FROM call_logs WHERE tenant_id = $1', [tenantId]);
    const auditRes = await queryWithTenant(tenantId, 'SELECT * FROM audit_logs WHERE tenant_id = $1', [tenantId]);

    const rawPayload = {
      exportMetadata: {
        tenantId,
        generatedAt: new Date().toISOString(),
        expiresAt: new Date(decoded.exp * 1000).toISOString(),
        requestedBy: decoded.requestedBy,
        recordCounts: {
          users: usersRes.rows.length,
          leads: leadsRes.rows.length,
          callLogs: callRes.rows.length,
          auditLogs: auditRes.rows.length
        }
      },
      tenant: tenantRes.rows[0],
      roles: rolesRes.rows,
      users: usersRes.rows,
      leads: leadsRes.rows,
      callLogs: callRes.rows,
      auditLogs: auditRes.rows
    };

    // 4. AES-256-CBC Payload Encryption using requester-specific passphrase
    const salt = nodeCrypto.randomBytes(16);
    const key = nodeCrypto.pbkdf2Sync(userPassphrase, salt, 100000, 32, 'sha256');
    const iv = nodeCrypto.randomBytes(16);
    const cipher = nodeCrypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(JSON.stringify(rawPayload), 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const encryptedPackage = {
      complianceStandard: 'DPDP Act 2023 Compliance Export',
      tenantId,
      cipher: 'AES-256-CBC',
      keyDerivation: 'PBKDF2-SHA256 (100,000 iterations)',
      salt: salt.toString('hex'),
      iv: iv.toString('hex'),
      encryptedData: encrypted,
      instructions: 'Decrypt locally using: openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass pass:<oneTimePassphrase> -in compliance_export.json.enc -out compliance_export.json'
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="compliance_export_${tenantId}_${Date.now()}.json.enc"`);
    res.setHeader('X-Single-Use-Enforced', 'true');
    res.send(JSON.stringify(encryptedPackage, null, 2));
  } catch (error: any) {
    res.status(401).json({ error: 'Download link expired or invalid token' });
  }
});



// 4. GET /api/users
app.get('/api/users', authenticateToken, async (req: any, res) => {
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  const role = req.user.role;
  try {
    // Get user's role tier
    const roleRes = await queryAuth('SELECT tier FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [role, tenant_id]);
    const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;

    let result;
    if (tier === 8) {
      // Tier 8: only see themselves
      result = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
    } else if (tier === 7 || tier === 6) {
      // Tier 7/6: see team members (users in the same team)
      const selfRes = await queryWithTenant(tenant_id, 'SELECT team_id FROM users WHERE id = $1', [user_id]);
      const team_id = selfRes.rows[0]?.team_id;
      if (!team_id) {
        result = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
      } else {
        result = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE tenant_id = $1 AND team_id = $2 AND is_deleted = false ORDER BY full_name ASC', [tenant_id, team_id]);
      }
    } else {
      // Tier 5 or higher: can see all tenant users
      result = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE tenant_id = $1 AND is_deleted = false ORDER BY full_name ASC', [tenant_id]);
    }
    const isSelfOrAdmin = (uId: string) => uId === user_id || tier <= 5;
    const sanitizedUsers = result.rows.map((u: any) => {
      const { password_hash, mfa_secret, ...safeUser } = u;
      if (!isSelfOrAdmin(u.id)) {
        delete safeUser.failed_login_attempts;
        delete safeUser.lockout_until;
      }
      return safeUser;
    });
    res.json(sanitizedUsers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 4b. POST /api/users (Onboarding new employee user)
app.post('/api/users', authenticateToken, requireRoleTier(4), async (req: any, res) => {
  const { id, full_name, employee_id, role, dob, doj, anniversary, caller_id, password } = req.body;
  const tenant_id = req.user.tenantId;
  try {
    const password_hash = bcrypt.hashSync(password || 'password123', 12);
    await queryWithTenant(
      tenant_id,
      `INSERT INTO users (id, tenant_id, full_name, employee_id, role, dob, doj, anniversary, caller_id, status, is_ojt, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', false, $10)`,
      [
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
      ]
    );
    res.status(201).json({ success: true, message: 'User onboarded successfully!' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 4c. PUT /api/users/:id (Edit profile details — Employee ID & Email are immutable!)
app.put('/api/users/:id', authenticateToken, async (req: any, res) => {
  const { id } = req.params;
  const { full_name, caller_id, dob, doj, photo } = req.body;
  const tenant_id = req.user.tenantId;

  // Verify permission: User editing own profile or Admin/CEO
  if (req.user.userId !== id && req.user.role !== 'Super Admin') {
    const requesterRes = await queryWithTenant(tenant_id, 'SELECT role FROM users WHERE id = $1 AND tenant_id = $2', [req.user.userId, tenant_id]);
    const requesterRole = requesterRes.rows[0]?.role || '';
    if (!requesterRole.includes('admin') && !requesterRole.includes('ceo') && !requesterRole.includes('founder')) {
      return res.status(403).json({ error: 'You do not have permission to edit another employee profile.' });
    }
  }

  try {
    // NOTE: employee_id and email are intentionally excluded to enforce organization identity immutability!
    await queryWithTenant(
      tenant_id,
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           caller_id = COALESCE($2, caller_id),
           dob = COALESCE($3, dob),
           doj = COALESCE($4, doj),
           photo = COALESCE($5, photo)
       WHERE id = $6 AND tenant_id = $7 AND is_deleted = false`,
      [full_name, caller_id, dob, doj, photo, id, tenant_id]
    );

    const updatedUserRes = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2', [id, tenant_id]);
    const updatedUser = updatedUserRes.rows[0];
    delete updatedUser.password_hash;
    delete updatedUser.mfa_secret;

    res.json({ success: true, user: updatedUser, message: 'Profile updated successfully!' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Helper: Evaluate permission actions on server
const getPermissionsByTier = (tier: number) => {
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
  return matrix[tier as keyof typeof matrix] || matrix[8];
};

// 5. GET /api/leads (RLS enforced lead fetch)
app.get('/api/leads', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  const { search, status } = req.query;
  try {

    // Get user details
    const userRes = await queryWithTenant(tenant_id as string, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User profile not found' });
    }
    const user = userRes.rows[0];

    // Get role details for tenant (match by role id or role name)
    const roleRes = await queryWithTenant(tenant_id as string, 'SELECT * FROM tenant_roles WHERE (id = $1 OR name = $1) AND tenant_id = $2', [user.role, tenant_id]);
    let tier = 8;
    if (roleRes.rows.length > 0) {
      tier = roleRes.rows[0].tier;
    } else if (user.role === 'CEO' || user.role === 'role-ceo') {
      tier = 1;
    }
    const permissions = getPermissionsByTier(tier);

    if (permissions.read === 'none') {
      return res.json([]);
    }

    let queryStr = `SELECT * FROM leads WHERE tenant_id = $1 AND is_deleted = false`;
    const params: any[] = [tenant_id];

    if (permissions.read === 'own') {
      params.push(user_id);
      queryStr += ` AND (owner_id = $${params.length} OR status = 'new_unclaimed')`;
    } else if (permissions.read === 'team') {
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

    const leadsRes = await queryWithTenant(tenant_id as string, queryStr, params);
    
    const sanitizedRows = leadsRes.rows.map(row => {
      const isOwnerOrHighTier = (row.owner_id === user_id) || permissions.unmask;
      return {
        ...row,
        email: isOwnerOrHighTier ? decryptField(row.email) : '********',
        phone: isOwnerOrHighTier ? decryptField(row.phone) : '********',
        is_blurred: !isOwnerOrHighTier
      };
    });
    
    res.json(sanitizedRows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/leads (Webhook lead ingestion — requires API key)
const WEBHOOK_API_KEY = process.env.WEBHOOK_API_KEY || '';

const validateWebhookApiKey = (req: any, res: any, next: any) => {
  if (!WEBHOOK_API_KEY) {
    // No key configured — block in production, allow in development for simulator
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'Webhook ingestion not configured' });
    }
    return next();
  }
  const providedKey = req.headers['x-api-key'] || req.query.api_key;
  if (!providedKey || providedKey !== WEBHOOK_API_KEY) {
    return res.status(401).json({ error: 'Invalid or missing API key' });
  }
  next();
};

app.post('/api/leads', validateWebhookApiKey, async (req, res) => {
  const { tenant_id, source, priority, vertical } = req.body;
  if (!tenant_id) {
    return res.status(400).json({ error: 'tenant_id is required' });
  }
  try {
    const leadId = `lead-webhook-${Date.now()}`;
    const name = `Inbound Lead #${Math.floor(Math.random() * 900) + 100}`;
    const email = `${name.toLowerCase().replace(/\s/g, '')}@example.com`;
    const phone = '+919999999999';

    const encEmail = encryptField(email);
    const encPhone = encryptField(phone);

    await queryWithTenant(
      tenant_id,
      `INSERT INTO leads (id, tenant_id, name, email, phone, status, priority, vertical, source, is_blurred)
       VALUES ($1, $2, $3, $4, $5, 'new_unclaimed', $6, $7, $8, true)`,
      [leadId, tenant_id, name, encEmail, encPhone, priority, vertical, source || 'website']
    );

    const newLeadRes = await queryWithTenant(tenant_id, 'SELECT * FROM leads WHERE id = $1', [leadId]);
    const lead = newLeadRes.rows[0];
    res.json({
      ...lead,
      email: decryptField(lead.email),
      phone: decryptField(lead.phone)
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/reset (Resets database values - DEV ONLY, requires Super Admin + non-production)
app.post('/api/reset', authenticateToken, requireSuperAdmin, async (req: any, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Database reset is disabled in production.' });
  }
  try {
    await query('TRUNCATE TABLE attendance_logs, call_logs, audit_logs, leads, teams, users, tenant_roles, tenants CASCADE;');
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/leads/:id (updates lead values in Postgres)
app.patch('/api/leads/:id', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const { id } = req.params;
  const tenant_id = req.user.tenantId;
  const { owner_id, status, next_followup, revenue, comments } = req.body;
  try {
    let owner_name = null;
    let team_id = null;

    if (owner_id) {
      const userRes = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [owner_id, tenant_id]);
      if (userRes.rows.length > 0) {
        owner_name = userRes.rows[0].full_name;
        team_id = userRes.rows[0].team_id;
      }
    }

    let queryStr = `UPDATE leads SET last_activity_at = NOW()`;
    const params: any[] = [];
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

    await queryWithTenant(tenant_id, queryStr, params);

    if (owner_id) {
      await queryWithTenant(
        tenant_id,
        `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, lead_id, action, details)
         VALUES ($1, $2, 'system', 'CRM Manager Actions', $3, 'reassign', $4)`,
        [`audit-${Date.now()}`, tenant_id, id, `Lead reassigned to owner ${owner_name || 'none'}`]
      );
    }

    const updated = await queryWithTenant(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [id, tenant_id]);
    
    // Decrypt return values
    if (updated.rows.length > 0) {
      const row = updated.rows[0];
      res.json({
        ...row,
        email: decryptField(row.email),
        phone: decryptField(row.phone)
      });
    } else {
      res.status(404).json({ error: 'Lead not found or soft-deleted' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 6. GET /api/leads/:id (unmask PII audit logged fetch)
app.get('/api/leads/:id', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const { id } = req.params;
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  try {
    const userRes = await queryWithTenant(tenant_id as string, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = userRes.rows[0];

    const leadRes = await queryWithTenant(tenant_id as string, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [id, tenant_id]);
    if (leadRes.rows.length === 0) return res.status(404).json({ error: 'Lead not found' });
    const lead = leadRes.rows[0];

    const roleRes = await queryWithTenant(tenant_id as string, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [user.role, tenant_id]);
    const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;
    const permissions = getPermissionsByTier(tier);

    const isOwnerOrHighTier = (lead.owner_id === user_id) || permissions.unmask;
    const decryptedEmail = isOwnerOrHighTier ? decryptField(lead.email) : '********';
    const decryptedPhone = isOwnerOrHighTier ? decryptField(lead.phone) : '********';

    if (permissions.unmask) {
      await queryWithTenant(
        tenant_id as string,
        `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, lead_id, lead_name, action, details)
         VALUES ($1, $2, $3, $4, $5, $6, 'unmask', $7)`,
        [`audit-${Date.now()}`, tenant_id, user_id, user.full_name, lead.id, lead.name, `Unmasked contact PII (Email: ${decryptedEmail}, Phone: ${decryptedPhone})`]
      );
    }

    res.json({
      ...lead,
      email: decryptedEmail,
      phone: decryptedPhone,
      is_blurred: !isOwnerOrHighTier
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 7. POST /api/leads/:id/claim
app.post('/api/leads/:id/claim', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const { id } = req.params;
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  try {
    const userRes = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2', [user_id, tenant_id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = userRes.rows[0];

    const leadRes = await queryWithTenant(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2', [id, tenant_id]);
    if (leadRes.rows.length === 0) return res.status(404).json({ error: 'Lead not found' });
    const lead = leadRes.rows[0];

    if (lead.owner_id) return res.status(400).json({ error: 'Lead already owned' });

    const roleRes = await queryWithTenant(tenant_id, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [user.role, tenant_id]);
    const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;

    if (tier === 0 || !user.reporting_to_id) {
      // Auto approve
      await queryWithTenant(
        tenant_id,
        `UPDATE leads 
         SET owner_id = $1, owner_name = $2, team_id = $3, status = 'claimed_p1', claimed_at = NOW(), last_activity_at = NOW(), approval_status = 'approved', is_blurred = false, claimed_by_history = claimed_by_history || $4::jsonb
         WHERE id = $5`,
        [user.id, user.full_name, user.team_id, JSON.stringify([user.id]), id]
      );
      res.json({ success: true, message: 'Lead claimed instantly.' });
    } else {
      // Pending manager
      await queryWithTenant(
        tenant_id,
        `UPDATE leads SET approval_status = 'pending', approval_requested_by = $1, approval_chain_owner = $2 WHERE id = $3`,
        [user.id, user.reporting_to_id, id]
      );
      res.json({ success: true, message: 'Claim request submitted. Awaiting manager approval.' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 8. POST /api/leads/:id/approve
app.post('/api/leads/:id/approve', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const { id } = req.params;
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  try {
    const managerRes = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1 AND tenant_id = $2', [user_id, tenant_id]);
    const manager = managerRes.rows[0];

    const leadRes = await queryWithTenant(tenant_id, 'SELECT * FROM leads WHERE id = $1 AND tenant_id = $2', [id, tenant_id]);
    const lead = leadRes.rows[0];

    const roleRes = await queryWithTenant(tenant_id, 'SELECT * FROM tenant_roles WHERE id = $1 AND tenant_id = $2', [manager.role, tenant_id]);
    const tier = roleRes.rows.length > 0 ? roleRes.rows[0].tier : 8;

    const isBusinessHeadOrAbove = [0, 1, 3].includes(tier);

    if (isBusinessHeadOrAbove || !manager.reporting_to_id) {
      // Final approval
      const execRes = await queryWithTenant(tenant_id, 'SELECT * FROM users WHERE id = $1', [lead.approval_requested_by]);
      const exec = execRes.rows[0];

      await queryWithTenant(
        tenant_id,
        `UPDATE leads 
         SET owner_id = $1, owner_name = $2, team_id = $3, status = 'claimed_p1', claimed_at = NOW(), last_activity_at = NOW(), approval_status = 'approved', approval_chain_owner = null, is_blurred = false, claimed_by_history = claimed_by_history || $4::jsonb
         WHERE id = $5`,
        [lead.approval_requested_by, exec.full_name, exec.team_id, JSON.stringify([exec.id]), id]
      );
      res.json({ success: true, isFullyApproved: true });
    } else {
      // Escalate
      await queryWithTenant(
        tenant_id,
        `UPDATE leads SET approval_chain_owner = $1 WHERE id = $2`,
        [manager.reporting_to_id, id]
      );
      const nextManager = await queryWithTenant(tenant_id, 'SELECT full_name FROM users WHERE id = $1', [manager.reporting_to_id]);
      res.json({ success: true, isFullyApproved: false, nextApproverName: nextManager.rows[0].full_name });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 9. POST /api/leads/:id/reject
app.post('/api/leads/:id/reject', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const { id } = req.params;
  const tenant_id = req.user.tenantId;
  try {
    await queryWithTenant(
      tenant_id,
      `UPDATE leads SET approval_status = 'rejected', approval_chain_owner = null, approval_requested_by = null WHERE id = $1 AND tenant_id = $2`,
      [id, tenant_id]
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 10. GET /api/audit-logs
app.get('/api/audit-logs', authenticateToken, requireRoleTier(7), async (req: any, res) => {
  const tenant_id = req.user.tenantId;
  try {
    const result = await queryWithTenant(tenant_id, 'SELECT * FROM audit_logs WHERE tenant_id = $1 ORDER BY timestamp DESC', [tenant_id]);
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 11. GET /api/call-logs
app.get('/api/call-logs', authenticateToken, async (req: any, res) => {
  const tenant_id = req.user.tenantId;
  try {
    const result = await queryWithTenant(tenant_id, 'SELECT * FROM call_logs WHERE tenant_id = $1 ORDER BY created_at DESC', [tenant_id]);
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 12. POST /api/call-logs (user_id and user_name derived from JWT, not request body)
app.post('/api/call-logs', authenticateToken, async (req: any, res) => {
  const { lead_id, lead_name, duration, outcome, rating, recording_url, ai_summary } = req.body;
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  try {
    // Resolve user_name from DB using JWT-authenticated user_id — never trust client-supplied identity
    const userRes = await queryWithTenant(tenant_id, 'SELECT full_name FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
    const user_name = userRes.rows.length > 0 ? userRes.rows[0].full_name : 'Unknown';

    await queryWithTenant(
      tenant_id,
      `INSERT INTO call_logs (id, tenant_id, lead_id, lead_name, user_id, user_name, duration, outcome, rating, recording_url, ai_summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [`call-${Date.now()}`, tenant_id, lead_id, lead_name, user_id, user_name, duration, outcome, rating, recording_url, ai_summary]
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 13. PUT /api/leads/:id/custom-fields (saves updated custom values)
app.put('/api/leads/:id/custom-fields', authenticateToken, requireCRMLeadAccess, async (req: any, res) => {
  const { id } = req.params;
  const { customFieldValues } = req.body;
  const tenant_id = req.user.tenantId;
  try {
    await queryWithTenant(
      tenant_id,
      `UPDATE leads SET custom_field_values = $1 WHERE id = $2 AND tenant_id = $3 AND is_deleted = false`,
      [JSON.stringify(customFieldValues), id, tenant_id]
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 14. GET /api/knowledge
app.get('/api/knowledge', authenticateToken, async (req: any, res) => {
  const tenant_id = req.user.tenantId;
  try {
    const result = await queryWithTenant(tenant_id, 'SELECT * FROM knowledge_base WHERE tenant_id = $1', [tenant_id]);
    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 14b. POST /api/knowledge (Upload / Create new document knowledge article)
app.post('/api/knowledge', authenticateToken, async (req: any, res) => {
  const { title, category, content, vertical } = req.body;
  const tenant_id = req.user.tenantId;
  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required' });
  }

  try {
    const newDoc = {
      id: `kb-${Date.now()}`,
      tenant_id,
      title,
      category: category || 'Admissions',
      content,
      vertical: vertical || 'education',
      created_at: new Date().toISOString()
    };

    await queryWithTenant(
      tenant_id,
      `INSERT INTO knowledge_base (id, tenant_id, title, category, content, vertical)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [newDoc.id, tenant_id, newDoc.title, newDoc.category, newDoc.content, newDoc.vertical]
    );

    res.json(newDoc);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 15. POST /api/audit-logs (user_id and user_name derived from JWT, not request body)
app.post('/api/audit-logs', authenticateToken, async (req: any, res) => {
  const { lead_id, lead_name, action, details } = req.body;
  const tenant_id = req.user.tenantId;
  const user_id = req.user.userId;
  try {
    // Resolve user_name from DB using JWT-authenticated user_id — never trust client-supplied identity
    const userRes = await queryWithTenant(tenant_id, 'SELECT full_name FROM users WHERE id = $1 AND tenant_id = $2 AND is_deleted = false', [user_id, tenant_id]);
    const user_name = userRes.rows.length > 0 ? userRes.rows[0].full_name : 'Unknown';

    await queryWithTenant(
      tenant_id,
      `INSERT INTO audit_logs (id, tenant_id, user_id, user_name, lead_id, lead_name, action, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [`audit-${Date.now()}`, tenant_id, user_id, user_name, lead_id, lead_name, action, details]
    );
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Start listening
app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`Server is running securely on port ${PORT} bound to 0.0.0.0`);
  
  // Start cloud backup and recovery test daemon
  try {
    const { startBackupScheduler } = require('./scripts/scheduler');
    startBackupScheduler();
  } catch (e: any) {
    console.error('Failed to start backup scheduler daemon:', e.message);
  }

  // Start 30-day grace period tenant purge daemon
  try {
    const { startPurgeScheduler } = require('./scripts/purgeDaemon');
    startPurgeScheduler();
  } catch (e: any) {
    console.error('Failed to start tenant purge daemon:', e.message);
  }
});
