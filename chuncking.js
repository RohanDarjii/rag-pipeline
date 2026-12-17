import { chunkDocument as chunk } from './src/ingestion/chunking.js';
export const chunkDocument = (text, options) => chunk(text, options).map(c => c.text);
