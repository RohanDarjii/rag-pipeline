export function fuseRrf(lists, { k = 60, topK = 5 } = {}) {
  const combined = new Map();
  for (const list of lists) list.forEach((item, index) => {
    const key = String(item.id);
    const current = combined.get(key) || { ...item, score: 0 };
    current.score += 1 / (k + index + 1);
    combined.set(key, current);
  });
  return [...combined.values()].sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id))).slice(0, topK);
}
