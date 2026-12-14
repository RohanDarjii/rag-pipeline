import { loadDocument } from "./documentloader.js";
import { chunkDocument } from "./chuncking.js";
import { generateEmbedding } from "./embedding.js";
const data = await loadDocument('/Users/rohandarji/rag-pipeline/docs/sample.txt');
const chunks = chunkDocument(data);
const embeddings = await generateEmbedding(chunks);
console.log(embeddings);