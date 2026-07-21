import OpenAI from 'openai';
import { env } from '../config/env.js';
import { validateGrounding } from '../grounding/validator.js';
import { retrieveRelevantContext } from '../retrieval/retriever.js';
import { generateDemoReply } from '../services/demo-chat.js';

export const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

export interface ChatReply {
    text: string;
    citations: Array<Record<string, unknown>>;
}

export async function generateChatReply(message: string): Promise<ChatReply> {
    if (env.DEMO_MODE) {
        return generateDemoReply(message);
    }
    const context = await retrieveRelevantContext(message);
    const contextText = context
        .map((item, index) => `[${index + 1}] ${item.source}\n${item.text}`)
        .join('\n\n');

    const response = await openai.responses.create({
        model: env.OPENAI_CHAT_MODEL,
        input: [
            {
                role: 'system',
                content: 'You answer using the supplied context. If the context does not contain an answer, say so clearly.',
            },
            {
                role: 'user',
                content: `Question: ${message}\n\nContext:\n${contextText || 'No relevant context was found.'}`,
            },
        ],
    });

    const text = response.output_text ?? '';
    const grounding = await validateGrounding(message, text);

    const groundedText = grounding.grounded ? text : `I could not find enough grounded evidence to answer this confidently.\n\n${text}`;

    return {
        text: groundedText,
        citations: grounding.citations,
    };
}
