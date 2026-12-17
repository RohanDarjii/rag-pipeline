import { assertSparse } from '../utils/validators.js';
// Compatible with the original indexed points: Unicode letter/number tokens,
// lowercase, FNV-1a 32-bit token hash, raw term frequency; Qdrant supplies IDF.
export function sparseVector(text) {
  const counts = new Map();
  for (const token of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []) {
    let hash = 2166136261;
    for (const char of token) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
    counts.set(hash, (counts.get(hash) || 0) + 1);
  }
  const entries = [...counts].sort((a, b) => a[0] - b[0]);
  return { indices: entries.map(([index]) => index), values: entries.map(([, count]) => count) };
}
export function querySparse(text) { return assertSparse(sparseVector(text)); }
