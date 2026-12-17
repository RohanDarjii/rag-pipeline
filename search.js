import { retrieve } from './src/pipelines/rag.pipeline.js';
const [, , mode, ...words] = process.argv;
try { console.log(JSON.stringify(await retrieve(words.join(' '), { mode }), null, 2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
