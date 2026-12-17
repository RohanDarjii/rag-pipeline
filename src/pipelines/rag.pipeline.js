import { settings } from '../../config/env.js';
import { ensureCollection } from '../vectorstore/collection.js';
import { embedQuery } from '../embeddings/dense.embedding.js';
import { querySparse } from '../embeddings/sparse.embedding.js';
import { denseSearch } from '../retrieval/dense.search.js';
import { sparseSearch } from '../retrieval/sparse.search.js';
import { hybridSearch } from '../retrieval/hybrid.search.js';
import { rerank } from '../retrieval/reranker.js';
import { buildContext } from '../generation/context.builder.js';
import { generateAnswer } from '../generation/gemini.js';
import { generateLocalAnswer } from '../generation/ollama.js';
import { assertQuestion } from '../utils/validators.js';
import { log } from '../utils/logger.js';
export async function retrieve(question, { mode = settings.retrievalMode, client, filter, deps = {} } = {}) {
  question = assertQuestion(question);
  if (!['dense', 'sparse', 'hybrid'].includes(mode)) throw new Error(`Invalid retrieval mode: ${mode}`);
  await (deps.ensureCollection || ensureCollection)({ client });
  const embedStarted = performance.now();
  const dense = mode === 'sparse' ? null : await (deps.embedQuery || embedQuery)(question);
  const sparse = mode === 'dense' ? null : querySparse(question);
  const embeddingTimeMs = Math.round(performance.now() - embedStarted);
  const searchStarted = performance.now();
  const results = mode === 'dense' ? await (deps.denseSearch || denseSearch)(dense, { client, filter, topK: settings.finalTopK })
    : mode === 'sparse' ? await (deps.sparseSearch || sparseSearch)(sparse, { client, filter, topK: settings.finalTopK })
    : await (deps.hybridSearch || hybridSearch)(dense, sparse, { client, filter, topK: settings.finalTopK });
  return { results, retrievalMode: mode, embeddingTimeMs, retrievalTimeMs: Math.round(performance.now() - searchStarted) };
}
export async function ask(question, { mode = settings.retrievalMode, client, filter, deps = {} } = {}) {
  const started = performance.now();
  const retrieval = await retrieve(question, { mode, client, filter, deps });
  const ranked = await (deps.rerank || rerank)(retrieval.results, { enabled: settings.enableReranking, reranker: deps.reranker });
  const { context, sources } = buildContext(ranked, { maxChars: settings.maxContextChars });
  const generationStarted = performance.now();
  let answer = 'The indexed documents do not contain enough information to answer this question.';
  let generationProvider = 'none';
  if (context) {
    try {
      answer = await (deps.generateAnswer || generateAnswer)(question, context);
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('Gemini returned an empty response');
      generationProvider = 'gemini';
    } catch (geminiError) {
      if (!settings.enableOllamaFallback) throw geminiError;
      log('warn', 'generation', 'Gemini failed; trying local Ollama');
      answer = await (deps.generateLocalAnswer || generateLocalAnswer)(question, context);
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('Ollama returned an empty response');
      generationProvider = 'ollama';
    }
  }
  const result = { question, answer, sources, retrievalMode: mode, generationProvider, fallbackUsed: generationProvider === 'ollama', retrievedChunks: ranked.length, executionTimeMs: Math.round(performance.now() - started), embeddingTimeMs: retrieval.embeddingTimeMs, retrievalTimeMs: retrieval.retrievalTimeMs, generationTimeMs: Math.round(performance.now() - generationStarted) };
  log('info', 'rag', 'complete', { retrievalMode: mode, generationProvider, retrievedChunks: ranked.length, executionTimeMs: result.executionTimeMs });
  return result;
}
