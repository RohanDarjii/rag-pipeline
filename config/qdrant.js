import { QdrantClient } from '@qdrant/js-client-rest';
import { settings } from './env.js';
export const qdrant = new QdrantClient({ url: settings.qdrantUrl, timeout: 10000 });
