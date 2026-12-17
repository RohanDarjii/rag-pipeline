import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

export const collectionName = process.env.QDRANT_COLLECTION || "hybrid_documents";
export const embeddingModel = process.env.EMBEDDING_MODEL || "qwen3-embedding:8b";
export const embeddingDimensions = Number(process.env.EMBEDDING_DIMENSIONS || 1024);

if (!Number.isSafeInteger(embeddingDimensions) || embeddingDimensions <= 0) {
    throw new Error("EMBEDDING_DIMENSIONS must be a positive integer");
}
