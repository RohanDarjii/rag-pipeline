import { settings } from '../../config/env.js';
import { qdrant } from '../../config/qdrant.js';
import { checkOllama } from '../../config/ollama.js';
import { ensureCollection } from '../vectorstore/collection.js';
import { listDocumentPoints, upsertChunks } from '../vectorstore/vectorstore.js';
import { embedTexts } from '../embeddings/dense.embedding.js';
import { loadDocument, DEFAULT_DOCUMENT } from './documentloader.js';
import { chunkDocument, documentIdFor } from './chunking.js';
import { log } from '../utils/logger.js';
export async function ingest(path = DEFAULT_DOCUMENT, deps = {}) {
  const started = performance.now();
  const client = deps.qdrant || qdrant;
  const doc = await (deps.loadDocument || loadDocument)(path);
  const documentId = documentIdFor(doc.path);
  const chunks = chunkDocument(doc.text, { chunkSize: settings.chunkSize, overlap: settings.chunkOverlap, documentId, source: doc.source });
  if (!chunks.length) throw new Error('Document produced no chunks');
  await (deps.ensureCollection || ensureCollection)({ client, create: true });
  const existing = await (deps.listDocumentPoints || listDocumentPoints)({ client, documentId, source: doc.source, includeLegacy: doc.path === DEFAULT_DOCUMENT });
  const otherModel = existing.find(p => p.payload?.embeddingModel && p.payload.embeddingModel !== settings.embeddingModel);
  if (otherModel) throw new Error(`Existing document uses embedding model ${otherModel.payload.embeddingModel}; configured model is ${settings.embeddingModel}`);
  const byChunkId = new Map(existing.filter(p => p.payload?.chunkId).map(p => [p.payload.chunkId, p]));
  const legacyByText = new Map(existing.filter(p => !p.payload?.chunkId).map(p => [p.payload.text, p]));
  const used = new Set();
  const pending = [];
  const metadataUpdates = [];
  for (const chunk of chunks) {
    let old = byChunkId.get(chunk.metadata.chunkId) || legacyByText.get(chunk.text);
    if (old && used.has(String(old.id))) old = undefined;
    if (old) {
      chunk.metadata.existingPointId = old.id;
      used.add(String(old.id));
    }
    if (old?.payload?.text === chunk.text) {
      const { existingPointId, ...metadata } = chunk.metadata;
      if (Object.entries(metadata).some(([key, value]) => old.payload?.[key] !== value) || old.payload?.embeddingModel !== settings.embeddingModel || old.payload?.active !== true) {
        metadataUpdates.push({ id: old.id, payload: { ...metadata, embeddingModel: settings.embeddingModel, active: true } });
      }
      continue;
    }
    pending.push(chunk);
  }
  if (pending.length) await (deps.checkOllama || checkOllama)(deps.ollama);
  const embeddingStarted = performance.now();
  const embeddings = pending.length ? await (deps.embedTexts || embedTexts)(pending.map(c => c.text), { client: deps.ollama }) : [];
  const embeddingTimeMs = Math.round(performance.now() - embeddingStarted);
  const pendingIds = new Set(pending.map(c => String(c.metadata.existingPointId)).filter(id => id !== 'undefined'));
  const result = pending.length ? await (deps.upsertChunks || upsertChunks)(pending, embeddings, { client, existing: existing.filter(p => pendingIds.has(String(p.id))) }) : { upserted: 0 };
  for (let start = 0; start < metadataUpdates.length; start += settings.upsertBatchSize) {
    await Promise.all(metadataUpdates.slice(start, start + settings.upsertBatchSize).map(update => client.setPayload(settings.collection, { wait: true, points: [update.id], payload: update.payload })));
  }
  const stale = existing.filter(p => !used.has(String(p.id)));
  if (stale.length) await client.setPayload(settings.collection, { wait: true, points: stale.map(p => p.id), payload: { active: false } });
  const summary = { documentId, chunks: chunks.length, embedded: embeddings.length, upserted: result.upserted, metadataUpdated: metadataUpdates.length, deactivated: stale.length, embeddingTimeMs, executionTimeMs: Math.round(performance.now() - started) };
  log('info', 'ingestion', 'complete', summary);
  return summary;
}
