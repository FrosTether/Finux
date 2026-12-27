// Runs the save engine, which is Python, in a web worker on this device. No save or key leaves the page.
import { loadPyodide } from '/_/pyodide/pyodide.mjs';
import { ctr } from '@noble/ciphers/aes.js';

let bridge;
async function start() {
  const [py, engine] = await Promise.all([
    loadPyodide({ indexURL: '/_/pyodide/' }),
    fetch('/_/save-engine.pyz').then((r) => { if (!r.ok) throw new Error('The save tools didn’t download. Try again.'); return r.arrayBuffer(); }),
  ]);
  py.registerJsModule('qoiner_js', { ctr: (key, counter, data) => ctr(key.toJs(), counter.toJs()).encrypt(data.toJs()) });
  py.unpackArchive(engine, 'zip', { extractDir: '/engine' });
  py.runPython('import sys; sys.path.insert(0, "/engine")');
  return py.pyimport('qoiner_bridge');
}
const bytes = (proxy) => { const out = proxy.toJs(); proxy.destroy(); return out; };

const steps = {
  slots: (b, { data }) => JSON.parse(b.slots(data)),
  open: (b, { data, slot, key }) => JSON.parse(b.open_slot(data, slot, key ?? null)),
  practice: (b) => bytes(b.practice()),
  make(b, { options }) {
    const result = b.make(JSON.stringify(options)), [name, packed, report] = [result.get(0), result.get(1), result.get(2)];
    result.destroy();
    return { name, data: packed instanceof Uint8Array ? packed : bytes(packed), report: JSON.parse(report) };
  },
};
self.onmessage = async ({ data: { id, step, ...rest } }) => {
  try {
    bridge ??= start().catch((e) => { bridge = null; throw e; });
    self.postMessage({ id, ok: steps[step](await bridge, rest) });
  } catch (e) {
    // A Python error's last line is "module.Class: message"; the message is written for the person.
    const last = String(e.message).trim().split('\n').pop(), text = e.type ? last.replace(/^[\w.]+: ?/, '') : e.message;
    let said = text;
    try { said = (await bridge).message(text) || text; } catch { /* the engine never started */ }
    self.postMessage({ id, error: said || 'That didn’t work.' });
  }
};
