import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

export interface RetrievalResult {
    source: string;
    text: string;
    score: number;
}

function normalize(text: string) {
    return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function scoreText(query: string, text: string) {
    const normalizedQuery = normalize(query);
    const normalizedText = normalize(text);
    const queryWords = normalizedQuery.split(' ').filter(Boolean);
    const textWords = normalizedText.split(' ');

    let score = 0;
    for (const word of queryWords) {
        if (textWords.includes(word)) {
            score += 1;
        }
    }
    return score;
}

async function collectMarkdownFiles(rootDir: string): Promise<string[]> {
    const entries = await readdir(rootDir, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
        const fullPath = path.join(rootDir, entry.name);
        if (entry.isDirectory()) {
            files.push(...(await collectMarkdownFiles(fullPath)));
            continue;
        }

        if (entry.isFile() && /\.(md|txt)$/i.test(entry.name)) {
            files.push(fullPath);
        }
    }

    return files;
}

export async function retrieveRelevantContext(query: string, options?: { rootDir?: string; topK?: number }) {
    const topK = options?.topK ?? 5;
    const roots = [] as string[];

    if (options?.rootDir) {
        roots.push(options.rootDir);
    } else {
        const candidates = [
            path.resolve(process.cwd(), 'data'),
            path.resolve(process.cwd(), '..', 'data'),
            path.resolve(process.cwd(), '..', '..', 'data'),
        ];

        for (const candidate of candidates) {
            if (existsSync(candidate)) {
                roots.push(candidate);
            }
        }
    }

    if (roots.length === 0) {
        return [];
    }

    const results: RetrievalResult[] = [];

    for (const rootDir of roots) {
        const files = await collectMarkdownFiles(rootDir);
        for (const file of files) {
            const content = await readFile(file, 'utf8');
            const score = scoreText(query, content);
            if (score > 0) {
                results.push({ source: path.relative(rootDir, file) || path.basename(file), text: content.slice(0, 800), score });
            }
        }
    }

    return results.sort((a, b) => b.score - a.score).slice(0, topK);
}
