import { settings } from '../../config/env.js';
const levels = ['debug', 'info', 'warn', 'error'];
export function log(level, component, message, fields = {}) {
  if (levels.indexOf(level) < levels.indexOf(settings.logLevel)) return;
  const safe = Object.fromEntries(Object.entries(fields).filter(([key]) => !/key|secret|vector|text|content|question/i.test(key)));
  console.error(JSON.stringify({ time: new Date().toISOString(), level, component, message, ...safe }));
}
