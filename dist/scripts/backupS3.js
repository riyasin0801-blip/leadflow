"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runBackup = runBackup;
const client_s3_1 = require("@aws-sdk/client-s3");
const child_process_1 = require("child_process");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_REGION = process.env.AWS_REGION || 'us-east-1';
const AWS_S3_BUCKET = process.env.AWS_S3_BUCKET;
const BACKUP_ENCRYPTION_KEY = process.env.BACKUP_ENCRYPTION_KEY || 'secure-backup-aes-key-123';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://localhost:5432/leadflow_db';
async function runBackup() {
    console.log('--- Database Encrypted Backup to AWS S3 started ---');
    if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_S3_BUCKET) {
        console.error('ERROR: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, or AWS_S3_BUCKET is not set in environment.');
        console.error('Backup script will continue generating encrypted backup locally but will skip S3 upload.');
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = '/tmp/leadflow_backups';
    fs_1.default.mkdirSync(backupDir, { recursive: true });
    const rawFile = path_1.default.join(backupDir, `leadflow_${timestamp}.sql`);
    const encFile = `${rawFile}.enc`;
    try {
        // 1. Run pg_dump
        console.log(`Generating database dump: ${rawFile}`);
        (0, child_process_1.execSync)(`pg_dump -d "${DATABASE_URL}" -F p -f "${rawFile}"`);
        // 2. Encrypt dump using OpenSSL (AES-256-CBC with PBKDF2)
        console.log(`Encrypting backup file with AES-256-CBC: ${encFile}`);
        (0, child_process_1.execSync)(`openssl enc -aes-256-cbc -salt -pbkdf2 -in "${rawFile}" -out "${encFile}" -pass pass:"${BACKUP_ENCRYPTION_KEY}"`);
        // Clean up unencrypted local copy immediately
        if (fs_1.default.existsSync(rawFile)) {
            fs_1.default.unlinkSync(rawFile);
        }
        console.log('Backup encrypted successfully.');
        // 3. Upload to AWS S3 if credentials are provided
        if (AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY && AWS_S3_BUCKET) {
            console.log(`Uploading encrypted archive to S3 bucket "${AWS_S3_BUCKET}"...`);
            const s3Client = new client_s3_1.S3Client({
                region: AWS_REGION,
                credentials: {
                    accessKeyId: AWS_ACCESS_KEY_ID,
                    secretAccessKey: AWS_SECRET_ACCESS_KEY,
                },
            });
            const fileStream = fs_1.default.createReadStream(encFile);
            const fileName = path_1.default.basename(encFile);
            await s3Client.send(new client_s3_1.PutObjectCommand({
                Bucket: AWS_S3_BUCKET,
                Key: `backups/${fileName}`,
                Body: fileStream,
            }));
            console.log(`✓ Upload completed! Backup stored as backups/${fileName}`);
        }
        else {
            console.log('Skipping cloud upload (AWS credentials missing). Encrypted backup retained locally.');
        }
        console.log('--- Database backup process completed ---');
        return encFile;
    }
    catch (error) {
        console.error('Backup failed:', error.message);
        if (fs_1.default.existsSync(rawFile))
            fs_1.default.unlinkSync(rawFile);
        throw error;
    }
}
if (require.main === module) {
    runBackup().catch(() => process.exit(1));
}
