import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';

loadEnv({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

const integer = (name, fallback, min = 1) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min) throw new Error(`${name} must be an integer >= ${min}`);
  return value;
};
const choice = (name, fallback, allowed) => {
  const value = process.env[name] || fallback;
  if (!allowed.includes(value)) throw new Error(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
};
export const settings = Object.freeze({
  ollamaHost: process.env.OLLAMA_HOST || 'http://localhost:11434',
  ollamaGenerationModel: process.env.OLLAMA_GENERATION_MODEL || 'qwen3.5:9b',
  ollamaGenerationTimeoutMs: integer('OLLAMA_GENERATION_TIMEOUT_MS', 120000),
  enableOllamaFallback: choice('ENABLE_OLLAMA_FALLBACK', 'true', ['true', 'false']) === 'true',
  embeddingModel: process.env.EMBEDDING_MODEL || 'qwen3-embedding:8b',
  embeddingDimensions: integer('EMBEDDING_DIMENSIONS', 4096),
  embeddingBatchSize: integer('EMBEDDING_BATCH_SIZE', 8),
  upsertBatchSize: integer('UPSERT_BATCH_SIZE', 32),
  qdrantUrl: process.env.QDRANT_URL || 'http://127.0.0.1:6333',
  collection: process.env.QDRANT_COLLECTION || 'hybrid_documents',
  denseTopK: integer('DENSE_TOP_K', 20),
  sparseTopK: integer('SPARSE_TOP_K', 20),
  finalTopK: integer('FINAL_TOP_K', 5),
  retrievalMode: choice('RETRIEVAL_MODE', 'hybrid', ['dense', 'sparse', 'hybrid']),
  chunkSize: integer('CHUNK_SIZE', 500),
  chunkOverlap: integer('CHUNK_OVERLAP', 100, 0),
  chunkUnit: choice('CHUNK_UNIT', 'words', ['words']),
  maxContextChars: integer('MAX_CONTEXT_CHARS', 20000),
  enableReranking: choice('ENABLE_RERANKING', 'false', ['true', 'false']) === 'true',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || '',
  geminiTimeoutMs: integer('GEMINI_TIMEOUT_MS', 60000),
  geminiRetries: integer('GEMINI_RETRIES', 2, 0),
  logLevel: choice('LOG_LEVEL', 'info', ['debug', 'info', 'warn', 'error'])
});
if (settings.chunkOverlap >= settings.chunkSize) throw new Error('CHUNK_OVERLAP must be smaller than CHUNK_SIZE');
