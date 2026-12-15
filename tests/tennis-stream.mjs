// Pass a real, 1x video through a camera MediaStream. Only this harness knows the labels.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { plane } from '../src/vision.js'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
const dir = '.scratch'
mkdirSync(dir, { recursive: true })
const second = process.argv.includes('--second')
const fps = second ? 50 : 30
const file = dir + (second ? '/extra7.mp4' : '/tennis.mp4')
const source = second
  ? 'https://raw.githubusercontent.com/anshkamkhalia/TennisTracker/HEAD/api/test_videos/videoplayback7.mp4'
  : 'https://raw.githubusercontent.com/abdullahtarek/tennis_analysis/main/input_videos/input_video.mp4'
const expected = second
  ? '5b3c706f605b4beb22eed2cb1d0c8effab96a6c58d68359767ea09d435976b08'
  : '5f2584a2010864d5d8624c325d7f0571d48bd0756164657ef603dc8a97bab22d'
if (!existsSync(file)) {
  const res = await fetch(source)
  if (!res.ok) throw Error(res.statusText)
  writeFileSync(file, Buffer.from(await res.arrayBuffer()))
}
assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), expected)
const js = (
  await build({
    stdin: {
      contents: readFileSync('src/main.js', 'utf8') + '\nwindow.inspectStage=()=>stage;',
      resolveDir: 'src',
    },
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2020',
  })
).outputFiles[0].text
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
let worker
let batches = 0
try {
  const page = await b.newPage({ serviceWorkers: 'block', viewport: { width: 1100, height: 850 } })
  page.setDefaultTimeout(18000)
  page.on('pageerror', console.error)
  if (process.argv.includes('--grid')) {
    worker = spawn('python', ['-u', 'tests/grid_inference.py', '--stream'],
      { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
    const output = createInterface(worker.stdout)
    await page.exposeFunction('runGrid', async frames => {
      const result = once(output, 'line')
      worker.stdin.write(JSON.stringify(frames) + '\n')
      const [line] = await result
      batches++
      return JSON.parse(line)
    })
    await page.addInitScript(() => {
      window.CourtGrid = {
        submit(id, ...frames) {
          window.runGrid(frames).then(p => window.courtGridResult?.(id, p, 'CPU'))
          return true
        },
      }
    })
  }
  await page.route('**/app.js', (route) => route.fulfill({ contentType: 'text/javascript', body: js }))
  await page.goto(process.env.BASE || 'http://127.0.0.1:4173/')
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.id = 'fixture'
    document.body.append(input)
  })
  await page.setInputFiles('#fixture', file)
  await page.evaluate((fps) => {
    window.fps = fps
  }, fps)
  await page.evaluate(async () => {
    const v = document.createElement('video')
    v.src = URL.createObjectURL(document.querySelector('#fixture').files[0])
    v.muted = true
    v.playsInline = true
    await new Promise((ok, fail) => {
      v.onloadeddata = ok
      v.onerror = fail
    })
    v.currentTime = 0.01
    await new Promise((ok) => (v.onseeked = ok))
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    const ctx = c.getContext('2d')
    const stream = c.captureStream(0),
      track = stream.getVideoTracks()[0]
    function emit() {
      ctx.drawImage(v, 0, 0)
      ctx.fillStyle = 'black'
      ctx.fillRect(0, 0, 1, 1)
      track.requestFrame()
    }
    const pre = setInterval(emit, 33)
    navigator.mediaDevices.getUserMedia = async () => stream
    window.pump = async () => {
      const s = window.inspectStage()
      if (!(s.v.srcObject instanceof MediaStream) || s.file || s.demo || !s.live)
        throw Error('Missing camera path')
      const events = [],
        trace = []
      const gridLog = []
      if (window.CourtGrid) {
        const receive = s.refineTrack.bind(s)
        s.refineTrack = (ts, ps) => {
          gridLog.push({
            frames: ts.map(t => Math.round((t - base) * window.fps)),
            latency: +(s.time - ts[4]).toFixed(3),
            points: ps.map(([p,x,y]) => [+p.toFixed(2),Math.round(x*960),Math.round(y*540)]),
          })
          receive(ts, ps)
        }
      }
      let base = s.time
      const original = s.notify.bind(s),
        step = s.track.bind(s)
      s.notify = (a, e) => {
        if (a === 'candidate') events.push({ ...e, t: e.t - base })
        original(a, e)
      }
      s.track = (t) => {
        step(t)
        const p = s.path.at(-1)
        if (p?.t === t)
          trace.push([Math.round((t - base) * window.fps), Math.round(p.x * 960), Math.round(p.y * 540)])
      }
      clearInterval(pre)
      let count = 0
      function send() {
        if (count === 0) base = s.time
        emit()
        count++
        if (!v.ended) v.requestVideoFrameCallback(send)
      }
      v.requestVideoFrameCallback(send)
      await new Promise((ok, fail) => {
        v.onended = ok
        v.play().catch(fail)
      })
      const tail = window.CourtGrid ? 950 : 180
      await new Promise((ok) => setTimeout(ok, tail))
      return {
        tracker: s.grid?.label,
        gridLog,
        q: s.q,
        count,
        events,
        trace,
        recorded: s.s.events,
        elapsed: s.time - base - tail / 1000,
        score: document.querySelector('#score').innerText,
      }
    }
  })
  const click = (a) =>
    page
      .locator('[data-a="' + a + '"]')
      .first()
      .click()
  await click('start')
  await page.waitForTimeout(650)

  await page.waitForSelector('[data-a=lock]', { timeout: 3000 })
  await click('side') // serve from far court

  await click('detect')
  const detected = (await page.innerText('#toast')).startsWith('已识别')
  if (!detected) {
    // Reproduce the same four user taps that the UI requests, using only
    // court corners measured in the opening frame, never ball locations.
    const r = await page.locator('#view').boundingBox()
    const corners = second
      ? [
          [319, 109],
          [641, 110],
          [813, 425],
          [163, 424],
        ]
      : [
          [287, 151],
          [667, 151],
          [783, 427],
          [181, 427],
        ]
    for (const [x, y] of corners)
      await page.mouse.click(r.x + (x * r.width) / 960, r.y + (y * r.height) / 540)
  }
  await click('lock')
  const result = await page.evaluate(() => window.pump())
  const H = plane(result.q)
  // Manual frame inspection at 960x540, zero-based, approx. ±2 frames.
  const gt = second
    ? [
        [16, 540, 260],
        [100, 428, 124],
      ]
    : [
        [2, 443, 324],
        [47, 472, 161],
        [81, 360, 365],
        [115, 344, 178],
        [170, 592, 362],
        [201, 605, 175],
      ]
  const used = new Set()
  const checks = gt.map(([frame, x, y]) => {
    let match
    for (const e of result.events) {
      const [a, b] = H.at(...e.pos)
      const error = Math.hypot(a * 960 - x, b * 540 - y)
      if (Math.abs(e.t * fps - frame) <= Math.round(fps * 0.1333) && error <= 30 && !used.has(e)) {
        match = { foundFrame: Math.round(e.t * fps), errorPx: +error.toFixed(1), status: e.status }
        used.add(e)
        break
      }
    }
    return { frame, x, y, ...match }
  })
  const summary = {
    tracker: result.tracker,
    gridLog: result.gridLog,
    batches,
    calibration: detected ? 'auto' : 'manual',
    source,
    sha256: expected,
    fps,
    frames: result.count,
    seconds: +result.elapsed.toFixed(2),
    matches: used.size,
    misses: gt.length - used.size,
    falsePositives: result.events.length - used.size,
    checks,
    events: result.events,
    recorded: result.recorded,
    score: result.score,
    q: result.q,
  }
  console.log(
    JSON.stringify({
      calibration: summary.calibration,
      matches: summary.matches,
      misses: summary.misses,
      extras: summary.falsePositives,
      tracker: result.tracker,
      batches,
      gridEvents: result.events.filter(e => e.model).length,
      frames: summary.frames,
      seconds: summary.seconds,
      scored: summary.recorded.filter((e) => e.winner != null || e.type === 'fault'),
    }),
  )
  const filename = process.env.RUN_NAME || (worker ? 'grid-' : '') + (second ? 'holdout' : 'actual')
  writeFileSync(
    dir + '/' + filename + '.json',
    JSON.stringify({ ...summary, trace: result.trace }, null, 2),
  )
  assert.ok(
    result.count > (second ? 88 : 155) && Math.abs(result.elapsed - (second ? 2.84 : 214 / 30)) < 0.6,
    'Cannot validate at realtime speed',
  )
  if (worker) assert.ok(batches > 0, 'No GridTrackNet batches completed')
  assert.equal(summary.recorded.filter(e => e.winner != null || e.type === 'fault').length, 0)
} finally {
  worker?.kill()
  await b.close()
}
