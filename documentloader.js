import { loadDocument as load } from './src/ingestion/documentloader.js';
export { registerLoader, DEFAULT_DOCUMENT } from './src/ingestion/documentloader.js';
export async function loadDocument(path) { return (await load(path)).text; }
