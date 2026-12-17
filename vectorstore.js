import { createHash } from 'node:crypto';
import { ensureCollection } from './src/vectorstore/collection.js';
import { upsertChunks, listDocumentPoints } from './src/vectorstore/vectorstore.js';
export { qdrant as client } from './config/qdrant.js';
export { sparseVector } from './src/embeddings/sparse.embedding.js';
export const createCollection = () => ensureCollection({ create: true });
export async function storeEmbeddings(chunks, embeddings) {
  const existing = await listDocumentPoints({ documentId: 'legacy', source: 'sample.txt', includeLegacy: true });
  const byText = new Map(existing.filter(p => p.payload?.text).map(p => [p.payload.text, p]));
  const enriched = chunks.map((text, chunkIndex) => ({ text, metadata: {
    documentId: 'legacy', chunkId: `legacy:${chunkIndex}`, chunkIndex, source: 'sample.txt', totalChunks: chunks.length,
    contentHash: createHash('sha256').update(text).digest('hex'), existingPointId: byText.get(text)?.id
  } }));
  return upsertChunks(enriched, embeddings, { existing });
}
