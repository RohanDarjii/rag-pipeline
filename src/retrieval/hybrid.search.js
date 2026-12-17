import { qdrant } from '../../config/qdrant.js';
import { settings } from '../../config/env.js';
import { assertDense, assertSparse } from '../utils/validators.js';
import { activeFilter, mapPoints, denseSearch } from './dense.search.js';
import { sparseSearch } from './sparse.search.js';
import { fuseRrf } from './fusion.js';
export async function hybridSearch(dense, sparse, { client = qdrant, filter, topK = settings.finalTopK, native = true } = {}) {
  assertDense(dense, settings.embeddingDimensions);
  assertSparse(sparse);
  if (native) {
    try {
      const response = await client.query(settings.collection, {
        prefetch: [
          { query: dense, using: 'dense', limit: settings.denseTopK, filter: activeFilter(filter) },
          { query: sparse, using: 'sparse', limit: settings.sparseTopK, filter: activeFilter(filter) }
        ],
        query: { fusion: 'rrf' }, limit: topK, with_payload: true, with_vector: false
      });
      return mapPoints(response);
    } catch (error) {
      // Older Qdrant releases may not implement prefetch/fusion.
      if (!/prefetch|fusion|unknown variant|unsupported|not found|404|400/i.test(error.message)) throw error;
    }
  }
  const [semantic, lexical] = await Promise.all([
    denseSearch(dense, { client, filter }), sparseSearch(sparse, { client, filter })
  ]);
  return fuseRrf([semantic, lexical], { topK });
}
