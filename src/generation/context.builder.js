export function buildContext(results, { maxChars = 20000 } = {}) {
  const sources = [];
  const seen = new Set();
  let context = '';
  for (const result of results) {
    const text = (result.text || '').trim();
    const key = result.metadata?.contentHash || text;
    if (!text || seen.has(key)) continue;
    const source = result.metadata?.source || 'unknown';
    const chunkId = result.metadata?.chunkId || String(result.id);
    const label = `[Source ${sources.length + 1}]`;
    const header = `${label} ${source} (chunk ${chunkId})\n`;
    const available = maxChars - context.length - header.length - 2;
    if (available <= 0) break;
    const excerpt = text.slice(0, available);
    context += `${header}${excerpt}\n\n`;
    sources.push({ reference: label, source, chunkId, pointId: result.id, score: result.score });
    seen.add(key);
  }
  return { context: context.trim(), sources };
}
