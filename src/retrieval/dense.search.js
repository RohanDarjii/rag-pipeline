import { qdrant } from '../../config/qdrant.js';
import { settings } from '../../config/env.js';
import { assertDense } from '../utils/validators.js';
export const activeFilter = filter => ({ must: [...(filter?.must || [])], must_not: [...(filter?.must_not || []), { key: 'active', match: { value: false } }], ...(filter?.should ? { should: filter.should } : {}) });
export function mapPoints(response) {
  return (response?.points || []).map(p => ({ id: p.id, text: p.payload?.text || '', metadata: { ...p.payload, text: undefined }, score: p.score }));
}
export async function denseSearch(vector, { client = qdrant, topK = settings.denseTopK, filter } = {}) {
  assertDense(vector, settings.embeddingDimensions);
  const response = await client.query(settings.collection, { query: vector, using: 'dense', limit: topK, filter: activeFilter(filter), with_payload: true, with_vector: false });
  return mapPoints(response);
}
