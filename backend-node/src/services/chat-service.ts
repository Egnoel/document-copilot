import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { chatMessages, chatThreads } from '../db/schema.js';
import { generateChatReply } from '../integrations/openai.js';




export async function listThreads(userId: string) {
    return db
        .select()
        .from(chatThreads)
        .where(eq(chatThreads.userId, userId))
        .orderBy(desc(chatThreads.updatedAt));
}

export async function createThread(userId: string, title: string) {
    const threadId = randomUUID();
    await db.insert(chatThreads).values({
        id: threadId,
        userId,
        title: title || 'New chat',
    });

    return {
        id: threadId,
        title: title || 'New chat',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
}

export async function listMessages(userId: string, threadId: string) {
    const thread = await db
        .select()
        .from(chatThreads)
        .where(and(eq(chatThreads.id, threadId as unknown as string), eq(chatThreads.userId, userId as unknown as string)))
        .limit(1);

    if (thread.length === 0) {
        throw new Error('Thread not found');
    }

    return db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.threadId, threadId as unknown as string))
        .orderBy(chatMessages.sequence);
}

export async function persistUserMessage(userId: string, threadId: string, message: string) {
    const thread = await db
        .select()
        .from(chatThreads)
        .where(and(eq(chatThreads.id, threadId as unknown as string), eq(chatThreads.userId, userId as unknown as string)))
        .limit(1);

    if (thread.length === 0) {
        throw new Error('Thread not found');
    }

    const lastMessage = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.threadId, threadId))
        .orderBy(desc(chatMessages.sequence))
        .limit(1);

    const nextSequence = lastMessage.length
        ? lastMessage[0].sequence + 1
        : 0;

    await db.insert(chatMessages).values({
        id: randomUUID(),
        threadId,
        role: 'user',
        content: message,
        sequence: nextSequence,
    });
}

export async function deleteThread(userId: string, threadId: string) {
    const thread = await db
        .select()
        .from(chatThreads)
        .where(and(eq(chatThreads.id, threadId as unknown as string), eq(chatThreads.userId, userId as unknown as string)))
        .limit(1);

    if (thread.length === 0) {
        throw new Error('Thread not found');
    }

    await db.delete(chatMessages).where(eq(chatMessages.threadId, threadId as unknown as string));
    await db.delete(chatThreads).where(and(eq(chatThreads.id, threadId as unknown as string), eq(chatThreads.userId, userId as unknown as string)));
}

function chunkText(text: string, size = 32) {
    if (!text) {
        return [];
    }

    const chunks: string[] = [];
    for (let index = 0; index < text.length; index += size) {
        chunks.push(text.slice(index, index + size));
    }
    return chunks;
}

export async function streamReply(userId: string, threadId: string, message: string, write: (chunk: string) => void) {
    await persistUserMessage(userId, threadId, message);

    const reply = await generateChatReply(message);
    const lastMessage = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.threadId, threadId))
        .orderBy(desc(chatMessages.sequence))
        .limit(1);

    const nextSequence = lastMessage.length
        ? lastMessage[0].sequence + 1
        : 0;

    const assistantMessage = {
        id: randomUUID(),
        threadId,
        role: 'assistant',
        content: reply.text,
        sequence: nextSequence,
    };

    await db.insert(chatMessages).values(assistantMessage);

    const events = [
        `data: ${JSON.stringify({ type: 'start', messageId: assistantMessage.id })}\n\n`,
        ...chunkText(reply.text).map((delta) => `data: ${JSON.stringify({ type: 'text-delta', id: assistantMessage.id, delta })}\n\n`),
        `data: ${JSON.stringify({ type: 'citations', id: assistantMessage.id, citations: reply.citations })}\n\n`,
        'data: {"type":"finish"}\n\n',
    ];

    for (const event of events) {
        write(event);
    }
}
