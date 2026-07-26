import { runBackup } from './backupS3';
import { runRestore } from './restoreS3';
import fs from 'fs';
import path from 'path';

const healthLogPath = path.join(__dirname, '../../backup_health_log.json');

interface HealthLogEntry {
  timestamp: string;
  backupSuccess: boolean;
  backupFile?: string;
  backupDurationMs?: number;
  restoreSuccess?: boolean;
  verifiedLeadsCount?: number;
  restoreDurationMs?: number;
  error?: string;
}

async function runScheduledAudit() {
  console.log(`[Scheduler] Starting scheduled Backup & Restore recovery audit: ${new Date().toISOString()}`);
  const startTime = Date.now();
  const entry: HealthLogEntry = {
    timestamp: new Date().toISOString(),
    backupSuccess: false,
  };

  try {
    // 1. Run Backup
    const backupStart = Date.now();
    const backupFile = await runBackup();
    entry.backupSuccess = true;
    entry.backupFile = path.basename(backupFile);
    entry.backupDurationMs = Date.now() - backupStart;

    // 2. Run Restore Recovery Test
    const restoreStart = Date.now();
    const leadsCount = await runRestore(entry.backupFile);
    entry.restoreSuccess = true;
    entry.verifiedLeadsCount = leadsCount;
    entry.restoreDurationMs = Date.now() - restoreStart;

    console.log('[Scheduler] Daily automated database disaster recovery audit completed successfully!');
  } catch (error: any) {
    console.error('[Scheduler] disaster recovery audit failed:', error.message);
    entry.error = error.message;
  }

  // 3. Write to health log file
  try {
    let logs: HealthLogEntry[] = [];
    if (fs.existsSync(healthLogPath)) {
      logs = JSON.parse(fs.readFileSync(healthLogPath, 'utf8'));
    }
    logs.push(entry);
    // Keep only the last 30 entries
    if (logs.length > 30) logs.shift();
    fs.writeFileSync(healthLogPath, JSON.stringify(logs, null, 2));
  } catch (e: any) {
    console.error('Failed to write backup health logs:', e.message);
  }
}

// Set interval to run once every 24 hours
const INTERVAL_24H = 24 * 60 * 60 * 1000;
function startBackupScheduler() {
  console.log('[Scheduler] Backup and Recovery testing daemon initialized (Interval: 24h).');
  // Also run immediately on server startup to confirm health
  setTimeout(() => {
    runScheduledAudit().catch(() => {});
  }, 10000); // Wait 10s for DB startup context

  setInterval(() => {
    runScheduledAudit().catch(() => {});
  }, INTERVAL_24H);
}

if (require.main === module) {
  runScheduledAudit().catch(() => process.exit(1));
}

export { startBackupScheduler, runScheduledAudit };
