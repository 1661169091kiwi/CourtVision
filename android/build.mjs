// Android SDK command-line build. Only the optional Grid build fetches LiteRT on first use.
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs'
import { resolve, join, delimiter } from 'node:path'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import '../build.mjs'
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, 'D:/AndroidSDK'].find(
  (p) => p && existsSync(join(p, 'build-tools/35.0.0/aapt2.exe')),
)
if (!sdk) throw Error('Set ANDROID_HOME to a Windows SDK with build-tools 35.0.0 and platform 36')
const tools = join(sdk, 'build-tools/35.0.0')
const api = join(sdk, 'platforms/android-36/android.jar')
const exe = (name) => join(tools, name + '.exe')
const run = (bin, ...args) => execFileSync(bin, args, { stdio: 'inherit', windowsHide: true })
mkdirSync('.scratch', { recursive: true })
const out = mkdtempSync(resolve('.scratch/android-'))
const f = (name) => join(out, name)
const grid = process.argv.includes('--grid')
const target = grid ? 'CourtVision-Grid.apk' : 'CourtVision.apk'
const jars = grid ? ['litert', 'litert-api', 'litert-gpu', 'litert-gpu-api'].map(n => f(n + '.jar')) : []
let manifest = 'android/AndroidManifest.xml'
if (grid) {
  run('python', 'android/grid/package_grid.py', out)
  const xml = readFileSync(manifest, 'utf8')
    .replace('package="app.courtvision.local"', 'package="app.courtvision.grid"')
    .replace('android:name=".CourtActivity"', 'android:name="app.courtvision.local.GridActivity"')
    .replace('android:label="CourtVision"', 'android:label="CourtVision AI"')
    .replace('android:versionName="1.2.1"', 'android:versionName="1.2.1-grid"')
    .replace('<activity ', '<uses-native-library android:name="libOpenCL.so" android:required="false"/><activity ')
  manifest = f('AndroidManifest.xml')
  writeFileSync(manifest, xml)
}
mkdirSync(f('classes'))
run(
  'javac',
  '--release',
  '8',
  '-encoding',
  'UTF-8',
  '-cp',
  [api, ...jars].join(delimiter),
  '-d',
  f('classes'),
  'android/CourtActivity.java',
  ...(grid ? ['android/grid/GridActivity.java'] : []),
)
run('jar', 'cf', f('classes.jar'), '-C', f('classes'), '.')
run(
  'java',
  '-cp',
  join(tools, 'lib/d8.jar'),
  'com.android.tools.r8.D8',
  '--lib',
  api,
  '--min-api',
  '26',
  '--output',
  out,
  f('classes.jar'),
  ...jars,
)
run(exe('aapt2'), 'compile', '--dir', 'android/res', '-o', f('res.zip'))
run(
  exe('aapt2'),
  'link',
  '-I',
  api,
  '--manifest',
  manifest,
  '-A',
  'public',
  '-o',
  f('app.apk'),
  f('res.zip'),
)
run('jar', 'uf', f('app.apk'), '-C', out, 'classes.dex')
if (grid) run('jar', 'uf', f('app.apk'), '-C', out, 'lib', '-C', out, 'assets')
run(exe('zipalign'), '-f', '4', f('app.apk'), f('aligned.apk'))
const privateDir = join(process.env.LOCALAPPDATA || homedir(), 'CourtVision', 'signing')
mkdirSync(privateDir, { recursive: true })
const key = join(privateDir, 'court-local.p12'),
  pw = join(privateDir, 'password')
if (!existsSync(key) && !existsSync(pw))
  writeFileSync(pw, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
process.env.CV_KEY_PASS = readFileSync(pw, 'utf8').trim()
if (!existsSync(key))
  run(
    'keytool',
    '-genkeypair',
    '-keystore',
    key,
    '-storetype',
    'PKCS12',
    '-storepass:env',
    'CV_KEY_PASS',
    '-alias',
    'local',
    '-validity',
    '10000',
    '-keyalg',
    'RSA',
    '-keysize',
    '3072',
    '-dname',
    'CN=CourtVision Local Test',
  )
const sign = (...args) => run('java', '-jar', join(tools, 'lib/apksigner.jar'), ...args)
sign('sign', '--ks', key, '--ks-pass', 'env:CV_KEY_PASS', '--out', f('signed.apk'), f('aligned.apk'))
sign('verify', '--verbose', '--print-certs', f('signed.apk'))
run(exe('zipalign'), '-c', '4', f('signed.apk'))
copyFileSync(f('signed.apk'), target)
console.log('APK ready:', resolve(target))
