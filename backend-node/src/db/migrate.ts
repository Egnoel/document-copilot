import dns from 'node:dns';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../config/env.js';

dns.setDefaultResultOrder('ipv4first');

const migrationClient = postgres(env.DATABASE_URL, {
    max: 1,
    ssl: env.DATABASE_URL.includes('sslmode=require') || env.DATABASE_URL.includes('ssl=true') ? 'require' : false,
});
const db = drizzle(migrationClient);

await migrate(db, { migrationsFolder: './drizzle' });
await migrationClient.end();
