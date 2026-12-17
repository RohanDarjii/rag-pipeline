import { qdrant } from '../../config/qdrant.js';
import { settings } from '../../config/env.js';
export function validateCollection(info, { dimensions = settings.embeddingDimensions } = {}) {
  const params = info?.config?.params;
  const dense = params?.vectors?.dense;
  const sparse = params?.sparse_vectors?.sparse;
  if (!dense || dense.size !== dimensions || String(dense.distance).toLowerCase() !== 'cosine' || !sparse || sparse.modifier !== 'idf') {
    throw new Error(`Collection schema mismatch: expected dense Cosine ${dimensions} and sparse with idf modifier; got dense=${JSON.stringify(dense ?? null)}, sparse=${JSON.stringify(sparse ?? null)}`);
  }
  return true;
}
export async function ensureCollection({ client = qdrant, create = false, collection = settings.collection } = {}) {
  let collections;
  try { ({ collections } = await client.getCollections()); } catch (error) { throw new Error(`Qdrant unavailable at ${settings.qdrantUrl}: ${error.message}`); }
  if (!collections.some(item => item.name === collection)) {
    if (!create) throw new Error(`Qdrant collection "${collection}" is missing. Run npm run ingest first.`);
    await client.createCollection(collection, { vectors: { dense: { size: settings.embeddingDimensions, distance: 'Cosine' } }, sparse_vectors: { sparse: { modifier: 'idf' } } });
  }
  const info = await client.getCollection(collection);
  validateCollection(info);
  return info;
}
