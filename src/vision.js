export const defaults = () => [
  [0.26, 0.18],
  [0.74, 0.18],
  [0.94, 0.9],
  [0.06, 0.9],
]
export function valid(q) {
  return q.every(([x, y], i) => {
    const [a, b] = q[(i + 1) % 4],
      [c, d] = q[(i + 2) % 4]
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 && (a - x) * (d - y) - (b - y) * (c - x) > 0.018
  })
}
// Unit court -> image. Inversion is solved at the requested image position.
export function plane([[a, b], [c, d], [e, f], [g, h]]) {
  const k = a - c + e - g,
    l = b - d + f - h,
    det = (c - e) * (h - f) - (g - e) * (d - f)
  const u = (k * (h - f) - l * (g - e)) / det,
    v = ((c - e) * l - (d - f) * k) / det
  const A = c - a + c * u,
    B = g - a + g * v,
    C = d - b + d * u,
    D = h - b + h * v
  return {
    at(x, y) {
      const t = 1 + u * x + v * y
      return [(A * x + B * y + a) / t, (C * x + D * y + b) / t]
    },
    inv(x, y) {
      const i = A - u * x,
        j = B - v * x,
        m = C - u * y,
        n = D - v * y,
        r = i * n - j * m
      return [((x - a) * n - (y - b) * j) / r, ((y - b) * i - (x - a) * m) / r]
    },
  }
}
export function lines(sport) {
  const t = sport === 'tennis',
    a = t ? 0.125 : 0,
    b = t ? 5.485 / 23.77 : 15 / 44
  const l = [
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [1, 1, 0, 1],
    [0, 1, 0, 0],
    [0, 0.5, 1, 0.5],
    [a, b, 1 - a, b],
    [a, 1 - b, 1 - a, 1 - b],
  ]
  return l.concat(
    t
      ? [
          [a, 0, a, 1],
          [1 - a, 0, 1 - a, 1],
          [0.5, b, 0.5, 1 - b],
        ]
      : [
          [0.5, 0, 0.5, b],
          [0.5, 1 - b, 0.5, 1],
        ],
  )
}
// Outer white lines of a fixed, roughly level camera. Reject sparse or inconsistent edges.
export function calibrate({ data, width: w, height: h }) {
  const rows = []
  for (let y = 0; y < h; y++) {
    let min = w,
      max = -1,
      n = 0
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        r = data[i],
        g = data[i + 1],
        b = data[i + 2]
      if (Math.min(r, g, b) > 156 && Math.max(r, g, b) - Math.min(r, g, b) < 66) {
        n++
        min = Math.min(min, x)
        max = x
      }
    }
    if (n > w * 0.19 && max - min > w * 0.26 && n / (max - min) > 0.5) rows.push([y, min, max, n])
  }
  if (!rows.length) return
  const strongest = (ys) => ys.reduce((a, b) => (b[3] > a[3] ? b : a))
  const top = strongest(rows.filter((r) => r[0] <= rows[0][0] + h * 0.02))
  const bottom = strongest(rows.filter((r) => r[0] >= rows.at(-1)[0] - h * 0.02))
  if (
    bottom[0] - top[0] < 0.26 * h ||
    bottom[2] - bottom[1] < (top[2] - top[1]) * 0.96 ||
    top[3] > w * 0.91 ||
    Math.abs(top[2] + top[1] - bottom[2] - bottom[1]) > w * 0.4
  )
    return
  const q = [top, bottom].flatMap(([y, x, r], i) =>
    i
      ? [
          [r / w, y / h],
          [x / w, y / h],
        ]
      : [
          [x / w, y / h],
          [r / w, y / h],
        ],
  )
  if (valid(q)) return q
}
// Under fast motion the ball often appears nearly white. Difference against a
// short history rejects static scoreboards and court markings without a model.
export function findBall({ data, width: w, height: h }, last, memory = {}, q = defaults()) {
  if (memory.w !== w || memory.h !== h)
    Object.assign(memory, { w, h, mask: new Uint8Array(w * h), queue: new Int32Array(w * h), history: [] })
  const { mask, queue, history } = memory
  const old = history[0]
  history.push(data)
  if (history.length > 3) history.shift()
  if (!old) return
  const first = Math.floor(w * h * Math.max(0, q[0][1] - 0.15))
  const end = Math.min(w * h, Math.ceil(w * h * (q[2][1] + 0.11)))
  for (let i = first; i < end; i++) {
    const j = i * 4,
      r = data[j],
      g = data[j + 1],
      b = data[j + 2]
    if (g < 128 || r < 85 || g < b - 37 || (g - r < 11 && g - b < 55)) continue
    if (g - old[j + 1] > 27 || (r - old[j] > 42 && g - b > 48)) mask[i] = 1
  }
  let best,
    top = 0
  const H = plane(q)
  for (let i = first; i < end; i++) {
    if (!mask[i]) continue
    let n = 1,
      sx = 0,
      sy = 0,
      x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0,
      glow = 0,
      color = 0
    mask[i] = 0
    queue[0] = i
    for (let j = 0; j < n; j++) {
      const p = queue[j],
        x = p % w,
        y = Math.floor(p / w)
      sx += x
      sy += y
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      const r = data[p * 4],
        g = data[p * 4 + 1],
        b = data[p * 4 + 2]
      color = Math.max(color, g - r + 0.45 * (g - b))
      glow = Math.max(glow, g + 0.6 * (g - r) + 0.65 * (g - b))
      for (const z of [p - 1, p + 1, p - w, p + w])
        if (mask[z]) {
          mask[z] = 0
          queue[n++] = z
        }
    }
    const dx = x1 - x0 + 1,
      dy = y1 - y0 + 1
    if (n < 3 || Math.max(dx, dy) > w * 0.035 || Math.min(dx, dy) < 2 || n < dx * dy * 0.24 || glow < 158)
      continue
    const x = sx / n / w,
      y = sy / n / h
    const [across, depth] = H.inv(x, y)
    // Bright shoes at the far baseline otherwise capture the tracker before a serve.
    if (depth < 0.022 && glow < 310 && color < 58) continue
    if ((depth > 0.978 || depth < -0.15 || across < -0.08 || across > 1.08) && glow < 325) continue
    if (color < 19 && glow < 300) continue
    const distance = last ? Math.hypot(x - last.x, y - last.y) : 0
    if (distance > 0.085 && glow < 340) continue
    const value = ((glow - 138 + color) * Math.min(1, n / 4)) / (1 + distance * 17)
    if (value > top) {
      top = value
      best = { x, y, r: Math.min(dx, dy) / 2 / h }
    }
  }
  return best
}
export function bounce(path, q = defaults()) {
  if (path.length < 5) return
  const e = path.at(-1)
  const recent = path.filter((p) => p.t >= e.t - 0.27)
  const net = plane(q).at(0.5, 0.5)[1]
  let best,
    quality = 0
  for (const c of recent) {
    if (e.t - c.t < (c.y > net ? 0.068 : 0.055) || e.t - c.t > 0.122) continue
    const a = recent.find((p) => p.t <= c.t - 0.05 && p.t >= c.t - 0.118)
    if (!a || [a, e].some((p) => Math.hypot(p.x - c.x, p.y - c.y) > 0.2)) continue
    const before = (c.y - a.y) / (c.t - a.t),
      after = (e.y - c.y) / (e.t - c.t)
    const change = before - after
    const x1 = (c.x - a.x) / (c.t - a.t),
      x2 = (e.x - c.x) / (e.t - c.t)
    if (change < (c.y > net ? 0.32 : 0.2) || Math.abs(x1 - x2) > 0.42) continue
    if (c.y < net && Math.abs(before) < 0.07 && after > -0.23) continue
    if (c.y > net) {
      // A racket can reverse the lateral direction. A bounce normally preserves it.
      if (x1 * x2 < -0.002 || after < -1.12) continue
      // Reject an early candidate when the ball continued well below it
      // before a racket redirected the shot. Check the intermediate samples.
      if (recent.some(p => p.t > c.t && p.y - c.y > 0.025)) continue
      const peak = recent.filter(p => p.t >= c.t).reduce((a, b) => b.y > a.y ? b : a)
      if (x1 * (e.x - peak.x) < -0.0004 && peak.y - e.y > 0.025) continue
      if (before < 0.18 || after > 0.19 || -after > before * 1.6) continue
    } else if (before < -0.23 || after > -0.115) continue
    if (change > quality) {
      quality = change
      best = c
    }
  }
  return best
}

export function call([x, y], s) {
  const a = s.sport === 'tennis' && !s.double ? 0.125 : 0
  const margin = Math.min(x - a, 1 - a - x, y, 1 - y)
  return Math.abs(margin) < 0.035 ? '待确认' : margin > 0 ? '界内' : '界外'
}
export function angle(a, b, c) {
  if (!a || !b || !c) return
  const dot = (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])
  const z = Math.hypot(a[0] - b[0], a[1] - b[1]) * Math.hypot(c[0] - b[0], c[1] - b[1])
  return z ? Math.round((Math.acos(Math.max(-1, Math.min(1, dot / z))) * 180) / Math.PI) : null
}
let loading
function load() {
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const js = document.createElement('script')
      js.src = 'tf.min.js'
      js.onerror = reject
      js.onload = () => {
        const wasm = document.createElement('script')
        wasm.src = 'tf-backend-wasm.min.js'
        wasm.onerror = resolve
        wasm.onload = resolve
        document.head.append(wasm)
      }
      document.head.append(js)
    })
      .then(async () => {
        if (window.tf.wasm) await window.tf.setBackend('wasm').catch(() => false)
        await window.tf.ready()
        return window.tf.loadGraphModel('movenet/model.json')
      })
      .catch((err) => {
        loading = null
        throw err
      })
  return loading
}
export async function pose(frame) {
  const model = await load(),
    tf = window.tf
  const scale = 256 / Math.max(frame.width, frame.height)
  const w = Math.round(frame.width * scale),
    h = Math.round(frame.height * scale),
    W = Math.ceil(w / 32) * 32,
    H = Math.ceil(h / 32) * 32
  const input = tf.tidy(() =>
    tf.image
      .resizeBilinear(tf.browser.fromPixels(frame), [h, w])
      .pad([
        [0, H - h],
        [0, W - w],
        [0, 0],
      ])
      .toInt()
      .expandDims(),
  )
  let output
  try {
    output = model.execute(input)
    const data = await output.data(),
      people = []
    for (let i = 0; i < data.length; i += 56) {
      if (data[i + 55] < 0.21) continue
      const pts = Array.from({ length: 17 }, (_, j) =>
        data[i + j * 3 + 2] > 0.26 ? [(data[i + j * 3 + 1] * W) / w, (data[i + j * 3] * H) / h] : null,
      )
      const xy = pts.map((p) => p && [p[0] * w, p[1] * h])
      const knee = angle(xy[12], xy[14], xy[16]) || angle(xy[11], xy[13], xy[15])
      const elbow = angle(xy[6], xy[8], xy[10]) || angle(xy[5], xy[7], xy[9])
      const feet = pts.slice(15).filter(Boolean)
      const foot = feet.length
        ? [feet.reduce((a, b) => a + b[0], 0) / feet.length, Math.max(...feet.map((p) => p[1]))]
        : null
      people.push({ pts, knee, elbow, foot, size: data[i + 53] - data[i + 51] })
    }
    return people.sort((a, b) => b.size - a.size)
  } finally {
    input.dispose()
    output?.dispose()
  }
}
