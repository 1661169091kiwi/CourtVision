import { build } from 'esbuild'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { cover } from './src/cover.js'
for (const [file, name] of [
  ['@tensorflow/tfjs/dist/tf.min.js', 'tf.min.js'],
  ['lucide/LICENSE', 'icons-license.txt'],
  ['ws/LICENSE', 'ws-license.txt'],
  ['@fontsource-variable/inter/LICENSE', 'font-license.txt'],
  ['@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'inter.woff2'],
])
  copyFileSync('node_modules/' + file, 'public/' + name)
const wasm = [
  'tf-backend-wasm.min.js',
  'tfjs-backend-wasm.wasm',
  'tfjs-backend-wasm-simd.wasm',
  'tfjs-backend-wasm-threaded-simd.wasm',
]
for (const name of wasm)
  copyFileSync('node_modules/@tensorflow/tfjs-backend-wasm/dist/' + name, 'public/' + name)
for (const sport of ['tennis', 'pickle'])
  writeFileSync('public/' + sport + '.svg', cover(sport === 'pickle'))
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  outfile: 'public/app.js',
  minify: true,
  target: 'es2020',
})
export const files = [
  ...wasm,
  'app.js',
  'index.html',
  'app.css',
  'glass.css',
  'glass.js',
  'logo.svg',
  'tennis.svg',
  'pickle.svg',
  'inter.woff2',
  'app.webmanifest',
  'tf.min.js',
  'movenet/model.json',
  ...[1, 2, 3].map((i) => 'movenet/group1-shard' + i + 'of3.bin'),
]
const { createHash } = await import('node:crypto')
const hash = createHash('sha256')
for (const f of files) hash.update(readFileSync('public/' + f))
writeFileSync(
  'public/sw.js',
  "const version='cv-" +
    hash.digest('hex').slice(0, 14) +
    "',files=" +
    JSON.stringify(files) +
    ';\n' +
    readFileSync('src/cache.js', 'utf8'),
)
