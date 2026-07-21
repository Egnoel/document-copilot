import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateGrounding } from './validator.js';

test('flags answers that are not grounded by retrieved evidence', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'grounding-'));
    await mkdir(path.join(tempDir, 'docs'), { recursive: true });
    await writeFile(path.join(tempDir, 'docs', 'guide.md'), 'The launch schedule is next month.', 'utf8');

    const result = await validateGrounding('When is the launch schedule?', 'The release is in two years.');

    assert.equal(result.grounded, false);
    assert.ok(result.reason.length > 0);
});
