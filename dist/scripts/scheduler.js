"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startBackupScheduler = startBackupScheduler;
exports.runScheduledAudit = runScheduledAudit;
const backupS3_1 = require("./backupS3");
const restoreS3_1 = require("./restoreS3");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const healthLogPath = path_1.default.join(__dirname, '../../backup_health_log.json');
async function runScheduledAudit() {
    console.log(`[Scheduler] Starting scheduled Backup & Restore recovery audit: ${new Date().toISOString()}`);
    const startTime = Date.now();
    const entry = {
        timestamp: new Date().toISOString(),
        backupSuccess: false,
    };
    try {
        // 1. Run Backup
        const backupStart = Date.now();
        const backupFile = await (0, backupS3_1.runBackup)();
        entry.backupSuccess = true;
        entry.backupFile = path_1.default.basename(backupFile);
        entry.backupDurationMs = Date.now() - backupStart;
        // 2. Run Restore Recovery Test
        const restoreStart = Date.now();
        const leadsCount = await (0, restoreS3_1.runRestore)(entry.backupFile);
        entry.restoreSuccess = true;
        entry.verifiedLeadsCount = leadsCount;
        entry.restoreDurationMs = Date.now() - restoreStart;
        console.log('[Scheduler] Daily automated database disaster recovery audit completed successfully!');
    }
    catch (error) {
        console.error('[Scheduler] disaster recovery audit failed:', error.message);
        entry.error = error.message;
    }
    // 3. Write to health log file
    try {
        let logs = [];
        if (fs_1.default.existsSync(healthLogPath)) {
            logs = JSON.parse(fs_1.default.readFileSync(healthLogPath, 'utf8'));
        }
        logs.push(entry);
        // Keep only the last 30 entries
        if (logs.length > 30)
            logs.shift();
        fs_1.default.writeFileSync(healthLogPath, JSON.stringify(logs, null, 2));
    }
    catch (e) {
        console.error('Failed to write backup health logs:', e.message);
    }
}
// Set interval to run once every 24 hours
const INTERVAL_24H = 24 * 60 * 60 * 1000;
function startBackupScheduler() {
    console.log('[Scheduler] Backup and Recovery testing daemon initialized (Interval: 24h).');
    // Also run immediately on server startup to confirm health
    setTimeout(() => {
        runScheduledAudit().catch(() => { });
    }, 10000); // Wait 10s for DB startup context
    setInterval(() => {
        runScheduledAudit().catch(() => { });
    }, INTERVAL_24H);
}
if (require.main === module) {
    runScheduledAudit().catch(() => process.exit(1));
}
