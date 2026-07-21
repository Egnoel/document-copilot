import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
    PORT: z.coerce.number().default(3000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DEMO_MODE: z.coerce.boolean().default(false),
    ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
    SUPABASE_URL: z.string().url(),
    SUPABASE_SECRET_KEY: z.string().min(1),
    SUPABASE_JWKS_URL: z.string().default(''),
    SUPABASE_PUBLISHABLE_KEY: z.string().default(''),
    DATABASE_URL: z.string().default(''),
    OPENAI_API_KEY: z.string().default(''),
    OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
    OPENAI_EMBEDDING_DIMENSIONS: z.coerce.number().default(1536),
    OPENAI_CHAT_MODEL: z.string().default('gpt-5.5'),
    OPENAI_GROUNDING_MODEL: z.string().default('gpt-4.1-mini'),
    OPENAI_AGENT_REQUEST_LIMIT: z.coerce.number().default(20),
});

export const env = envSchema.parse(process.env);
