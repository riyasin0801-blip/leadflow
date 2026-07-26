"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.queryWithTenant = exports.query = exports.pool = void 0;
const pg_1 = require("pg");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
exports.pool = new pg_1.Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://leadflow_app:app_password_99@localhost:5432/leadflow_db'
});
const query = (text, params) => exports.pool.query(text, params);
exports.query = query;
const queryWithTenant = async (tenantId, text, params = []) => {
    const client = await exports.pool.connect();
    try {
        await client.query('BEGIN');
        await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);
        const res = await client.query(text, params);
        await client.query('COMMIT');
        return res;
    }
    catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
    finally {
        client.release();
    }
};
exports.queryWithTenant = queryWithTenant;
