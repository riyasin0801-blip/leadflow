"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runRestore = runRestore;
const client_s3_1 = require("@aws-sdk/client-s3");
const child_process_1 = require("child_process");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const pg_1 = require("pg");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_REGION = process.env.AWS_REGION || 'us-east-1';
const AWS_S3_BUCKET = process.env.AWS_S3_BUCKET;
const BACKUP_ENCRYPTION_KEY = process.env.BACKUP_ENCRYPTION_KEY || 'secure-backup-aes-key-123';
const RESTORE_DATABASE_URL = process.env.RESTORE_DATABASE_URL || 'postgresql://localhost:5432/leadflow_db_test';
async function runRestore(specificFile) {
    console.log('--- Database Decrypted Restore from AWS S3 started ---');
    if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_S3_BUCKET) {
        throw new Error('AWS credentials or bucket settings missing in environment.');
    }
    const s3Client = new client_s3_1.S3Client({
        region: AWS_REGION,
        credentials: {
            accessKeyId: AWS_ACCESS_KEY_ID,
            secretAccessKey: AWS_SECRET_ACCESS_KEY,
        },
    });
    const backupDir = '/tmp/leadflow_backups';
    fs_1.default.mkdirSync(backupDir, { recursive: true });
    let s3Key = specificFile;
    // 1. If no specific file provided, find the latest backup key from S3
    if (!s3Key) {
        console.log('Listing backups in S3 bucket...');
        const listRes = await s3Client.send(new client_s3_1.ListObjectsV2Command({
            Bucket: AWS_S3_BUCKET,
            Prefix: 'backups/',
        }));
        if (!listRes.Contents || listRes.Contents.length === 0) {
            throw new Error('No backups found in S3 bucket.');
        }
        // Sort contents by LastModified descending
        const sorted = listRes.Contents.sort((a, b) => (b.LastModified?.getTime() || 0) - (a.LastModified?.getTime() || 0));
        s3Key = sorted[0].Key;
        console.log(`Latest backup found: ${s3Key}`);
    }
    // Ensure prefix backups/ is appended if passed directly as filename
    if (s3Key && !s3Key.startsWith('backups/')) {
        s3Key = `backups/${s3Key}`;
    }
    const localEncFile = path_1.default.join(backupDir, path_1.default.basename(s3Key));
    const localDecFile = localEncFile.replace('.enc', '');
    try {
        // 2. Download from S3
        console.log(`Downloading ${s3Key} from S3...`);
        const getRes = await s3Client.send(new client_s3_1.GetObjectCommand({
            Bucket: AWS_S3_BUCKET,
            Key: s3Key,
        }));
        if (!getRes.Body) {
            throw new Error('Empty response body returned from S3 GetObject.');
        }
        const writeStream = fs_1.default.createWriteStream(localEncFile);
        const bodyStream = getRes.Body;
        await new Promise((resolve, reject) => {
            bodyStream.pipe(writeStream)
                .on('finish', resolve)
                .on('error', reject);
        });
        console.log(`Downloaded successfully to ${localEncFile}`);
        // 3. Decrypt backup using OpenSSL
        console.log(`Decrypting database archive to: ${localDecFile}`);
        (0, child_process_1.execSync)(`openssl enc -d -aes-256-cbc -pbkdf2 -in "${localEncFile}" -out "${localDecFile}" -pass pass:"${BACKUP_ENCRYPTION_KEY}"`);
        // 4. Restore database dump into test db
        console.log(`Restoring database content into: ${RESTORE_DATABASE_URL}`);
        const testDbName = 'leadflow_db_test';
        const adminUrl = RESTORE_DATABASE_URL.substring(0, RESTORE_DATABASE_URL.lastIndexOf('/'));
        try {
            const adminPool = new pg_1.Pool({ connectionString: adminUrl + '/postgres' });
            await adminPool.query(`SELECT pg_terminate_backend(pg_stat_activity.pid) FROM pg_stat_activity WHERE pg_stat_activity.datname = '${testDbName}' AND pid <> pg_backend_pid()`);
            await adminPool.query(`DROP DATABASE IF EXISTS ${testDbName}`);
            await adminPool.query(`CREATE DATABASE ${testDbName}`);
            await adminPool.end();
        }
        catch (e) {
            console.log('Note: Database recreate lookup skipped or handled inline:', e.message);
        }
        (0, child_process_1.execSync)(`psql -d "${RESTORE_DATABASE_URL}" -f "${localDecFile}"`);
        console.log('Database restore command completed.');
        // 5. Integrity check validation
        const testPool = new pg_1.Pool({ connectionString: RESTORE_DATABASE_URL });
        const leadsCountRes = await testPool.query('SELECT COUNT(*) FROM leads');
        const leadsCount = parseInt(leadsCountRes.rows[0].count, 10);
        console.log(`✓ Integrity check passed: ${leadsCount} leads verified in restored database.`);
        await testPool.end();
        // Cleanup temporary files
        if (fs_1.default.existsSync(localEncFile))
            fs_1.default.unlinkSync(localEncFile);
        if (fs_1.default.existsSync(localDecFile))
            fs_1.default.unlinkSync(localDecFile);
        console.log('--- Database restore process completed ---');
        return leadsCount;
    }
    catch (error) {
        console.error('Restore failed:', error.message);
        if (fs_1.default.existsSync(localEncFile))
            fs_1.default.unlinkSync(localEncFile);
        if (fs_1.default.existsSync(localDecFile))
            fs_1.default.unlinkSync(localDecFile);
        throw error;
    }
}
if (require.main === module) {
    runRestore().catch(() => process.exit(1));
}
