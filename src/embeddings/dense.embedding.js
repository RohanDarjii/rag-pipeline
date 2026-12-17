import { ollama } from '../../config/ollama.js';
import { settings } from '../../config/env.js';
import { assertDense } from '../utils/validators.js';
export const QUERY_INSTRUCTION = 'Instruct: Retrieve relevant documents that answer the query.\nQuery: ';
export async function embedTexts(texts, { client = ollama, batchSize = settings.embeddingBatchSize, dimensions = settings.embeddingDimensions, model = settings.embeddingModel } = {}) {
  if (!Array.isArray(texts) || texts.some(t => typeof t !== 'string' || !t.trim())) throw new Error('Embedding input must be nonempty text strings');
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new Error('Embedding batch size must be positive');
  const embeddings = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    let response;
    try { response = await client.embed({ model, input: batch, dimensions }); }
    catch (error) { throw new Error(`Ollama embedding failed: ${error.message}`); }
    if (response.embeddings?.length !== batch.length) throw new Error(`Ollama returned ${response.embeddings?.length ?? 0} embeddings for ${batch.length} inputs`);
    embeddings.push(...response.embeddings.map(v => assertDense(v, dimensions)));
  }
  return embeddings;
}
export async function embedQuery(question, options = {}) { return (await embedTexts([QUERY_INSTRUCTION + question], options))[0]; }
