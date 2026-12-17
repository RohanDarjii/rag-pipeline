import { Ollama } from 'ollama';
import { settings } from '../../config/env.js';
import { SYSTEM_PROMPT, userPrompt } from './prompts.js';

// A separate client applies a timeout only to generation requests.
const localClient = new Ollama({
  host: settings.ollamaHost,
  fetch: (input, init) => fetch(input, {
    ...init,
    signal: init?.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(settings.ollamaGenerationTimeoutMs)])
      : AbortSignal.timeout(settings.ollamaGenerationTimeoutMs)
  })
});

export async function generateLocalAnswer(question, context, { client = localClient, model = settings.ollamaGenerationModel } = {}) {
  if (!model) throw new Error('OLLAMA_GENERATION_MODEL is missing');
  try {
    const response = await client.chat({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt(question, context) }
      ],
      think: false,
      stream: false,
      options: { temperature: 0.1, num_predict: 384 }
    });
    const answer = response.message?.content?.trim();
    if (!answer) throw new Error('Ollama returned an empty response');
    return answer;
  } catch (error) {
    if (/abort|timeout/i.test(error.message)) throw new Error(`Ollama generation timed out after ${settings.ollamaGenerationTimeoutMs}ms`);
    if (/model.*not found|not found.*model|404/i.test(error.message)) throw new Error(`Ollama model ${model} is not installed`);
    throw new Error(`Ollama generation failed: ${error.message}`);
  }
}
