"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const pg_1 = require("pg");
const crypto_1 = require("./utils/crypto");
const seedPool = new pg_1.Pool({
    connectionString: 'postgresql://localhost:5432/leadflow_db'
});
async function seedLarge() {
    console.log('Seeding 10,000 realistic lead records into leadflow_db. Please wait...');
    const firstNames = ['Aarav', 'Vihaan', 'Vivaan', 'Ananya', 'Diya', 'Kabir', 'Ishaan', 'Aanya', 'Saanvi', 'Aditya', 'Rahul', 'Priya', 'Rohan', 'Sneha', 'Vikram', 'Amit', 'Neha', 'Arjun', 'Meera', 'Karan'];
    const lastNames = ['Sharma', 'Verma', 'Gupta', 'Patel', 'Singh', 'Kumar', 'Joshi', 'Mehta', 'Shah', 'Rao', 'Nair', 'Choudhury', 'Reddy', 'Pillai', 'Deshmukh', 'Kulkarni', 'Jadhav', 'Bose', 'Mukherjee', 'Sen'];
    const verticals = ['education', 'healthcare', 'realestate', 'finance'];
    const sources = ['Google Adwords', 'Facebook Marketing', 'Organic Search', 'Website Form', 'Direct Referral', 'Instagram Ad'];
    const statuses = ['new_unclaimed', 'claimed_p1', 'claimed_p2', 'converted', 'deadpool'];
    const batchSize = 1000;
    const totalLeads = 10000;
    for (let batch = 0; batch < totalLeads / batchSize; batch++) {
        const values = [];
        let queryText = 'INSERT INTO leads (id, tenant_id, name, email, phone, status, priority, vertical, source, is_blurred, created_at, last_activity_at) VALUES ';
        let paramIndex = 1;
        for (let i = 0; i < batchSize; i++) {
            const idx = batch * batchSize + i;
            const fn = firstNames[Math.floor(Math.random() * firstNames.length)];
            const ln = lastNames[Math.floor(Math.random() * lastNames.length)];
            const name = `${fn} ${ln}`;
            const email = (0, crypto_1.encryptField)(`${fn.toLowerCase()}.${ln.toLowerCase()}.${idx}@edu-leadflow.in`);
            const phone = (0, crypto_1.encryptField)(`+91${9000000000 + Math.floor(Math.random() * 999999999)}`);
            const status = statuses[Math.floor(Math.random() * statuses.length)];
            const vertical = verticals[Math.floor(Math.random() * verticals.length)];
            const source = sources[Math.floor(Math.random() * sources.length)];
            const priority = i % 5 === 0 ? 'high' : i % 3 === 0 ? 'low' : 'medium';
            const id = `lead-large-${idx}`;
            const tenantId = idx % 2 === 0 ? 'tenant-1' : 'tenant-2';
            if (i > 0)
                queryText += ', ';
            queryText += `($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4}, $${paramIndex + 5}, $${paramIndex + 6}, $${paramIndex + 7}, $${paramIndex + 8}, false, NOW(), NOW())`;
            values.push(id, tenantId, name, email, phone, status, priority, vertical, source);
            paramIndex += 9;
        }
        await seedPool.query(queryText, values);
        console.log(`✓ Inserted batch ${batch + 1}/${totalLeads / batchSize} (Leads: ${batch * batchSize + batchSize})`);
    }
    const countRes = await seedPool.query('SELECT COUNT(*) FROM leads');
    console.log(`Database seeding completed! Total leads in database: ${countRes.rows[0].count}`);
    await seedPool.end();
    process.exit(0);
}
seedLarge().catch(e => {
    console.error('Seeding failed:', e.message);
    process.exit(1);
});
