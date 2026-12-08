/* Data loading + the float16 payload decoder. */

const cache = new Map();

export async function loadJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((response) => {
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      return response.json();
    }));
  }
  return cache.get(path);
}

/* IEEE 754 half -> float32, so the shipped features decode to the exact
   numbers the reference mAP was computed from. */
function halfToFloat(h) {
  const sign = (h & 0x8000) ? -1 : 1;
  const exponent = (h & 0x7c00) >> 10;
  const fraction = h & 0x03ff;
  if (exponent === 0) return sign * Math.pow(2, -14) * (fraction / 1024);
  if (exponent === 0x1f) return fraction ? NaN : sign * Infinity;
  return sign * Math.pow(2, exponent - 15) * (1 + fraction / 1024);
}

export function decodeFloat16(base64, expectedLength) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const halves = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  const out = new Float32Array(halves.length);
  for (let i = 0; i < halves.length; i += 1) out[i] = halfToFloat(halves[i]);
  if (expectedLength && out.length !== expectedLength) {
    throw new Error(`decoded ${out.length} floats, expected ${expectedLength}`);
  }
  return out;
}
