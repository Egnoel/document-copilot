import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
    },
});

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing or invalid bearer token' });
        return;
    }

    const token = authHeader.replace('Bearer ', '').trim();

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
        res.status(401).json({ error: 'Invalid or expired token' });
        return;
    }

    req.user = {
        id: data.user.id,
        email: data.user.email ?? '',
    };

    next();
}
