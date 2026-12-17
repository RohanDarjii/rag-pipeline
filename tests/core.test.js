import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadDocument } from '../src/ingestion/documentloader.js';
import { chunkDocument } from '../src/ingestion/chunking.js';
import { embedTexts } from '../src/embeddings/dense.embedding.js';
import { sparseVector } from '../src/embeddings/sparse.embedding.js';
import { assertSparse } from '../src/utils/validators.js';
import { validateCollection, ensureCollection } from '../src/vectorstore/collection.js';
import { pointId, upsertChunks } from '../src/vectorstore/vectorstore.js';
import { denseSearch } from '../src/retrieval/dense.search.js';
import { sparseSearch } from '../src/retrieval/sparse.search.js';
import { hybridSearch } from '../src/retrieval/hybrid.search.js';
import { fuseRrf } from '../src/retrieval/fusion.js';
import { buildContext } from '../src/generation/context.builder.js';
import { generateAnswer } from '../src/generation/gemini.js';
import { ask } from '../src/pipelines/rag.pipeline.js';
const dense = Array(4096).fill(0.1);
const schema = { config: { params: { vectors: { dense: { size: 4096, distance: 'Cosine' } }, sparse_vectors: { sparse: { modifier: 'idf' } } } } };
test('loader validates TXT, empty files, and extensions', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rag-test-'));
  const path = join(dir, 'a.txt'); await writeFile(path, 'Hello');
  assert.equal((await loadDocument(path)).text, 'Hello');
  await writeFile(path, '  '); await assert.rejects(loadDocument(path), /Empty/);
  await assert.rejects(loadDocument(join(dir, 'a.pdf')), /Unsupported/);
});
test('chunker preserves paragraphs and bounded overlap', () => {
  const chunks = chunkDocument('a b c d e\n\nf g', { chunkSize: 3, overlap: 1, documentId: 'd', source: 's' });
  assert.deepEqual(chunks.map(c => c.text), ['a b c', 'c d e', 'f g']);
  assert.equal(chunks[0].metadata.totalChunks, 3);
  assert.notEqual(chunks[0].metadata.contentHash, chunks[1].metadata.contentHash);
  assert.throws(() => chunkDocument('a', { chunkSize: 2, overlap: 2 }), /Invalid/);
});
test('dense batches validate all returned vectors', async () => {
  let calls = 0;
  const client = { embed: async ({ input }) => { calls++; return { embeddings: input.map(() => dense) }; } };
  assert.equal((await embedTexts(['a','b','c'], { client, batchSize: 2 })).length, 3);
  assert.equal(calls, 2);
  await assert.rejects(embedTexts(['a'], { client: { embed: async () => ({ embeddings: [[NaN]] }) } }), /Invalid dense/);
});
test('sparse hashing is deterministic and validated', () => {
  const a = sparseVector('Qdrant Qdrant 4096');
  assert.deepEqual(a, sparseVector('qdrant qdrant 4096'));
  assert.deepEqual([...a.values].sort((x,y) => x-y), [1,2]);
  assertSparse(a);
  assert.throws(() => assertSparse({ indices: [1,1], values: [1,2] }), /Invalid sparse/);
});
test('collection validates dimension, metric and IDF', async () => {
  assert.equal(validateCollection(schema), true);
  assert.throws(() => validateCollection({ config: { params: { ...schema.config.params, vectors: { dense: { size: 1024, distance: 'Cosine' } } } } }), /mismatch/);
  let created = 0;
  const client = { getCollections: async () => ({ collections: [] }), createCollection: async () => { created++; }, getCollection: async () => schema };
  await ensureCollection({ client, create: true }); assert.equal(created, 1);
});
test('upsert uses stable IDs and skips unchanged chunks', async () => {
  const chunk = { text: 'hello world', metadata: { documentId: 'd', chunkId: 'd:0', source: 's', contentHash: 'h' } };
  let upserts = 0;
  const client = { upsert: async () => { upserts++; }, setPayload: async () => {} };
  await upsertChunks([chunk], [dense], { client }); assert.equal(upserts, 1);
  const existing = [{ id: pointId('d:0'), payload: { text: chunk.text, contentHash: 'h', active: true, embeddingModel: 'qwen3-embedding:8b' } }];
  const result = await upsertChunks([chunk], [dense], { client, existing });
  assert.equal(result.unchanged, 1); assert.equal(upserts, 1);
});
test('independent search modes use named fields', async () => {
  const calls = [];
  const client = { query: async (_, request) => { calls.push(request); return { points: [{ id: 1, payload: { text: 'hello', source: 'x' }, score: .8 }] }; } };
  assert.equal((await denseSearch(dense, { client }))[0].text, 'hello');
  assert.equal((await sparseSearch(sparseVector('hello'), { client }))[0].id, 1);
  assert.equal(calls[0].using, 'dense'); assert.equal(calls[1].using, 'sparse');
});
test('RRF deduplicates and hybrid has a JS fallback', async () => {
  const a = { id: 1, text: 'a', score: .1 }, b = { id: 2, text: 'b', score: .9 };
  assert.equal(fuseRrf([[a,b],[b,a]], { topK: 2 }).length, 2);
  const client = { query: async (_, request) => {
    if (request.prefetch) throw new Error('fusion unsupported');
    return { points: request.using === 'dense' ? [a,b].map(x => ({ id: x.id, payload: { text: x.text }, score: x.score })) : [b,a].map(x => ({ id: x.id, payload: { text: x.text }, score: x.score })) };
  } };
  assert.equal((await hybridSearch(dense, sparseVector('a'), { client })).length, 2);
});
test('context removes duplicates and respects budget', () => {
  const rows = [{ id: 1, text: 'Alpha', metadata: { source: 'a', chunkId: 'c1' } }, { id: 2, text: 'Alpha', metadata: { source: 'b' } }];
  const result = buildContext(rows, { maxChars: 100 });
  assert.equal(result.sources.length, 1); assert.match(result.context, /\[Source 1\]/);
  assert.ok(result.context.length <= 100);
});
test('Gemini handles responses and failures with a mock', async () => {
  const client = { models: { generateContent: async () => ({ text: 'Answer [Source 1]' }) } };
  assert.equal(await generateAnswer('q', 'ctx', { client, model: 'mock' }), 'Answer [Source 1]');
  await assert.rejects(generateAnswer('q', 'ctx', { client: { models: { generateContent: async () => ({ text: '' }) } }, model: 'mock' }), /empty response/);
});
test('Gemini retries a transient deadline error within the configured bound', async () => {
  let attempts = 0;
  const client = { models: { generateContent: async () => {
    if (++attempts === 1) throw Object.assign(new Error('Deadline exceeded'), { status: 504 });
    return { text: 'Recovered' };
  } } };
  assert.equal(await generateAnswer('q', 'ctx', { client, model: 'mock', retries: 1 }), 'Recovered');
  assert.equal(attempts, 2);
});
test('end-to-end RAG with mocked services', async () => {
  const result = await ask('What?', { mode: 'dense', deps: {
    ensureCollection: async () => {}, embedQuery: async () => dense,
    denseSearch: async () => [{ id: 1, text: 'It is blue.', metadata: { source: 'sample.txt', chunkId: 'c1' }, score: .9 }],
    generateAnswer: async () => 'Blue [Source 1]'
  } });
  assert.equal(result.answer, 'Blue [Source 1]'); assert.equal(result.sources.length, 1);
  assert.equal(result.retrievalMode, 'dense');
  assert.equal(result.generationProvider, 'gemini');
  assert.equal(result.fallbackUsed, false);
});
test('ingestion validates collection first and skips unchanged chunks', async () => {
  const { ingest } = await import('../src/ingestion/ingestion.pipeline.js');
  const { documentIdFor } = await import('../src/ingestion/chunking.js');
  const path = '/tmp/ingest-test.txt', text = 'hello world';
  const documentId = documentIdFor(path);
  const [chunk] = chunkDocument(text, { documentId, source: 'ingest-test.txt' });
  const existing = [{ id: pointId(chunk.metadata.chunkId), payload: { text, ...chunk.metadata, embeddingModel: 'qwen3-embedding:8b', active: true } }];
  let embedded = false, upserted = false, validated = false;
  const result = await ingest(path, { qdrant: { setPayload: async () => {} },
    loadDocument: async () => ({ path, text, source: 'ingest-test.txt' }),
    ensureCollection: async () => { validated = true; },
    listDocumentPoints: async () => { assert.equal(validated, true); return existing; },
    embedTexts: async () => { embedded = true; return [dense]; },
    upsertChunks: async () => { upserted = true; }
  });
  assert.equal(result.embedded, 0); assert.equal(embedded, false); assert.equal(upserted, false);
});
test('legacy point metadata is upgraded without regenerating vectors', async () => {
  const { ingest } = await import('../src/ingestion/ingestion.pipeline.js');
  const path = '/tmp/legacy-test.txt', text = 'hello world';
  const updates = [];
  const result = await ingest(path, { qdrant: { setPayload: async (_, request) => updates.push(request) },
    loadDocument: async () => ({ path, text, source: 'legacy-test.txt' }),
    ensureCollection: async () => {},
    listDocumentPoints: async () => [{ id: 7, payload: { text, source: 'legacy-test.txt' } }],
    embedTexts: async () => { throw new Error('must not embed unchanged legacy text'); }
  });
  assert.equal(result.embedded, 0); assert.equal(result.metadataUpdated, 1);
  assert.equal(updates[0].points[0], 7);
  assert.equal(updates[0].payload.totalChunks, 1);
});
test('Ollama generation uses grounded chat messages', async () => {
  const { generateLocalAnswer } = await import('../src/generation/ollama.js');
  let request;
  const client = { chat: async value => { request = value; return { message: { content: '  Local answer [Source 1]  ' } }; } };
  assert.equal(await generateLocalAnswer('Question?', '[Source 1] Evidence', { client }), 'Local answer [Source 1]');
  assert.equal(request.model, 'qwen3.5:9b');
  assert.equal(request.think, false);
  assert.equal(request.messages[0].role, 'system');
  assert.match(request.messages[1].content, /Evidence/);
});
test('RAG falls back to Ollama when Gemini fails', async () => {
  const result = await ask('What?', { mode: 'sparse', deps: {
    ensureCollection: async () => {},
    sparseSearch: async () => [{ id: 1, text: 'It is blue.', metadata: { source: 'sample.txt', chunkId: 'c1' }, score: .9 }],
    generateAnswer: async () => { throw new Error('Gemini deadline exceeded'); },
    generateLocalAnswer: async () => 'Blue [Source 1]'
  } });
  assert.equal(result.answer, 'Blue [Source 1]');
  assert.equal(result.generationProvider, 'ollama');
  assert.equal(result.fallbackUsed, true);
});
