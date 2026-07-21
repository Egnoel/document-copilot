import { retrieveRelevantContext } from '../retrieval/retriever.js';

export interface GroundingValidationResult {
    grounded: boolean;
    reason: string;
    citations: Array<Record<string, unknown>>;
}

export async function validateGrounding(question: string, answer: string) {
    const context = await retrieveRelevantContext(question);
    if (context.length === 0) {
        return {
            grounded: false,
            reason: 'No relevant context was retrieved for this question.',
            citations: [],
        };
    }

    const normalizedAnswer = answer.toLowerCase();
    const hasEvidence = context.some((item) => {
        const snippet = item.text.toLowerCase();
        return normalizedAnswer.includes(snippet.slice(0, 80)) || snippet.includes(normalizedAnswer.slice(0, 80));
    });

    return {
        grounded: hasEvidence,
        reason: hasEvidence
            ? 'The answer overlaps with retrieved evidence.'
            : 'The answer does not clearly overlap with retrieved evidence.',
        citations: context.map((item, index) => ({
            id: `${index + 1}`,
            source: item.source,
            snippet: item.text.slice(0, 180),
        })),
    };
}
