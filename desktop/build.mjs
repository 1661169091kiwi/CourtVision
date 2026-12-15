import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { Data, Resource, NtExecutable, NtExecutableResource } from 'resedit'
import { files } from '../build.mjs'

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Build on Windows x64')
const require = createRequire(import.meta.url)
const exe = require('electron')
const { name, productName, version, main } = require('./package.json')
const dest = resolve('dist/CourtVision')
const app = join(dest, 'resources/app')
function copy(src, target) {
  mkdirSync(dirname(target), {recursive:true})
  copyFileSync(src, target)
}
const runtime = dirname(exe)
for (const entry of readdirSync(runtime, {recursive:true, withFileTypes:true})) {
  if (!entry.isFile() || ['electron.exe', 'default_app.asar'].includes(entry.name)) continue
  const file = join(entry.parentPath, entry.name)
  copy(file, join(dest, file.slice(runtime.length + 1)))
}
for (const file of [...files, 'NOTICES.md', 'Apache-2.0.txt', 'icons-license.txt', 'font-license.txt', 'ws-license.txt'])
  copy('public/' + file, join(app, 'public', file))
for (const file of [main, 'court.ico']) copy('desktop/' + file, join(app, file))
writeFileSync(join(app, 'package.json'), JSON.stringify({name, productName, version, main}))

const binary = NtExecutable.from(readFileSync(exe), {ignoreCert: true})
const resources = NtExecutableResource.from(binary)
const group = Resource.IconGroupEntry.fromEntries(resources.entries)[0]
const icons = Data.IconFile.from(readFileSync('desktop/court.ico')).icons
Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons.map(i => i.data))
const info = Resource.VersionInfo.fromEntries(resources.entries)[0]
info.setFileVersion(version)
info.setProductVersion(version)
info.setStringValues({lang:1033, codepage:1200}, {
  FileDescription: productName, ProductName: productName, OriginalFilename: 'CourtVision.exe',
  InternalName: productName, CompanyName: productName,
})
info.outputToResourceEntries(resources.entries)
resources.outputResource(binary)
writeFileSync(join(dest, 'CourtVision.exe'), Buffer.from(binary.generate()))
const archive = resolve('dist/CourtVision-Windows-x64.zip')
execFileSync('tar.exe', ['-a', '-cf', archive, '-C', dirname(dest), 'CourtVision'], {windowsHide:true})
console.log(archive)
