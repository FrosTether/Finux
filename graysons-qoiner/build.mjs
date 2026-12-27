// Builds public/ (the page) and worker/manifest.json (every file the Worker may serve, with its SHA-256).
// The Worker reads the manifest as files.mjs, which deploying writes along with the commit public/ is served from.
// usage: node build.mjs [path to a save-garage 1.69.1 checkout]. Without the path, the engine archive already in public/ is kept.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const garage = process.argv[2];
mkdirSync(at('./public'), { recursive: true });
if (garage) execFileSync('python3', ['-I', at('./engine/pack.py'), garage, at('./public/save-engine.pyz')], { stdio: 'inherit' });
if (!existsSync(at('./public/save-engine.pyz'))) throw new Error('No engine archive yet. Give the path to a save-garage checkout.');

const common = { bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'inline', nodePaths: [at('./node_modules')], external: ['/_/*'] };
await build({ ...common, entryPoints: [at('./src/app.js')], outfile: at('./public/app.js') });
await build({ ...common, entryPoints: [at('./src/save-worker.js')], outfile: at('./public/save-worker.js') });
for (const name of ['index.html', 'style.css']) copyFileSync(at('./src/' + name), at('./public/' + name));
copyFileSync(at('./LICENSE'), at('./public/LICENSE.txt'));
copyFileSync(at('./NOTICE'), at('./public/NOTICE.txt'));
copyFileSync(at('./CREDITS.md'), at('./public/CREDITS.txt'));

const own = { '/': 'index.html', '/_/app.js': 'app.js', '/_/style.css': 'style.css', '/_/save-worker.js': 'save-worker.js', '/_/save-engine.pyz': 'save-engine.pyz',
  '/_/LICENSE': 'LICENSE.txt', '/_/NOTICE': 'NOTICE.txt', '/_/CREDITS': 'CREDITS.txt' };
const lock = JSON.parse(readFileSync(at('./package.json'), 'utf8')).dependencies;
const packages = {
  '/_/pyodide/': ['pyodide', '', ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']],
  '/_/face/': ['@vladmandic/face-api', 'dist/', ['face-api.esm.js']],
  '/_/face/ ': ['@vladmandic/face-api', 'model/', ['tiny_face_detector_model-weights_manifest.json', 'tiny_face_detector_model.bin', 'face_landmark_68_model-weights_manifest.json', 'face_landmark_68_model.bin']],
};
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const files = Object.fromEntries(Object.entries(own).map(([route, name]) => [route, { own: name, sha256: hash(at('./public/' + name)) }]));
for (const [route, [name, folder, list]] of Object.entries(packages)) {
  for (const file of list) files[route.trim() + file] = { npm: `${name}@${lock[name]}/${folder}${file}`, sha256: hash(at(`./node_modules/${name}/${folder}${file}`)) };
}
writeFileSync(at('./worker/manifest.json'), JSON.stringify(files, null, 1) + '\n');
console.log(Object.keys(files).length + ' files');
