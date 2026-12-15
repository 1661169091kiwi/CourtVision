import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 932, height: 430 }, serviceWorkers: 'block' })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  // Feed the real camera code a controlled 30 fps MediaStream. No video file, no playback clock.
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas'),
        ctx = c.getContext('2d')
      c.width = 960
      c.height = 540
      setInterval(() => {
        ctx.fillStyle = '#2567b2'
        ctx.fillRect(0, 0, 960, 540)
        ctx.strokeStyle = 'white'
        ctx.lineWidth = 4
        ctx.beginPath()
        for (const [x, y] of [
          [0.26, 0.18],
          [0.74, 0.18],
          [0.94, 0.9],
          [0.06, 0.9],
          [0.26, 0.18],
        ])
          ctx.lineTo(960 * x, 540 * y)
        ctx.stroke()
        if (!window.motion) return
        const t = ((performance.now() - window.motion) / 1000) % 2.5
        if (t > 1.7) return
        const d = t - 1.2
        const x = 0.92 + d * 0.27,
          y = 0.65 - 0.29 * Math.abs(d) - 0.13 * d * d
        ctx.fillStyle = '#deff18'
        ctx.beginPath()
        ctx.arc(960 * x, 540 * y, 6, 0, 7)
        ctx.fill()
      }, 33)
      return c.captureStream(30)
    }
  })
  await p.goto(process.env.BASE || 'http://127.0.0.1:4173/')
  const click = (a) =>
    p
      .locator('[data-a="' + a + '"]')
      .first()
      .click({ timeout: 5000 })
  await click('start')
  await p.waitForSelector('[data-a=lock]', { timeout: 4000 })
  await click('lock')
  assert.match(await p.innerText('#livebar'), /实时判线/)
  assert.equal(await p.locator('#movie').evaluate((v) => v.srcObject instanceof MediaStream), true)
  await click('big')
  await p.evaluate(() => (window.motion = performance.now()))
  await p.waitForTimeout(4370)
  if (process.env.SNAP) await p.screenshot({ path: '.scratch/live.png' })
  console.log(await p.innerText('#score'), await p.innerText('#events'))
  assert.equal(await p.locator('#events .entry').count(), 2)
  assert.match(await p.locator('[data-a="win:0"]').innerText(), /30/)
  await click('undo')
  assert.match(await p.locator('[data-a="win:0"]').innerText(), /15/)
  assert.deepEqual(errors, [])
  console.log('Live simulated camera: consecutive calls, scoreboard, undo OK')
} finally {
  await b.close()
}
