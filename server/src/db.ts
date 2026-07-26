import { Pool, PoolConfig } from 'pg';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL || 'postgresql://leadflow_app:app_password_99@localhost:5432/leadflow_db';
const isCloudDatabase = connectionString.includes('.rds.amazonaws.com') || 
                        connectionString.includes('.supabase.co') || 
                        connectionString.includes('.pooler.supabase.com') || 
                        connectionString.includes('.neon.tech') || 
                        process.env.PGSSLMODE === 'require';

let sslOptions: boolean | { rejectUnauthorized: boolean; ca?: string } = false;

if (isCloudDatabase) {
  const caPath = process.env.PGSSLCA || process.env.DB_SSL_CA_PATH;
  let caCert: string | undefined;
  if (caPath) {
    if (fs.existsSync(caPath)) {
      caCert = fs.readFileSync(caPath, 'utf8');
    } else if (caPath.includes('-----BEGIN CERTIFICATE-----')) {
      caCert = caPath;
    }
  }

  const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false';

  sslOptions = {
    rejectUnauthorized,
    ...(caCert ? { ca: caCert } : {})
  };
}

const poolConfig: PoolConfig = {
  connectionString,
  ssl: sslOptions,
  max: parseInt(process.env.DB_POOL_MAX || '20', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
};

export const pool = new Pool(poolConfig);

// Base raw query helper (enforces SET ROLE leadflow_app by default if no tenant context)
export const query = async (text: string, params?: any[]) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET ROLE leadflow_app');
    const res = await client.query(text, params);
    await client.query('COMMIT');
    return res;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Tenant Scoped Query Helper (Universal RLS Enforcement)
export const queryWithTenant = async (tenantId: string, text: string, params: any[] = []) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET ROLE leadflow_app');
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);
    const res = await client.query(text, params);
    await client.query('COMMIT');
    return res;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Auth Scoped Query Helper
export const queryAuth = async (text: string, params: any[] = []) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET ROLE leadflow_auth');
    const res = await client.query(text, params);
    await client.query('COMMIT');
    return res;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
