import { ask } from './src/pipelines/rag.pipeline.js';
const question = process.argv.slice(2).join(' ');
try { console.log(JSON.stringify(await ask(question), null, 2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
