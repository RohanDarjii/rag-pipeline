import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureCollection } from '../src/vectorstore/collection.js';
import { checkOllama } from '../config/ollama.js';
import { retrieve } from '../src/pipelines/rag.pipeline.js';
const live = process.env.RUN_LIVE_TESTS === '1';
test('live Ollama and Qdrant integration', { skip: !live }, async () => {
  await checkOllama();
  await ensureCollection();
  const result = await retrieve('Virat Kohli Test debut', { mode: 'hybrid' });
  assert.ok(result.results.length > 0);
});
