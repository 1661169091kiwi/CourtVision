// Fixed-size batches for the optional Android research build. The color tracker
// keeps running while inference is in flight. Times always refer to capture.
let request = 0

export function refine(samples, times, points) {
  const changes = new Map()
  for (let i = 0; i < points.length; i++) {
    const [confidence, x, y] = points[i]
    if (!(confidence >= 0.35 && x >= 0 && x <= 1 && y >= 0 && y <= 1)) continue
    // Keep weaker predictions only if the neighboring samples support them.
    const supported = [points[i - 1], points[i + 1]].some(
      p => p && p[0] >= 0.35 && Math.hypot(x - p[1], y - p[2]) < 0.09,
    )
    if (!supported && confidence < 0.7) continue
    changes.set(times[i], { t: times[i], x, y, r: 0, confidence })
  }
  for (const sample of samples) {
    const prediction = changes.get(sample.t)
    if (prediction) sample.p = prediction
  }
  return changes.size
}

export function trajectory(samples, end) {
  const path = []
  for (let i = end; i >= 0; i--) {
    const p = samples[i].p
    if (!p) continue
    const next = path.at(-1)
    if (next && (next.t - p.t > 0.15 || Math.hypot(next.x - p.x, next.y - p.y) > 0.17)) break
    path.push(p)
  }
  return path.reverse()
}

export class GridTracker {
  constructor(bridge, receive) {
    this.bridge = bridge
    this.receive = receive
    this.frames = []
    this.lastSent = -Infinity
    this.encoding = 0
    this.slow = 0
    this.canvas = document.createElement('canvas')
    this.canvas.width = 768
    this.canvas.height = 432
    this.ctx = this.canvas.getContext('2d', { alpha: false })
    this.label = 'AI 启动中'
    this.result = (id, points, device) => {
      if (!this.active || id !== this.active.id || this.stopped) return
      const { times, start } = this.active
      clearTimeout(this.timer)
      this.active = null
      if (points?.length !== 5) return this.stop()
      if (performance.now() - start > 800 || times[4] - times[0] > 0.36) {
        if (++this.slow >= 2) return this.stop()
      } else {
        this.slow = 0
        this.label = 'AI 辅助 · ' + device
        this.receive(times, points)
      }
      this.send()
    }
    this.timer = setTimeout(() => this.stop(), 5000)
    window.courtGridResult = this.result
  }
  add(t, source, lost = false, tracking = false) {
    if (this.stopped || this.encoding >= 3) return
    if (t - this.frames.at(-1)?.t > 0.3) {
      this.frames = []
      this.recovery = null
    }
    const item = { t, tracking }
    this.frames.push(item)
    if (this.frames.length > 8) this.frames.shift()
    // Keep the last known position and four following frames. Ignore
    // isolated gaps when the basic tracker immediately recovers.
    if (tracking) this.lastSeen = t
    if (lost && this.frames.length >= 2) {
      this.recovery = this.frames.slice(-2)
    } else if (this.recovery && this.recovery.length < 5) this.recovery.push(item)
    this.ctx.drawImage(source, 0, 0, 768, 432)
    this.encoding++
    this.canvas.toBlob(blob => {
      if (!blob || this.stopped) return this.stop()
      const reader = new FileReader()
      reader.onload = () => {
        this.encoding--
        item.data = reader.result.split(',')[1]
        this.send()
      }
      reader.onerror = () => this.stop()
      reader.readAsDataURL(blob)
    }, 'image/jpeg', 0.96)
  }
  send() {
    if (this.stopped || this.active) return
    const latest = this.frames.at(-1)?.t
    if (this.recovery && latest - this.recovery.at(-1).t > 0.55) this.recovery = null
    if (this.recovery) {
      if (this.recovery.length < 5 || this.recovery.some(f => !f.data)) return
      const group = this.recovery
      this.recovery = null
      if (group.slice(2).filter(f => f.tracking).length < 2) return this.submit(group)
    }
    if (this.frames.length < 5) return
    if (Number.isFinite(this.lastSent) &&
        (latest - this.lastSeen < 0.3 || latest - this.lastSent < 1.2)) return
    let ready = this.frames.findIndex(f => !f.data)
    if (ready < 0) ready = this.frames.length
    if (ready < 5) return
    const group = this.frames.slice(ready - 5, ready)
    if (group[0].t <= this.lastSent) return
    this.submit(group)
  }
  submit(group) {
    this.lastSent = group[4].t
    const id = ++request
    this.active = { id, times: group.map(f => f.t), start: performance.now() }
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.stop(), 4000)
    try {
      if (!this.bridge.submit(id, ...group.map(f => f.data))) {
        this.active = null
      }
    } catch {
      this.stop()
    }
  }
  stop() {
    this.label = '基础追踪'
    this.stopped = true
    this.frames = []
    this.recovery = null
    clearTimeout(this.timer)
    if (window.courtGridResult === this.result) delete window.courtGridResult
  }
}
