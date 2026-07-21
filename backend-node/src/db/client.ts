import dns from 'node:dns';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../config/env.js';

dns.setDefaultResultOrder('ipv4first');

const client = postgres(env.DATABASE_URL, {
    max: 10,
    ssl: env.DATABASE_URL.includes('sslmode=require') || env.DATABASE_URL.includes('ssl=true') ? 'require' : false,
});

export const db = drizzle(client);
