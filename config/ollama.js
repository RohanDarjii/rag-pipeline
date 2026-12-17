import { Ollama } from 'ollama';
import { settings } from './env.js';
export const ollama = new Ollama({ host: settings.ollamaHost });
export async function checkOllama(client = ollama) {
  let models;
  try { models = await client.list(); } catch (error) { throw new Error(`Ollama unavailable at ${settings.ollamaHost}: ${error.message}`); }
  if (!models.models?.some(m => m.name === settings.embeddingModel || m.model === settings.embeddingModel)) throw new Error(`Ollama model ${settings.embeddingModel} is not installed`);
}
