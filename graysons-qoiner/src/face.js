// The optional face scan. It runs on this device: the pictures go from the camera to memory and nowhere else, and only
// seven coarse steps (-2 to 2) come out. It can't recognise anyone, and nothing here is used to make a key.
import { FEATURES } from './avatar.js';

// Each ratio's middle value and the change that counts as one step.
const SCALE = {
  jaw: [0.755, 0.035], length: [0.86, 0.045], gap: [0.275, 0.014], eyes: [0.076, 0.009], nose: [0.185, 0.014], mouth: [0.365, 0.026], brow: [0.15, 0.018],
};
const gapOf = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (...p) => ({ x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length });

/** Seven ratios from the usual 68 face points, or null when the head is turned too far to measure. */
export function measure(p) {
  const width = gapOf(p[0], p[16]), left = mid(...p.slice(36, 42)), right = mid(...p.slice(42, 48));
  if (!(width > 0)) return null;
  const turn = gapOf(p[30], p[2]) / gapOf(p[30], p[14]);
  if (!(turn > 0.62 && turn < 1.6)) return null;
  const open = (a, b, c, d) => (gapOf(p[a], p[b]) + gapOf(p[c], p[d])) / 2;
  return {
    jaw: gapOf(p[4], p[12]) / width, length: gapOf(mid(p[21], p[22]), p[8]) / width, gap: gapOf(p[39], p[42]) / width,
    eyes: (open(37, 41, 38, 40) + open(43, 47, 44, 46)) / 2 / width, nose: gapOf(p[31], p[35]) / width, mouth: gapOf(p[48], p[54]) / width,
    brow: (gapOf(p[19], left) + gapOf(p[24], right)) / 2 / width,
  };
}

/** The middle of several measurements, as steps. */
export function steps(list) {
  return Object.fromEntries(Object.keys(FEATURES).map((k) => {
    const all = list.map((m) => m[k]).sort((a, b) => a - b), [centre, one] = SCALE[k];
    return [k, Math.max(-2, Math.min(2, Math.round((all[all.length >> 1] - centre) / one))) + 0];
  }));
}

let ready;
async function detector() {
  ready ??= (async () => {
    const api = await import(/* @vite-ignore */ '/_/face/face-api.esm.js');
    await api.nets.tinyFaceDetector.loadFromUri('/_/face');
    await api.nets.faceLandmark68Net.loadFromUri('/_/face');
    return api;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

/** `source` is a video or image element. */
export async function look(source) {
  const api = await detector();
  const faces = await api.detectAllFaces(source, new api.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 })).withFaceLandmarks();
  if (faces.length !== 1) return { problem: faces.length ? 'There’s more than one face in view.' : 'No face found. Face the camera in even light.' };
  const found = measure(faces[0].landmarks.positions);
  return found ? { found } : { problem: 'Look straight at the camera.' };
}
