import { readFile } from 'node:fs/promises';
import { retrieve, ask } from '../src/pipelines/rag.pipeline.js';
import { loadDocument } from '../src/ingestion/documentloader.js';
import { chunkDocument } from '../src/ingestion/chunking.js';
import { settings } from '../config/env.js';
const dataset = JSON.parse(await readFile(new URL('./dataset.json', import.meta.url), 'utf8'));
const doc = await loadDocument();
const chunks = chunkDocument(doc.text, { chunkSize: settings.chunkSize, overlap: settings.chunkOverlap });
if (chunks.length !== 56) throw new Error('Evaluation labels target the original 56 sample chunks. Use the default chunk settings.');
const withLlm = process.argv.includes('--with-llm');
const maxQuestions = Number(process.argv.find(arg => arg.startsWith('--max-questions='))?.split('=')[1] || dataset.length);
if (!Number.isSafeInteger(maxQuestions) || maxQuestions < 1) throw new Error('--max-questions must be a positive integer');
const report = [];
for (const mode of ['dense', 'sparse', 'hybrid']) {
  const rows = [];
  for (const item of dataset.slice(0, maxQuestions)) {
    const expected = new Set(item.expectedChunkIndices.map(i => chunks[i].text));
    const start = performance.now();
    const { results } = await retrieve(item.question, { mode });
    const retrievalLatencyMs = Math.round(performance.now() - start);
    const relevant = results.map(r => expected.has(r.text));
    const first = relevant.indexOf(true);
    const hits = relevant.filter(Boolean).length;
    const k = settings.finalTopK;
    let dcg = 0;
    relevant.forEach((v, i) => { if (v) dcg += 1 / Math.log2(i + 2); });
    let idealDcg = 0;
    for (let i = 0; i < Math.min(expected.size, k); i++) idealDcg += 1 / Math.log2(i + 2);
    let responseLatencyMs = null, responseError = null, generationProvider = null;
    if (withLlm) {
      try {
        const response = await ask(item.question, { mode });
        responseLatencyMs = response.executionTimeMs;
        generationProvider = response.generationProvider;
      }
      catch (error) { responseError = error.message.replace(/\{.*$/, '').trim() || 'Generation failed'; }
    }
    rows.push({ question: item.question, recallAtK: hits / expected.size, precisionAtK: hits / k, reciprocalRank: first < 0 ? 0 : 1 / (first + 1), ndcgAtK: dcg / idealDcg, retrievalLatencyMs, responseLatencyMs, generationProvider, responseError });
  }
  const avg = key => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  const completed = rows.filter(row => row.responseLatencyMs !== null);
  report.push({ mode, questions: rows.length, k: settings.finalTopK, recallAtK: avg('recallAtK'), precisionAtK: avg('precisionAtK'), mrr: avg('reciprocalRank'), ndcgAtK: avg('ndcgAtK'), retrievalLatencyMs: avg('retrievalLatencyMs'), responseLatencyMs: completed.length ? completed.reduce((sum, row) => sum + row.responseLatencyMs, 0) / completed.length : null, responseSuccesses: completed.length, responseFailures: withLlm ? rows.length - completed.length : null, rows });
}
console.log(JSON.stringify(report, null, 2));
