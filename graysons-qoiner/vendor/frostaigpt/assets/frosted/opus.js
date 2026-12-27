// Turns a WAV made here into a real .opus file, with the browser's own Opus encoder. The keys are in the
// sound itself, so they survive this. Resolves to null in browsers that can't encode Opus.
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n << 24;
  for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
  return c >>> 0;
});

function page(packets, { granule, serial, sequence, flags }) {
  const lacing = packets.flatMap((p) => [...Array(Math.floor(p.length / 255)).fill(255), p.length % 255]);
  const head = new Uint8Array(27 + lacing.length), view = new DataView(head.buffer);
  head.set([0x4f, 0x67, 0x67, 0x53, 0, flags]);
  view.setBigUint64(6, BigInt(granule), true);
  view.setUint32(14, serial, true); view.setUint32(18, sequence, true);
  head[26] = lacing.length; head.set(lacing, 27);
  const out = concat(head, ...packets);
  let crc = 0;
  for (const b of out) crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ b) & 255]) >>> 0;
  new DataView(out.buffer).setUint32(22, crc, true);
  return out;
}

export async function toOpus(samples) {
  const config = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 48000 };
  if (typeof AudioEncoder === 'undefined' || !(await AudioEncoder.isConfigSupported(config)).supported) return null;
  const packets = [];
  let failure = null;
  const encoder = new AudioEncoder({
    output(chunk) { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); packets.push({ data, frames: Math.round(chunk.duration * 0.048) }); },
    error(e) { failure = e; },
  });
  encoder.configure(config);
  // A tenth of a second of silence at each end, so the encoder's delay can't cut into the first or last bit.
  const padded = new Float32Array(Math.ceil((samples.length + 9600) / 960) * 960);
  padded.set(samples, 4800);
  for (let at = 0; at < padded.length; at += 48000) {
    const data = padded.slice(at, at + 48000);
    const audio = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round(at / 0.048), data });
    encoder.encode(audio); audio.close();
  }
  await encoder.flush(); encoder.close();
  if (failure || !packets.length || packets.some((p) => p.frames !== packets[0].frames)) return null;

  const PRE_SKIP = 312, enc = new TextEncoder();
  const head = concat(enc.encode('OpusHead'), [1, 1, PRE_SKIP & 255, PRE_SKIP >> 8, 0x80, 0xbb, 0, 0, 0, 0, 0]);
  const tags = concat(enc.encode('OpusTags'), [10, 0, 0, 0], enc.encode('Frostchain'), [0, 0, 0, 0]);
  const serial = crypto.getRandomValues(new Uint32Array(1))[0];
  const pages = [page([head], { granule: 0, serial, sequence: 0, flags: 2 }), page([tags], { granule: 0, serial, sequence: 1, flags: 0 })];
  let granule = 0;
  for (let i = 0; i < packets.length; i += 25) {
    const group = packets.slice(i, i + 25);
    granule += group.reduce((n, p) => n + p.frames, 0);
    pages.push(page(group.map((p) => p.data), { granule, serial, sequence: pages.length, flags: i + 25 >= packets.length ? 4 : 0 }));
  }
  return concat(...pages);
}
