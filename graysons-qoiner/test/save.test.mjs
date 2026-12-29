// The engine archive as the page runs it: engine_test.py inside Pyodide, with the page's own AES in place of Python's.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createCipheriv, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { ctr } from '@noble/ciphers/aes.js';
import { loadPyodide } from 'pyodide';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));

test('AES-256-CTR matches OpenSSL, also when the counter carries', () => {
  for (const counter of [randomBytes(16), Buffer.alloc(16, 255)]) {
    const key = randomBytes(32), data = randomBytes(5000), c = createCipheriv('aes-256-ctr', key, counter);
    assert.deepEqual(Buffer.from(ctr(key, counter).encrypt(data)), Buffer.concat([c.update(data), c.final()]));
  }
});

test('the save step in Pyodide', async () => {
  const lines = [], py = await loadPyodide({ stdout: (l) => lines.push(l), stderr: (l) => lines.push(l) });
  py.registerJsModule('qoiner_js', { ctr: (key, counter, data) => ctr(key.toJs(), counter.toJs()).encrypt(data.toJs()) });
  py.unpackArchive(new Uint8Array(readFileSync(at('../public/save-engine.pyz'))), 'zip', { extractDir: '/engine' });
  py.FS.mkdir('/test');
  for (const name of readdirSync(at('.')).filter((n) => /\.(py|json)$/.test(n))) py.FS.writeFile('/test/' + name, readFileSync(at(name)));
  const ok = py.runPython(`
import sys, unittest
sys.argv = ['engine_test.py', '/engine']
sys.path[:0] = ['/test']
import engine_test
unittest.TextTestRunner(stream=sys.stdout).run(unittest.defaultTestLoader.loadTestsFromModule(engine_test)).wasSuccessful()`);
  assert.ok(ok, lines.join('\n'));
});
