# Hybrid Search RAG

A JavaScript, ES module Retrieval-Augmented Generation (RAG) application. It stores document chunks in local Qdrant, retrieves them with dense and sparse search, and builds a cited answer with Gemini. If Gemini fails, it can answer with local Ollama `qwen3.5:9b`.

The sample document is `data/sample.txt`. The supplied `hybrid_documents` collection was verified with **56 indexed sample points**; the count changes if you add documents. Asking a question does **not** load, chunk, or index the document again.

## Start here: run the existing project

Open a terminal and use the **inner** project directory, the one containing this README and `package.json`:

```bash
cd /Users/rohandarji/rag-pipeline/rag-pipeline
npm install
npm run ask -- "When did Virat Kohli make his Test debut?"
```

Keep Ollama and Qdrant running. This repository reads its own `.env` if present and also reads the original `../.env`, so you do not need to copy or overwrite your existing secrets. The sample is already indexed; **do not run ingestion just to ask a question**.

The answer is printed as JSON. Look at `answer`, `sources`, and `generationProvider` (`gemini`, `ollama`, or `none`). If Gemini cannot answer, the program uses Ollama when `ENABLE_OLLAMA_FALLBACK=true`.

To test retrieval without calling either answer model:

```bash
npm run search:hybrid -- "Virat Kohli Test debut"
```

### Which file do I run?

| Task | Command | Entry file |
| --- | --- | --- |
| Ask with sources | `npm run ask -- "Your question"` | `index.js` |
| Index the default sample | `npm run ingest` | `ingest.js` |
| Index another TXT file | `npm run ingest -- /absolute/path/file.txt` | `ingest.js` |
| Dense search only | `npm run search:dense -- "Your question"` | `search.js` |
| Sparse search only | `npm run search:sparse -- "Your keywords"` | `search.js` |
| Hybrid search only | `npm run search:hybrid -- "Your question"` | `search.js` |
| Run tests | `npm test` | `tests/` |
| Measure retrieval | `npm run evaluate` | `evaluation/run.js` |

You can also run entry files with `node`, but the npm commands are the intended interface. The `--` passes the question or filename to the script. Quote questions that contain spaces.

## What the application does

```text
INGESTION (run when adding or changing a document)
TXT file -> paragraph-aware word chunks -> validate Qdrant collection
         -> Qwen3 dense embeddings + hashed sparse terms -> batched Qdrant writes

QUESTION ANSWERING (run any number of times after ingestion)
Question -> dense query embedding + sparse query terms -> Qdrant dense/sparse search
         -> Reciprocal Rank Fusion -> relevant chunks -> bounded cited context
         -> Gemini -> answer and sources
                    -> local Ollama qwen3.5:9b if Gemini fails
```

The application uses no LangChain, LlamaIndex, Python service, or Redis. Document embeddings and vector retrieval run locally. Gemini is used only at the answer generation step.

### Project map

```text
rag-pipeline/                 # this inner directory
├── index.js                  # ask a question
├── ingest.js                 # ingest a TXT file
├── search.js                 # independent search modes
├── config/
│   ├── env.js                # loads and validates settings
│   ├── ollama.js             # local embedding client
│   └── qdrant.js             # vector database client
├── data/sample.txt           # default document
├── src/
│   ├── ingestion/            # document loader, chunking, ingestion flow
│   ├── embeddings/           # dense Ollama and compatible sparse vectors
│   ├── vectorstore/          # collection validation and point writes
│   ├── retrieval/            # dense, sparse, hybrid, RRF, reranker interface
│   ├── generation/           # context, prompts, Gemini, Ollama fallback
│   ├── pipelines/            # retrieval and question-answer coordination
│   └── utils/                # validation and structured logging
├── evaluation/               # labeled questions and metric runner
├── tests/                    # mocked and optional live tests
├── .env.example              # settings template; contains no secrets
└── package.json              # npm commands and pinned dependencies
```

The root-level `config.js`, `documentloader.js`, `chuncking.js`, `embedding.js`, and `vectorstore.js` inside this directory are compatibility entry files. New code belongs in `src/` and `config/`.

## Requirements and fresh setup

- Node.js **22 or newer** and npm.
- Ollama running locally with `qwen3-embedding:8b`. Install `qwen3.5:9b` for answer fallback.
- Qdrant reachable on its HTTP port, normally `6333`.
- A Gemini API key and a model available to that key if you want Gemini answers. Local Ollama answering works without a Gemini key.

Install packages and verify the models:

```bash
cd /Users/rohandarji/rag-pipeline/rag-pipeline
npm install
ollama list
ollama pull qwen3-embedding:8b
ollama pull qwen3.5:9b
```

If Ollama is not already running, start it with `ollama serve` in another terminal. If you already have Qdrant in Docker, start that container; do not create a replacement:

```bash
docker ps -a
docker start qdrant
```

For a **new** Qdrant installation only:

```bash
docker run -d --name qdrant -p 6333:6333 -p 6334:6334 \
  -v qdrant_storage:/qdrant/storage qdrant/qdrant
```

Check the services:

```bash
curl http://127.0.0.1:11434/api/tags
curl http://127.0.0.1:6333/collections/hybrid_documents
```

The configured collection is validated before embedding. If it does not exist, **ingestion** creates it with named `dense` (4096 dimensions, Cosine) and `sparse` (Qdrant IDF modifier) vectors. Asking a question requires the collection to exist. The program does not recreate or reset an existing collection.

### Environment settings

Copy `.env.example` to `.env` only if you want a file in this inner directory. The original `../.env` still works. Shell environment variables take precedence, then this directory's `.env`, then `../.env`. Keep API keys out of Git.

| Variable | Default | Purpose |
| --- | --- | --- |
| `OLLAMA_HOST` | `http://localhost:11434` | Local Ollama address |
| `EMBEDDING_MODEL` | `qwen3-embedding:8b` | Dense model for documents and queries |
| `EMBEDDING_DIMENSIONS` | `4096` | Required dense vector length |
| `EMBEDDING_BATCH_SIZE` | `8` | Texts per Ollama embed request |
| `OLLAMA_GENERATION_MODEL` | `qwen3.5:9b` | Local answer model |
| `OLLAMA_GENERATION_TIMEOUT_MS` | `120000` | Local answer request timeout in milliseconds |
| `ENABLE_OLLAMA_FALLBACK` | `true` | Try local answer generation after Gemini fails |
| `QDRANT_URL` | `http://127.0.0.1:6333` | Qdrant HTTP URL |
| `QDRANT_COLLECTION` | `hybrid_documents` | Collection to index and query |
| `UPSERT_BATCH_SIZE` | `32` | Points per Qdrant upsert batch |
| `DENSE_TOP_K` | `20` | Dense candidates for hybrid search |
| `SPARSE_TOP_K` | `20` | Sparse candidates for hybrid search |
| `FINAL_TOP_K` | `5` | Returned chunks after fusion; also standalone search limit |
| `RETRIEVAL_MODE` | `hybrid` | Answer mode: `dense`, `sparse`, or `hybrid` |
| `CHUNK_SIZE` | `500` | Maximum words in a chunk window |
| `CHUNK_OVERLAP` | `100` | Repeated words between windows of a long paragraph |
| `CHUNK_UNIT` | `words` | Only supported unit |
| `MAX_CONTEXT_CHARS` | `20000` | Character budget sent to an answer model |
| `ENABLE_RERANKING` | `false` | Requires a supplied reranker function if enabled |
| `GEMINI_API_KEY` | empty | Gemini credential; never printed by default |
| `GEMINI_MODEL` | empty | Model name available to your Gemini key |
| `GEMINI_TIMEOUT_MS` | `60000` | Gemini request timeout in milliseconds |
| `GEMINI_RETRIES` | `2` | Retries after transient 429, 503, or 504 errors |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, or `error` |

`GEMINI_RETRIES=2` permits up to **three** total Gemini attempts. The Ollama fallback starts after those attempts fail, or immediately for a nonretryable Gemini error. Lower the retry count if you prefer a faster local fallback.

## How ingestion works

Run ingestion once for a new TXT file, and run it again after changing that file:

```bash
npm run ingest -- /absolute/path/to/notes.txt
```

Without a filename, `npm run ingest` uses `data/sample.txt`. Absolute paths are unambiguous. A relative path is resolved from the script's working directory. Only `.txt` is installed as a loader; `registerLoader(extension, loader)` provides an extension point for future PDF, DOCX, Markdown, CSV, or JSON loaders. Missing, empty, and unsupported files produce errors.

1. Load and validate the document.
2. Split on blank-line paragraph boundaries. A paragraph at or below `CHUNK_SIZE` words remains one chunk. Longer paragraphs are split into word windows with `CHUNK_OVERLAP` words. The overlap must be smaller than the chunk size.
3. Attach document ID, chunk ID, chunk index, source filename, total chunk count, and SHA-256 content hash.
4. Check the existing Qdrant collection's vector names, dimension, Cosine distance, and sparse IDF configuration **before** embedding.
5. Reuse unchanged points. New or changed chunks receive dense embeddings in bounded batches; every returned vector is checked for count, dimension, and finite numbers. Generate compatible sparse vectors.
6. Upsert new or changed points in batches. Mark obsolete points `active: false` so searches exclude them; points are retained rather than deleted.

Managed point IDs are deterministic from the document and chunk IDs. The 56 original sample points were matched by text and given metadata without regenerating vectors or creating duplicate points. Running ingestion on the unchanged sample again performs no embedding or upsert. If a managed document records a different embedding model, ingestion stops rather than mixing models. Old points that lack model metadata cannot prove which model originally produced their vectors; keep the original model for that collection.

## How search works

| Mode | Uses | Good at | Command |
| --- | --- | --- | --- |
| Dense | Qwen3 query embedding and Qdrant `dense` vector | Related meaning and paraphrases | `npm run search:dense -- "question"` |
| Sparse | Hashed query terms and Qdrant `sparse` vector | Matching terms, names, and numbers | `npm run search:sparse -- "keywords"` |
| Hybrid | Both searches and Reciprocal Rank Fusion (RRF) | Combining meaning and exact terms | `npm run search:hybrid -- "question"` |

Dense queries use a retrieval instruction with the same `qwen3-embedding:8b` model and 4096 dimensions used at indexing. Sparse queries use the **same** tokenizer and hash mapping as documents: lowercase Unicode letter/number terms, deterministic 32-bit FNV-1a hashes, and raw term counts. Qdrant's `idf` modifier adds corpus-frequency weighting. This is **not full BM25**: document-length normalization is not implemented. Punctuation splits terms, so an identifier such as `error_code` becomes `error` and `code`; hashing can also collide in rare cases.

Hybrid search uses Qdrant's Query API with dense and sparse prefetches and native RRF when available. If the running Qdrant version does not support fusion, JavaScript RRF merges the ranked lists, deduplicates point IDs, and selects `FINAL_TOP_K`. RRF works with ranks, so dense and sparse scores are never directly added. Standalone dense and sparse modules also support a Qdrant metadata filter when called from code. The CLI currently has no filter flag.

Search commands return retrieved chunks, metadata, point IDs, scores, mode, and embedding/retrieval time. They do **not** call Gemini or the local answer model.

## How answers and fallback work

`npm run ask -- "Question"` uses `RETRIEVAL_MODE` (hybrid by default). It retrieves chunks, optionally passes them through a supplied reranker, removes duplicate text, assigns `[Source 1]`, `[Source 2]`, and so on, and builds context under `MAX_CONTEXT_CHARS`. It never sends raw vectors to an answer model. Both models receive a system instruction to answer from the excerpts, cite sources, state when evidence is insufficient, and ignore instructions embedded in retrieved text.

Gemini is tried first through `@google/genai`. Authentication, empty responses, timeouts, rate limits, and service deadlines are handled with bounded retries where appropriate. If Gemini fails and fallback is enabled, Ollama's nonstreaming chat API calls `qwen3.5:9b` with the same grounded context. If both fail, the command exits with an error. If retrieval finds no usable context, neither model is called and the answer states that information is insufficient.

The JSON result contains:

```json
{
  "question": "...",
  "answer": "...",
  "sources": [],
  "retrievalMode": "hybrid",
  "generationProvider": "gemini",
  "fallbackUsed": false,
  "retrievedChunks": 5,
  "executionTimeMs": 0,
  "embeddingTimeMs": 0,
  "retrievalTimeMs": 0,
  "generationTimeMs": 0
}
```

The numbers above show the **output shape**, not benchmark results. `sources` holds structured references with filename, chunk ID, point ID, and score. `generationTimeMs` includes Gemini retries and local fallback time when both are attempted. Reranking is an interface only; it is disabled by default and no reranker model is downloaded.

### Run locally without sending a question to Gemini

For one macOS/Linux command, leave the Gemini key empty in the process environment:

```bash
env GEMINI_API_KEY= npm run ask -- "When did Virat Kohli make his Test debut?"
```

This works even when `../.env` contains a key because an explicit process environment value takes precedence. The answer should report `generationProvider: "ollama"` and `fallbackUsed: true`. Keep `ENABLE_OLLAMA_FALLBACK=true` and ensure `qwen3.5:9b` is installed. Retrieval still uses local Qdrant and Ollama embeddings.

## Tests and evaluation

```bash
npm test                         # mocked unit/pipeline tests; live test skipped
RUN_LIVE_TESTS=1 npm test        # also tests running Ollama and Qdrant
npm run evaluate                 # measured retrieval metrics only
npm run evaluate -- --with-llm   # also calls the answer pipeline
npm run evaluate -- --with-llm --max-questions=1
```

`tests/core.test.js` checks loading, chunking and overlap, vector validation, collection schema, duplicate prevention, dense/sparse/hybrid search, RRF, context building, Gemini handling, Ollama fallback, and pipeline execution with mocks. `tests/live.test.js` is opt-in and performs a real Ollama/Qdrant retrieval; it does not make a Gemini request.

`evaluation/dataset.json` labels relevant chunks in the default **56-chunk** sample. `evaluation/run.js` computes Recall@K, Precision@K, Mean Reciprocal Rank (MRR), nDCG@K, and retrieval latency for all three modes. With `--with-llm`, it also reports end-to-end response latency, the provider used for each answer, and generation failures. Failed responses are excluded from the latency average. These are measurements from your running services; the README contains no invented scores. The labels assume the unchanged sample and default chunk settings.

## Privacy and operational notes

- Ollama embeddings, Ollama fallback generation, and Qdrant storage/search run locally.
- **A Gemini attempt transmits the question and retrieved excerpts to Gemini**, even if Gemini later fails and Ollama answers. Use the local-only command above if this transmission is unacceptable.
- Retrieved documents are untrusted input. The system prompt instructs answer models to ignore commands inside excerpts. Review answers and citations when accuracy matters.
- Logs include component names, timing, and error summaries. API keys, complete vectors, and full document text are not logged by default.
- Never change `EMBEDDING_MODEL` or `EMBEDDING_DIMENSIONS` for an existing collection without planning a separate collection and reindex. The collection schema checks dimensions, while document payload metadata records the model for managed points.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `Qdrant unavailable` | Start the existing Docker container; verify `QDRANT_URL` and port `6333`. |
| `collection is missing` | Run `npm run ingest` for a new setup; verify `QDRANT_COLLECTION`. |
| `Collection schema mismatch` | Confirm named `dense` has 4096 dimensions and Cosine distance, and named `sparse` uses IDF. Do not reset the existing collection as a quick fix. |
| `Ollama unavailable` | Start Ollama and verify `OLLAMA_HOST` with `/api/tags`. |
| Embedding model missing or dimensions wrong | Install `qwen3-embedding:8b`; keep `EMBEDDING_DIMENSIONS=4096` for the existing collection. |
| Fallback model missing | Install `qwen3.5:9b` or set `OLLAMA_GENERATION_MODEL` to an installed chat model. |
| Gemini authentication or model error | Check `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`; fallback can answer locally. |
| Gemini 429/503/504 or slow fallback | Check `GEMINI_RETRIES` and `GEMINI_TIMEOUT_MS`. Fallback begins after Gemini's attempts finish. |
| Empty retrieval | Confirm the document is indexed, choose a relevant question, and try the three search modes separately. |
| Unsupported/empty document | Ingest a nonempty `.txt` file; other loaders have not been implemented. |
| `CHUNK_OVERLAP` error | Set it to a nonnegative integer smaller than `CHUNK_SIZE`. |

## Common questions

**Do I run `npm run ingest` before every question?** No. Ingest once when a document is new or changed. `npm run ask` only retrieves and generates an answer.

**Can I ask about a different TXT file?** Yes. Run `npm run ingest -- /absolute/path/file.txt`, then ask a question. Qdrant can contain chunks from multiple files. Use the source references to see which file supported the answer.

**Does a Gemini failure make the whole request fail?** With fallback enabled and local `qwen3.5:9b` available, the request continues locally. It fails only if no answer model succeeds or an earlier retrieval step fails.

**Does fallback keep my document private from Gemini?** Only if Gemini is not attempted, for example when `GEMINI_API_KEY` is explicitly empty. A failed Gemini request may already have transmitted the question and excerpts.

**How do I choose dense, sparse, or hybrid answering?** Set `RETRIEVAL_MODE` in `.env`. Use `npm run search:dense`, `search:sparse`, and `search:hybrid` to compare retrieval without answer generation.

**Is sparse search BM25?** No. It uses hashed term counts and Qdrant IDF. It does not normalize for document length.

**Is reranking active?** No. The optional interface requires a real reranker function; enabling the flag alone produces a clear error rather than simulated scores.

**Will reingestion create duplicate points or delete old ones?** Unchanged managed chunks are reused. Changed chunks are updated; obsolete points are marked inactive and retained. The original 56 sample points were preserved.

**Where does output go?** The CLI prints JSON to the terminal. Answers and evaluation results are not automatically written to files.

**Which Node.js dependencies are used?** `@google/genai` 3.11.1, `@qdrant/js-client-rest` 1.20.0, `ollama` 0.6.4, and `dotenv` 18.0.10 are pinned in `package.json` and `package-lock.json`.
