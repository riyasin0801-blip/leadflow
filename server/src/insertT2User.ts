import { Pool } from 'pg';
import bcrypt from 'bcryptjs';

const seedPool = new Pool({
  connectionString: 'postgresql://localhost:5432/leadflow_db'
});

async function run() {
  const hash = bcrypt.hashSync('password123', 12);
  await seedPool.query(
    `INSERT INTO users (id, tenant_id, full_name, employee_id, role, dob, doj, anniversary, caller_id, status, is_ojt, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (id) DO NOTHING`,
    [
      'user-t2-ceo',
      'tenant-2',
      'Sarah Jenkins (CMO)',
      'EMP-T2-01',
      't2-role-ceo',
      '1985-05-15',
      '2022-01-01',
      '2022-01-01',
      '+919999900010',
      'active',
      false,
      hash
    ]
  );
  console.log('Sarah Jenkins (CMO) inserted successfully for Tenant 2!');
  await seedPool.end();
  process.exit(0);
}

run().catch(e => {
  console.error(e);
  process.exit(1);
});
