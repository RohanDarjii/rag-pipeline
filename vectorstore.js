import { QdrantClient } from "@qdrant/js-client-rest";
import { collectionName, embeddingDimensions } from "./config.js";

export const client = new QdrantClient({
    url: process.env.QDRANT_URL || "http://localhost:6333",
});

export async function createCollection() {
    const { collections } = await client.getCollections();

    if (collections.some(collection => collection.name === collectionName)) {
        const existing = await client.getCollection(collectionName);
        const vectors = existing.config.params.vectors;
        const size = vectors?.dense?.size;
        const sparse = existing.config.params.sparse_vectors?.sparse;

        if (size !== embeddingDimensions || !sparse) {
            throw new Error(
                `Collection "${collectionName}" has an incompatible vector setup (dense size: ${size ?? "missing"}, sparse: ${Boolean(sparse)}). ` +
                `Expected dense size ${embeddingDimensions} and a sparse vector named "sparse". ` +
                "Choose a new QDRANT_COLLECTION or update the existing collection."
            );
        }
        return;
    }

    await client.createCollection(collectionName, {
        vectors: {
            dense: { size: embeddingDimensions, distance: "Cosine" }
        },
        sparse_vectors: {
            sparse: { modifier: "idf" }
        }
    });
}

// Qdrant's IDF modifier supplies corpus frequency. These values supply term frequency.
export function sparseVector(text) {
    const counts = new Map();
    for (const token of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []) {
        let hash = 2166136261;
        for (const char of token) {
            hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
        }
        counts.set(hash, (counts.get(hash) || 0) + 1);
    }

    const entries = [...counts].sort((a, b) => a[0] - b[0]);
    return {
        indices: entries.map(([index]) => index),
        values: entries.map(([, count]) => count)
    };
}

export async function storeEmbeddings(chunks, embeddings) {
    if (chunks.length !== embeddings.length ||
        embeddings.some(vector => !Array.isArray(vector) || vector.length !== embeddingDimensions)) {
        throw new Error(`Expected one ${embeddingDimensions}-dimensional embedding per chunk`);
    }
    if (chunks.length === 0) return;

    const points = chunks.map((chunk, index) => ({
        id: index + 1,
        vector: {
            dense: embeddings[index],
            sparse: sparseVector(chunk)
        },
        payload: {
            text: chunk,
            source: "sample.txt"
        }
    }));

    await client.upsert(collectionName, { wait: true, points });
}
