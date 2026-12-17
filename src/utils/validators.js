export function assertDense(vector, dimensions) {
  if (!Array.isArray(vector) || vector.length !== dimensions || vector.some(v => typeof v !== 'number' || !Number.isFinite(v))) {
    throw new Error(`Invalid dense vector: expected ${dimensions} finite numbers`);
  }
  return vector;
}
export function assertSparse(vector) {
  if (!vector || !Array.isArray(vector.indices) || !Array.isArray(vector.values) || vector.indices.length !== vector.values.length || !vector.indices.length) throw new Error('Invalid sparse vector: indices and values must be nonempty matching arrays');
  let previous = -1;
  vector.indices.forEach((index, i) => {
    if (!Number.isSafeInteger(index) || index < 0 || index > 0xffffffff || index <= previous || !Number.isFinite(vector.values[i]) || vector.values[i] <= 0) throw new Error('Invalid sparse vector: indices must be ascending uint32 and values positive finite numbers');
    previous = index;
  });
  return vector;
}
export function assertQuestion(question) {
  if (typeof question !== 'string' || !question.trim()) throw new Error('Question must be nonempty text');
  return question.trim();
}
