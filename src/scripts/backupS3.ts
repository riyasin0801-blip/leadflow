import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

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
  fs.mkdirSync(backupDir, { recursive: true });
  
  const rawFile = path.join(backupDir, `leadflow_${timestamp}.sql`);
  const encFile = `${rawFile}.enc`;

  try {
    // 1. Run pg_dump
    console.log(`Generating database dump: ${rawFile}`);
    execSync(`pg_dump -d "${DATABASE_URL}" -F p -f "${rawFile}"`);

    // 2. Encrypt dump using OpenSSL (AES-256-CBC with PBKDF2)
    console.log(`Encrypting backup file with AES-256-CBC: ${encFile}`);
    execSync(`openssl enc -aes-256-cbc -salt -pbkdf2 -in "${rawFile}" -out "${encFile}" -pass pass:"${BACKUP_ENCRYPTION_KEY}"`);
    
    // Clean up unencrypted local copy immediately
    if (fs.existsSync(rawFile)) {
      fs.unlinkSync(rawFile);
    }

    console.log('Backup encrypted successfully.');

    // 3. Upload to AWS S3 if credentials are provided
    if (AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY && AWS_S3_BUCKET) {
      console.log(`Uploading encrypted archive to S3 bucket "${AWS_S3_BUCKET}"...`);
      const s3Client = new S3Client({
        region: AWS_REGION,
        credentials: {
          accessKeyId: AWS_ACCESS_KEY_ID,
          secretAccessKey: AWS_SECRET_ACCESS_KEY,
        },
      });

      const fileStream = fs.createReadStream(encFile);
      const fileName = path.basename(encFile);

      await s3Client.send(
        new PutObjectCommand({
          Bucket: AWS_S3_BUCKET,
          Key: `backups/${fileName}`,
          Body: fileStream,
        })
      );
      console.log(`✓ Upload completed! Backup stored as backups/${fileName}`);
    } else {
      console.log('Skipping cloud upload (AWS credentials missing). Encrypted backup retained locally.');
    }
    
    console.log('--- Database backup process completed ---');
    return encFile;
  } catch (error: any) {
    console.error('Backup failed:', error.message);
    if (fs.existsSync(rawFile)) fs.unlinkSync(rawFile);
    throw error;
  }
}

if (require.main === module) {
  runBackup().catch(() => process.exit(1));
}

export { runBackup };
