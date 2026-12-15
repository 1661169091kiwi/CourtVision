import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

mkdirSync('.scratch', {recursive:true})
const data = mkdtempSync(resolve('.scratch/win-test-'))
const launch = () => electron.launch({
  executablePath: resolve('dist/CourtVision/CourtVision.exe'),
  args: ['--user-data-dir=' + data, '--use-fake-device-for-media-stream'],
  timeout: 20000,
})
let app = await launch()
try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  const click = a => page.locator('[data-a="'+a+'"]').first().click()
  await page.waitForSelector('[data-a="import"]')
  assert.equal(page.url(), 'court://local/')
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  await page.screenshot({path:'.scratch/windows-home.png'})
  await click('start')
  await page.waitForSelector('[data-a="lock"]')
  await click('lock')
  assert.equal(await page.locator('[data-a="pair"]').count(),0)
  await click('win:0')
  await click('end')
  await page.setInputFiles('#upload','replay-test.mp4')
  await page.waitForFunction(() => document.querySelector('#movie')?.videoWidth === 960)
  await page.locator('#ball').click()
  await click('lock')
  await click('play')
  await page.waitForFunction(() => document.querySelector('#movie').ended)
  assert.equal(await page.locator('#replayScore b').first().textContent(),'30')
  await page.screenshot({path:'.scratch/windows-replay.png'})
  await click('end')
  await page.waitForSelector('[data-a^="open:"]')
  await app.close()
  app = await launch()
  const replay = await app.firstWindow()
  await replay.locator('[data-a^="open:"]').first().click({timeout:8000})
  await replay.waitForFunction(() => document.querySelector('#movie')?.readyState >= 2, null, {timeout:8000})
  console.log('Windows packaged app: local camera, scoring, MP4, replay, restart and storage OK')
} finally {
  await app.close()
}
