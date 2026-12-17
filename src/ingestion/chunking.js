import { createHash } from 'node:crypto';
const hash = text => createHash('sha256').update(text).digest('hex');
export function chunkDocument(text, { chunkSize = 500, overlap = 100, documentId = 'document', source = 'unknown' } = {}) {
  if (!Number.isSafeInteger(chunkSize) || chunkSize < 1 || !Number.isSafeInteger(overlap) || overlap < 0 || overlap >= chunkSize) throw new Error('Invalid chunk size or overlap');
  if (!text?.trim()) return [];
  const paragraphs = text.trim().split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const chunks = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.match(/\S+/g) || [];
    if (words.length <= chunkSize) { chunks.push(paragraph); continue; }
    const step = chunkSize - overlap;
    for (let start = 0; start < words.length; start += step) {
      const part = words.slice(start, start + chunkSize).join(' ');
      if (part) chunks.push(part);
      if (start + chunkSize >= words.length) break;
    }
  }
  return chunks.map((content, chunkIndex) => ({
    text: content,
    metadata: { documentId, chunkId: `${documentId}:${chunkIndex}`, chunkIndex, source, totalChunks: chunks.length, contentHash: hash(content) }
  }));
}
export function documentIdFor(path) { return hash(path).slice(0, 24); }
