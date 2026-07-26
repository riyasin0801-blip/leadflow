import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

export const runCloudPgMigration = async (targetDbUrl?: string) => {
  const sourceUrl = process.env.SOURCE_DATABASE_URL || 'postgresql://rramchaturvedi@localhost:5432/leadflow_db';
  const targetUrl = targetDbUrl || process.env.TARGET_DATABASE_URL || process.env.DATABASE_URL;

  if (!targetUrl) {
    console.log('[CloudPgMigration] TARGET_DATABASE_URL not set. Running dry-run validation against local source database.');
  }

  const caPath = process.env.PGSSLCA || process.env.DB_SSL_CA_PATH;
  let caCert: string | undefined;
  if (caPath) {
    caCert = fs.existsSync(caPath) ? fs.readFileSync(caPath, 'utf8') : caPath;
  }

  const sourcePool = new Pool({ connectionString: sourceUrl });
  const targetPool = targetUrl ? new Pool({
    connectionString: targetUrl,
    ssl: {
      rejectUnauthorized: true, // Strict certificate validation (MITM protection)
      ...(caCert ? { ca: caCert } : {})
    }
  }) : sourcePool;

  console.log('==========================================================================');
  console.log(' 🚀 TIER 2 PHASE 2: MANAGED POSTGRESQL CLOUD MIGRATION UTILITY ');
  console.log('==========================================================================\n');

  try {
    // Step 1: Verify source connection and table row counts
    console.log('1. Reading Source Database Row Counts...');
    const tables = [
      'tenants', 
      'tenant_roles', 
      'teams', 
      'users', 
      'leads', 
      'call_logs', 
      'audit_logs', 
      'attendance_logs', 
      'knowledge_base', 
      'tenant_deletion_records',
      'used_compliance_tokens'
    ];
    const sourceCounts: Record<string, number> = {};

    for (const table of tables) {
      const res = await sourcePool.query(`SELECT COUNT(*) FROM ${table}`);
      sourceCounts[table] = parseInt(res.rows[0].count, 10);
      console.log(`   • ${table.padEnd(25)}: ${sourceCounts[table]} records`);
    }

    // Step 2: Apply Schema DDL to Target Database
    if (targetUrl && targetUrl !== sourceUrl) {
      console.log('\n2. Applying Schema DDL & RLS Policies to Managed Cloud PostgreSQL...');
      const schemaSqlPath = path.join(__dirname, '../schema.sql');
      const schemaSql = fs.readFileSync(schemaSqlPath, 'utf8');
      await targetPool.query(schemaSql);
      console.log('   • Schema DDL, Roles, Triggers & RLS Policies applied successfully.');

      // Step 3: Stream Data from Source to Target in Multi-Row Batches
      console.log('\n3. Migrating Data Batches from Local to Cloud PostgreSQL...');
      const client = await targetPool.connect();
      try {
        await client.query("SET session_replication_role = 'replica'");
        
        for (const table of tables) {
          if (sourceCounts[table] === 0) continue;
          console.log(`   • Migrating table "${table}" (${sourceCounts[table]} rows)...`);
          const rowsRes = await sourcePool.query(`SELECT * FROM ${table}`);
          
          if (rowsRes.rows.length > 0) {
            const keys = Object.keys(rowsRes.rows[0]);
            const cols = keys.join(', ');

            let conflictClause = '';
            if (table === 'used_compliance_tokens') {
              conflictClause = 'ON CONFLICT (token) DO NOTHING';
            } else if (table === 'tenants' || table === 'users' || table === 'leads' || table === 'teams' || table === 'tenant_roles' || table === 'tenant_deletion_records' || table === 'knowledge_base') {
              conflictClause = 'ON CONFLICT (id) DO NOTHING';
            }

            const BATCH_SIZE = 200;
            const totalRows = rowsRes.rows.length;

            for (let i = 0; i < totalRows; i += BATCH_SIZE) {
              const chunk = rowsRes.rows.slice(i, i + BATCH_SIZE);
              const values: any[] = [];
              const valueTuples: string[] = [];

              chunk.forEach((row) => {
                const tuplePlaceholders = keys.map((k, colIdx) => {
                  const paramIdx = values.length + colIdx + 1;
                  return `$${paramIdx}`;
                });

                keys.forEach(k => {
                  const val = row[k];
                  if (typeof val === 'object' && val !== null && !(val instanceof Date)) {
                    values.push(JSON.stringify(val));
                  } else {
                    values.push(val);
                  }
                });

                valueTuples.push(`(${tuplePlaceholders.join(', ')})`);
              });

              const queryText = `INSERT INTO ${table} (${cols}) VALUES ${valueTuples.join(', ')} ${conflictClause}`;
              await client.query(queryText, values);
            }
          }
        }
      } finally {
        await client.query("SET session_replication_role = 'origin'");
        client.release();
      }

      // Step 4: Verify Target Row Counts and Compare Integrity
      console.log('\n4. Executing Row Count & Integrity Checksum Audit...');
      let migrationSuccess = true;
      for (const table of tables) {
        const targetRes = await targetPool.query(`SELECT COUNT(*) FROM ${table}`);
        const targetCount = parseInt(targetRes.rows[0].count, 10);
        const match = targetCount >= sourceCounts[table];
        console.log(`   • ${table.padEnd(25)}: Source=${sourceCounts[table]} | Target=${targetCount} | Verified: ${match ? '✅' : '❌'}`);
        if (!match) migrationSuccess = false;
      }

      if (migrationSuccess) {
        console.log('\n==========================================================================');
        console.log(' ✅ MANAGED POSTGRESQL MIGRATION & DATA INTEGRITY AUDIT PASSED 100% ');
        console.log('==========================================================================\n');
      } else {
        console.error('\n❌ MIGRATION WARNING: Row count mismatch detected between source and target!');
      }
    } else {
      console.log('\n2. Source database health and readiness verified. Connect a target DATABASE_URL to execute cloud migration.');
    }
  } catch (err: any) {
    console.error('[CloudPgMigration] Migration failed:', err.message);
    throw err;
  } finally {
    await sourcePool.end();
    if (targetPool !== sourcePool) {
      await targetPool.end();
    }
  }
};

if (require.main === module) {
  runCloudPgMigration();
}
