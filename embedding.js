import ollama from "ollama";
import { embeddingDimensions, embeddingModel } from "./config.js";

export async function generateEmbedding(chunks) {
    if (chunks.length === 0) return [];

    const response = await ollama.embed({
        model: embeddingModel,
        input: chunks,
        dimensions: embeddingDimensions
    });

    if (response.embeddings?.length !== chunks.length ||
        response.embeddings.some(vector => vector.length !== embeddingDimensions)) {
        throw new Error(`Ollama returned embeddings that do not match ${chunks.length} chunks of ${embeddingDimensions} dimensions`);
    }

    return response.embeddings;
}
