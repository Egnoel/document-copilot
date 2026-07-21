import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { retrieveRelevantContext } from './retriever.js';

test('retrieves relevant content from markdown files', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'retriever-'));
    await mkdir(path.join(tempDir, 'docs'), { recursive: true });
    await writeFile(
        path.join(tempDir, 'docs', 'guide.md'),
        '# Product overview\n\nThe launch schedule is next month.\n\nThe release notes mention the new dashboard feature.',
        'utf8',
    );
    await writeFile(path.join(tempDir, 'README.md'), 'This repository contains a simple backend.', 'utf8');

    const results = await retrieveRelevantContext('launch schedule dashboard', { rootDir: tempDir, topK: 3 });

    assert.ok(results.length > 0);
    assert.ok(results.some((result) => result.text.toLowerCase().includes('launch')));
    assert.ok(results.some((result) => result.text.toLowerCase().includes('dashboard')));
    assert.ok(results[0].source.endsWith('guide.md'));
});
