import { ingest } from './src/ingestion/ingestion.pipeline.js';
try { console.log(JSON.stringify(await ingest(process.argv[2]), null, 2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
