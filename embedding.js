import ollama from "ollama";

export async function generateEmbedding(chunks) {
    const response = await ollama.embed({
        model: "qwen3-embedding:8b",
        input: chunks,
        dimensions: 4096
    });
    return response.embeddings[0];
}