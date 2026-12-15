import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
const browser = await chromium.launch({channel:'chrome', args:[
  '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
]})
try {
  const p = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  const errors = []
  p.on('pageerror', err => errors.push(err.message))
  p.setDefaultTimeout(5500)
  const click = a => p.locator('[data-a="'+a+'"]').first().click()
  const seek = async t => {
    await p.locator('#seek').evaluate((bar, value) => {
      bar.value = value
      bar.dispatchEvent(new Event('input'))
    },t)
    await p.waitForFunction(() => !document.querySelector('#movie').seeking)
  }
  const check = async (a,b) => {
    await p.waitForFunction(expected =>
      ['#replayScore b','#score .player strong'].every(selector =>
        Array.from(document.querySelectorAll(selector), n => n.textContent).join('-') === expected
      ), a + '-' + b)
  }
  await p.goto(process.env.BASE || 'http://127.0.0.1:4173/')
  await click('start')
  await p.waitForSelector('[data-a=lock]')
  await click('lock')
  await click('win:0')
  await click('win:1')
  await click('win:0')
  await click('record')
  await p.waitForTimeout(650)
  await click('win:1')
  await p.waitForTimeout(950)
  await click('stopRec')
  await p.waitForTimeout(450)
  await click('win:0')
  await click('end')
  await p.locator('[data-a^="open:"]').first().click()
  await check(30,15)
  await p.waitForFunction(() => +document.querySelector('#seek').max > 1)
  await seek(1.3)
  await check(30,30)
  await seek(0)
  await check(30,15)
  assert.equal(await p.locator('#score .player:disabled').count(),2)
  await click('leave')
  console.log('Late start and early stop preserved the recorded scores')
  await p.setInputFiles('#upload','replay-test.mp4')
  await p.waitForFunction(() => document.querySelector('#movie')?.readyState >= 2)
  assert.equal(await p.locator('#movie').evaluate(v => getComputedStyle(v).opacity),'1')
  assert.equal(await p.locator('#videoMessage').isVisible(),false)
  assert(await p.evaluate(() => {
    const a = document.querySelector('#movie').getBoundingClientRect()
    const b = document.querySelector('#view').getBoundingClientRect()
    return a.width > 250 && Math.abs(a.width-b.width) < 1 && Math.abs(a.height-b.height) < 1
  }))
  await p.locator('#ball').click()
  await click('lock')
  for (let i=0;i<2;i++) {
    await seek(0)
    await check(0,0)
    await click('play')
    await p.waitForFunction(() => document.querySelector('#movie').ended, null, {timeout:10500})
    console.log(await p.innerText('#events'))
    await check(30,0)
    assert.equal(await p.locator('#events .entry').count(), 2)
    await seek(3)
    await check(15,0)
  }
  await click('end')
  console.log('Synthetic MP4: automated calls, repeat playback and rewind OK')
  const video = '.scratch/tennis.mp4'
  if (existsSync(video)) {
    await p.setInputFiles('#upload',video)
    await p.waitForFunction(() => document.querySelector('#movie')?.readyState >= 2)
    await check(0,0)
    await seek(4.5)
    await click('win:1')
    await check(0,15)
    await seek(1.25)
    await check(0,0)
    await click('win:0')
    await check(15,0)
    await seek(5)
    await check(15,15)
    if (process.env.SNAP) await p.screenshot({path:'.scratch/replay-phone.png'})
    for (const width of [320,390,768,1024]) {
      await p.setViewportSize({width,height:844})
      assert(await p.evaluate(()=> document.body.scrollWidth <= innerWidth+1))
    }
    if (process.env.SNAP) await p.screenshot({path:'.scratch/replay-tablet.png'})
    await click('event:0')
    await click('assign:0,1')
    await check(0,15)
    await seek(5)
    await check(0,30)
    await seek(2)
    await click('undo')
    await check(0,0)
    await seek(5)
    await check(0,15)
    await click('end')
    await p.reload()
    await p.locator('[data-a^="open:"]').first().click()
    await check(0,0)
    await p.waitForFunction(() => document.querySelector('#movie').readyState >= 2)
    await seek(5.2)
    await check(0,15)
    await seek(0)
    await p.locator('#ball').click()
    await click('lock')
    await click('play')
    await p.waitForFunction(() => document.querySelector('#movie').currentTime > 4.8, null, {timeout:9500})
    await check(0,15)
    await click('play')
    if (process.env.SNAP) {
      await p.setViewportSize({width:390,height:844})
      await p.screenshot({path:'.scratch/replay-hawk.png'})
    }
    assert.equal(await p.locator('#events .entry').count(),1)
    await click('leave')
    console.log('Imported footage: seek, insertion, correction, undo, persistence, read-only replay OK')
  }
  await p.setInputFiles('#upload',{name:'invalid.mp4',mimeType:'video/mp4',buffer:Buffer.from('broken')})
  await p.waitForFunction(() => document.querySelector('#videoMessage')?.textContent.includes('H.264'))
  assert(await p.locator('#videoMessage').isVisible())
  assert(await p.locator('#ball').isDisabled())
  console.log('Unreadable MP4 displays recovery instructions')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
