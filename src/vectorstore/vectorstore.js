import { createHash } from 'node:crypto';
import { qdrant } from '../../config/qdrant.js';
import { settings } from '../../config/env.js';
import { assertDense, assertSparse } from '../utils/validators.js';
import { sparseVector } from '../embeddings/sparse.embedding.js';
export function pointId(chunkId) {
  const h = createHash('sha256').update(chunkId).digest('hex');
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;
}
export async function listDocumentPoints({ client = qdrant, collection = settings.collection, documentId, source, includeLegacy = false } = {}) {
  const found = [];
  let offset;
  do {
    const response = await client.scroll(collection, { filter: { should: [{ key: 'documentId', match: { value: documentId } }, ...(includeLegacy ? [{ key: 'source', match: { value: source } }] : [])] }, limit: 256, offset, with_payload: true, with_vector: false });
    found.push(...response.points);
    offset = response.next_page_offset;
  } while (offset != null);
  return found;
}
export async function upsertChunks(chunks, embeddings, { client = qdrant, collection = settings.collection, batchSize = settings.upsertBatchSize, existing = [] } = {}) {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new Error('Upsert batch size must be positive');
  if (chunks.length !== embeddings.length) throw new Error('Embedding count does not match chunk count');
  const byId = new Map(existing.map(p => [String(p.id), p]));
  const points = [];
  const activeIds = new Set();
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    assertDense(embeddings[i], settings.embeddingDimensions);
    const sparse = assertSparse(sparseVector(chunk.text));
    const id = chunk.metadata.existingPointId ?? pointId(chunk.metadata.chunkId);
    activeIds.add(String(id));
    const old = byId.get(String(id));
    if (old?.payload?.contentHash === chunk.metadata.contentHash && old.payload.active === true && old.payload.embeddingModel === settings.embeddingModel) continue;
    const { existingPointId, ...metadata } = chunk.metadata;
    points.push({ id, vector: { dense: embeddings[i], sparse }, payload: { text: chunk.text, source: metadata.source, ...metadata, embeddingModel: settings.embeddingModel, active: true } });
  }
  for (let start = 0; start < points.length; start += batchSize) await client.upsert(collection, { wait: true, points: points.slice(start, start + batchSize) });
  const staleIds = existing.filter(p => !activeIds.has(String(p.id))).map(p => p.id);
  if (staleIds.length) await client.setPayload(collection, { wait: true, points: staleIds, payload: { active: false } });
  return { upserted: points.length, unchanged: chunks.length - points.length, deactivated: staleIds.length };
}
