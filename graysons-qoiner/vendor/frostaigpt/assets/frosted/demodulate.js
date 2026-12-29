// Reads the bits of a fOTR sound key (1 kHz tone, 48 samples a bit, flipped for a 1) out of 48 kHz sound.
// Unlike the app's exact reader it finds the start itself, so it also opens copies that a music site has
// re-encoded, shifted by a few samples, made louder or quieter, or padded with silence.

const BIT = 48;
const SHORTEST = 5 + 1 + 16 + 12 + 16;
const WAVE = Float64Array.from({ length: BIT }, (_, i) => Math.sin((i * Math.PI) / 24));

const correlate = (x, at) => { let sum = 0; for (let i = 0; i < BIT; i++) sum += x[at + i] * WAVE[i]; return sum; };

/**
 * Finds the bytes that begin with `magic`. Returns likely packets, best first, which differ only in where the
 * sound is taken to end. A caller that knows the length passes it and gets one packet.
 */
export function demodulate(x, magic, exactly) {
  const bits = Math.floor(x.length / BIT) - 1;
  if (bits < SHORTEST * 8) return [];
  // The offset inside a bit is where the tone lines up best over the whole file.
  let offset = 0, best = -1;
  const step = Math.max(1, Math.floor(bits / 2000));
  for (let o = 0; o < BIT; o++) {
    let score = 0;
    for (let b = 0; b < bits; b += step) score += Math.abs(correlate(x, o + b * BIT));
    if (score > best) { best = score; offset = o; }
  }
  const soft = Float64Array.from({ length: Math.floor((x.length - offset) / BIT) }, (_, b) => correlate(x, offset + b * BIT));

  const want = Array.from(magic).flatMap((byte) => Array.from({ length: 8 }, (_, i) => ((byte >> (7 - i)) & 1 ? -1 : 1)));
  for (let start = 0; start + SHORTEST * 8 <= soft.length; start++) {
    let sign = 0;
    if (want.every((w, i) => soft[start + i] * w > 0)) sign = 1;
    else if (want.every((w, i) => soft[start + i] * w < 0)) sign = -1; // some converters flip the sound
    if (!sign) continue;
    if (exactly && start + exactly * 8 > soft.length) return [];
    let level = 0;
    for (let i = 0; i < 40; i++) level += Math.abs(soft[start + i]) / 40;
    let end = start + 40;
    while (end < soft.length && Math.abs(soft[end]) > level * 0.35) end++;
    const length = exactly || Math.round((end - start) / 8);
    if (length < SHORTEST) continue;
    return (exactly ? [0] : [0, -1, 1, -2, 2]).map((d) => length + d).filter((n) => n >= SHORTEST && start + n * 8 <= soft.length)
      .map((n) => Uint8Array.from({ length: n }, (_, j) => {
        let byte = 0;
        for (let i = 0; i < 8; i++) byte = (byte << 1) | (soft[start + j * 8 + i] * sign < 0 ? 1 : 0);
        return byte;
      }));
  }
  return [];
}

/** Samples of a WAV this site has just made: 16-bit mono after a 44-byte header. */
export const wavSamples = (buffer) => Float32Array.from(new Int16Array(buffer, 44), (v) => v / 32768);
