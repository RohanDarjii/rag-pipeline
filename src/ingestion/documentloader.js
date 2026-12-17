import { readFile } from 'node:fs/promises';
import { resolve, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
export const DEFAULT_DOCUMENT = fileURLToPath(new URL('../../data/sample.txt', import.meta.url));
const loaders = new Map([['.txt', async path => readFile(path, 'utf8')]]);
export function registerLoader(extension, loader) { loaders.set(extension.toLowerCase(), loader); }
export async function loadDocument(filePath = DEFAULT_DOCUMENT) {
  const path = resolve(filePath);
  const loader = loaders.get(extname(path).toLowerCase());
  if (!loader) throw new Error(`Unsupported document format: ${extname(path) || '(none)'}`);
  let text;
  try { text = await loader(path); } catch (error) { throw new Error(`Cannot load ${path}: ${error.message}`); }
  if (typeof text !== 'string' || !text.trim()) throw new Error(`Empty document: ${path}`);
  return { path, source: basename(path), text };
}
