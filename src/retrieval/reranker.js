export async function rerank(results, { enabled = false, reranker } = {}) {
  if (!enabled) return results;
  if (typeof reranker !== 'function') throw new Error('Reranking enabled but no reranker implementation was provided');
  return reranker(results);
}
