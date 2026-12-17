import { qdrant } from '../../config/qdrant.js';
import { settings } from '../../config/env.js';
import { assertSparse } from '../utils/validators.js';
import { activeFilter, mapPoints } from './dense.search.js';
export async function sparseSearch(vector, { client = qdrant, topK = settings.sparseTopK, filter } = {}) {
  assertSparse(vector);
  const response = await client.query(settings.collection, { query: vector, using: 'sparse', limit: topK, filter: activeFilter(filter), with_payload: true, with_vector: false });
  return mapPoints(response);
}
