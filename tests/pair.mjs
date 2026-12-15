import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
try {
  const host = await b.newPage(),
    pad = await b.newPage()
  for (const p of [host, pad]) {
    p.setDefaultTimeout(5500)
    await p.goto(process.env.BASE || 'http://127.0.0.1:4173/')
  }
  const click = (p, a) =>
    p
      .locator('[data-a="' + a + '"]')
      .first()
      .click()
  await click(host, 'start')
  await click(host, 'lock')
  await click(host, 'pair')
  const code = await host.innerText('dialog h1')
  assert.match(code, /^\d{8}$/)
  await click(pad, 'settings')
  await click(pad, 'join')
  await pad.fill('#code', code)
  await pad.locator('dialog button:not([type])').click()
  await pad.locator('[data-remote="win:1"]').click()

  await host.waitForFunction(() => document.querySelector('[data-a="win:1"] strong')?.textContent === '15')
  await pad.locator('[data-remote="undo"]').click()
  await host.waitForFunction(() => document.querySelector('[data-a="win:1"] strong')?.textContent === '0')
  console.log('Two clients paired, point and undo OK')
} finally {
  await b.close()
}
