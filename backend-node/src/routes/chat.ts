import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import {
    createThread,
    deleteThread,
    listMessages,
    listThreads,
    streamReply,
} from '../services/chat-service.js';

const router = Router();

router.get('/threads', authMiddleware, async (req, res) => {
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const threads = await listThreads(userId);
    res.json({ threads });
});

router.post('/threads', authMiddleware, async (req, res) => {
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const thread = await createThread(userId, req.body?.title);
    res.status(201).json(thread);
});

router.get('/threads/:threadId/messages', authMiddleware, async (req, res) => {
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const threadId = Array.isArray(req.params.threadId) ? req.params.threadId[0] : req.params.threadId;

    try {
        const messages = await listMessages(userId, threadId);
        res.json({ messages });
    } catch (error) {
        res.status(404).json({ error: 'Thread not found' });
    }
});

router.delete('/threads/:threadId', authMiddleware, async (req, res) => {
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const threadId = Array.isArray(req.params.threadId) ? req.params.threadId[0] : req.params.threadId;

    try {
        await deleteThread(userId, threadId);
        res.status(204).send();
    } catch (error) {
        res.status(404).json({ error: 'Thread not found' });
    }
});

router.post('/stream', authMiddleware, async (req, res) => {
    console.log(req.body)
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const threadId = typeof req.body?.threadId === 'string' ? req.body.threadId : null;
    const messages = req.body?.messages;

    const lastMessage = Array.isArray(messages)
        ? messages[messages.length - 1]
        : null;

    const message =
        lastMessage?.parts
            ?.filter((part: any) => part.type === 'text')
            .map((part: any) => part.text)
            .join('') ?? '';

    if (!threadId) {
        res.status(400).json({ error: 'threadId is required' });
        return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
        await streamReply(userId, threadId, message, (chunk) => res.write(chunk));
    } catch (error) {
        res.write(
            `data: ${JSON.stringify({
                type: 'error',
                errorText: error instanceof Error ? error.message : 'Unknown error'
            })}\n\n`
        );
    } finally {
        res.end();
    }
});

export default router;
