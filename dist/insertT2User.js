"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const pg_1 = require("pg");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const seedPool = new pg_1.Pool({
    connectionString: 'postgresql://localhost:5432/leadflow_db'
});
async function run() {
    const hash = bcryptjs_1.default.hashSync('password123', 12);
    await seedPool.query(`INSERT INTO users (id, tenant_id, full_name, employee_id, role, dob, doj, anniversary, caller_id, status, is_ojt, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (id) DO NOTHING`, [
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
    ]);
    console.log('Sarah Jenkins (CMO) inserted successfully for Tenant 2!');
    await seedPool.end();
    process.exit(0);
}
run().catch(e => {
    console.error(e);
    process.exit(1);
});
