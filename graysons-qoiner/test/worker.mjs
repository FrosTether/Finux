// The Worker as deployed, for the tests: qoiner.mjs with files.mjs from the manifest, FrostGTA's own module from an
// NILeonida- checkout (FROSTGTA_WEB, its story-editor/web folder), and the network answered from this folder and node_modules.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const web = process.env.FROSTGTA_WEB || at('../../../NILeonida-/story-editor/web');
const folder = mkdtempSync(join(tmpdir(), 'qoiner-'));
const binary = { 'installer.bin': 1, 'generator.bin': 1, 'previous.bin': 1 };
writeFileSync(join(folder, 'worker.mjs'), readFileSync(join(web, 'worker.mjs'), 'utf8').replace(/^import (\w+) from '\.\/(.*?)';/gm, (_, name, path) =>
  `const ${name} = ${binary[path] ? `new TextEncoder().encode(${JSON.stringify(path)})` : JSON.stringify(readFileSync(join(web, path), 'utf8'))};`));
writeFileSync(join(folder, 'files.mjs'), `export const COMMIT = 'test';\nexport const FILES = ${readFileSync(at('../worker/manifest.json'), 'utf8')};\n`);
writeFileSync(join(folder, 'qoiner.mjs'), readFileSync(at('../worker/qoiner.mjs')));
export const ORIGIN_FILES = readFileSync(join(web, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => '/' + l.split(/\s+/)[1]);

globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
const own = async (url) => {
  const path = String(url).replace(/^https:\/\/raw\.githubusercontent\.com\/FrosTether\/Finux\/test\/graysons-qoiner\//, '../')
    .replace(/^https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[^/]+\/)?[^@/]+)@[^/]+\//, '../node_modules/$1/');
  if (!path.startsWith('../')) throw new Error('unexpected request to ' + url);
  return new Response(readFileSync(at(path)));
};
const real = globalThis.fetch;
/** Runs `work` with the Worker's outgoing requests answered by `answer`. */
export async function withFetch(answer, work) {
  globalThis.fetch = answer;
  try { return await work(); } finally { globalThis.fetch = real; }
}
const { default: worker } = await import(pathToFileURL(join(folder, 'qoiner.mjs')));
export default { fetch: (request, env, ctx) => globalThis.fetch === real ? withFetch(own, () => worker.fetch(request, env, ctx)) : worker.fetch(request, env, ctx) };
