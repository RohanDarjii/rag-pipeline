import { GoogleGenAI } from '@google/genai';
import { settings } from '../../config/env.js';
import { SYSTEM_PROMPT, userPrompt } from './prompts.js';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function generateAnswer(question, context, { client, model = settings.geminiModel, retries = settings.geminiRetries } = {}) {
  if (!settings.geminiApiKey && !client) throw new Error('GEMINI_API_KEY is missing');
  if (!model) throw new Error('GEMINI_MODEL is missing');
  const ai = client || new GoogleGenAI({ apiKey: settings.geminiApiKey, httpOptions: { timeout: settings.geminiTimeoutMs } });
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await ai.models.generateContent({ model, contents: userPrompt(question, context), config: { systemInstruction: SYSTEM_PROMPT, httpOptions: { timeout: settings.geminiTimeoutMs } } });
      const answer = response.text?.trim();
      if (!answer) throw new Error('Gemini returned an empty response');
      return answer;
    } catch (error) {
      const status = Number(error.message?.match(/"code"\s*:\s*(\d+)/)?.[1] || error.status || error.code);
      if (([429, 503, 504].includes(status) || /rate limit|resource exhausted|deadline exceeded/i.test(error.message)) && attempt < retries) { await delay(Math.min(1000 * 2 ** attempt, 4000)); continue; }
      if (status === 401 || status === 403) throw new Error('Gemini authentication failed. Check GEMINI_API_KEY and model access.');
      if (status === 429) throw new Error(`Gemini rate limit persisted after ${attempt + 1} attempts`);
      if (status === 504) throw new Error(`Gemini service deadline exceeded after ${attempt + 1} attempts`);
      if (status === 503) throw new Error(`Gemini service unavailable after ${attempt + 1} attempts`);
      if (/timeout|abort/i.test(error.message)) throw new Error(`Gemini request timed out after ${settings.geminiTimeoutMs}ms`);
      throw new Error(`Gemini generation failed: ${error.message}`);
    }
  }
}
