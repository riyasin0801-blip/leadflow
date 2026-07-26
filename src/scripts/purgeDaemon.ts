import { pool, query } from '../db';

export const runPurgeCycle = async () => {
  console.log('[PurgeDaemon] Starting scheduled check for expired offboarded tenants...');
  try {
    const expiredRes = await query(
      `SELECT id, name, deletion_scheduled_at 
       FROM tenants 
       WHERE status = 'pending_deletion' 
         AND deletion_scheduled_at < NOW() - INTERVAL '30 days'`
    );

    if (expiredRes.rows.length === 0) {
      console.log('[PurgeDaemon] No tenants eligible for hard-delete purge.');
      return;
    }

    for (const tenant of expiredRes.rows) {
      const tenantId = tenant.id;
      console.log(`[PurgeDaemon] Hard-deleting expired tenant: "${tenant.name}" (${tenantId})`);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET ROLE leadflow_app');
        // Set transaction-scoped tenant RLS context
        await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenantId]);

        // 1. Fetch tenant metadata & audit summary BEFORE deletion
        const tenantMetaRes = await client.query('SELECT * FROM tenants WHERE id = $1', [tenantId]);
        const tenantMeta = tenantMetaRes.rows[0] || {};

        const auditSummaryRes = await client.query(
          `SELECT action, user_id, user_name, details, timestamp 
           FROM audit_logs 
           WHERE tenant_id = $1 AND action IN ('TENANT_OFFBOARD_INITIATED', 'COMPLIANCE_EXPORT_GENERATED')`,
          [tenantId]
        );

        const usersCountRes = await client.query('SELECT COUNT(*) FROM users WHERE tenant_id = $1', [tenantId]);
        const leadsCountRes = await client.query('SELECT COUNT(*) FROM leads WHERE tenant_id = $1', [tenantId]);
        const callsCountRes = await client.query('SELECT COUNT(*) FROM call_logs WHERE tenant_id = $1', [tenantId]);

        const offboardEvent = auditSummaryRes.rows.find(r => r.action === 'TENANT_OFFBOARD_INITIATED');

        // 2. Insert permanent deletion certificate into tenant_deletion_records BEFORE purging
        await client.query(
          `INSERT INTO tenant_deletion_records 
           (id, tenant_id, tenant_name, admin_email, offboard_initiated_at, offboard_initiated_by, purged_at, compliance_exports_summary, final_record_counts)
           VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7, $8)`,
          [
            `delrec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            tenantId,
            tenantMeta.name || tenant.name,
            tenantMeta.admin_email || null,
            offboardEvent ? offboardEvent.timestamp : tenant.deletion_scheduled_at,
            offboardEvent ? offboardEvent.user_name : 'Super Admin',
            JSON.stringify(auditSummaryRes.rows.filter(r => r.action === 'COMPLIANCE_EXPORT_GENERATED')),
            JSON.stringify({
              users: parseInt(usersCountRes.rows[0]?.count || '0'),
              leads: parseInt(leadsCountRes.rows[0]?.count || '0'),
              callLogs: parseInt(callsCountRes.rows[0]?.count || '0')
            })
          ]
        );

        // 3. Purge tenant operational tables
        await client.query('DELETE FROM attendance_logs WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM call_logs WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM audit_logs WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM leads WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM users WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM tenant_roles WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM teams WHERE tenant_id = $1', [tenantId]);
        await client.query('DELETE FROM tenants WHERE id = $1', [tenantId]);

        await client.query('COMMIT');
        console.log(`[PurgeDaemon] Successfully generated permanent deletion certificate and purged tenant ${tenantId}.`);
      } catch (err: any) {
        await client.query('ROLLBACK');
        console.error(`[PurgeDaemon] Failed to purge tenant ${tenantId}:`, err.message);
      } finally {
        client.release();
      }
    }
  } catch (err: any) {
    console.error('[PurgeDaemon] Error during purge check:', err.message);
  }
};

export const startPurgeScheduler = () => {
  console.log('[PurgeDaemon] Initializing daily automated tenant purge daemon...');
  runPurgeCycle().catch(console.error);
  setInterval(() => {
    runPurgeCycle().catch(console.error);
  }, 24 * 60 * 60 * 1000);
};
